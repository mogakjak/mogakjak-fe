import { randomUUID } from 'node:crypto';
import { test, expect, type Page, type BrowserContext, type APIRequestContext } from '@playwright/test';
const backend=process.env.CHAT_E2E_BACKEND!;
type User={userId:string;token:string};
type World={groupId:string;otherGroupId:string;loungeId:string;urls:string[];owner:User;member:User};
async function world(request:APIRequestContext,history=0):Promise<World>{return (await request.post(`${backend}/fixture/world?history=${history}`)).json();}
async function view(page:Page,w:World,user:User,node=0,groupId=w.groupId){
  await page.addInitScript(value=>{window.__CHAT_FIXTURE=value;},{groupId,otherGroupId:w.otherGroupId,userId:user.userId,token:user.token,apiBaseUrl:w.urls[node]});
  await page.goto('/'); await expect(page.getByRole('button',{name:'그룹 채팅 열기',exact:true})).toBeVisible();
}
async function open(page:Page){await page.getByRole('button',{name:'그룹 채팅 열기',exact:true}).click();await expect(page.getByRole('textbox',{name:'메시지 입력'})).toBeVisible();await expect(page.getByText('대화를 불러오고 있어요…')).toHaveCount(0);}
async function send(page:Page,text:string){await page.getByRole('textbox',{name:'메시지 입력'}).fill(text);await page.getByRole('button',{name:'메시지 전송',exact:true}).click();}
async function post(request:APIRequestContext,w:World,user:User,text:string){return request.post(`${backend}/api/groups/${w.groupId}/chat/messages`,{headers:{Authorization:`Bearer ${user.token}`},data:{clientMessageId:randomUUID(),content:text}});}
async function change(request:APIRequestContext,w:World,action:string,user=w.member,groupId=w.groupId){await request.post(`${backend}/fixture/change?action=${action}&groupId=${groupId}&userId=${user.userId}`);}
async function extra(context:BrowserContext,w:World,user:User,node=1){const page=await context.newPage();await view(page,w,user,node);return page;}

test('save then lost HTTP response retries the same request and displays one message in both servers',async({page,context,request})=>{
  const w=await world(request);await view(page,w,w.owner);const peer=await extra(context,w,w.member);await open(page);await open(peer);
  const bodies:unknown[]=[];let drop=true;
  await page.route('**/api/groups/*/chat/messages',async route=>{
    if(route.request().method()!=='POST'){await route.continue();return;}
    bodies.push(route.request().postDataJSON());const response=await route.fetch();if(drop){drop=false;await route.abort('failed');}else await route.fulfill({response});
  });
  const text=' \n😀 e\u0301 **원문**\t ';await send(page,text);
  await expect(page.locator('[data-message-id]')).toHaveCount(1);await expect(peer.locator('[data-message-id]')).toHaveCount(1);
  await expect.poll(()=>bodies.length).toBe(2);expect(bodies[0]).toEqual(bodies[1]);
  expect((await(await request.get(`${backend}/fixture/stats?groupId=${w.groupId}`)).json()).head).toBe(1);
  expect(await page.locator('[data-message-id] p').textContent()).toBe(text);await peer.close();
});

test('concurrent sends are ordered and unique; opening one tab clears only that user’s New in every tab',async({page,context,request})=>{
  const w=await world(request);await view(page,w,w.owner);const peer=await extra(context,w,w.member),tab=await extra(context,w,w.member,0);await open(page);
  await Promise.all(Array.from({length:8},(_,i)=>post(request,w,w.owner,`연속 전송 ${i}`)));
  await expect(page.locator('[data-message-id]')).toHaveCount(8);await expect(peer.getByLabel('새 메시지',{exact:true})).toBeVisible();await expect(tab.getByLabel('새 메시지',{exact:true})).toBeVisible();
  await open(peer);await expect(peer.locator('[data-message-id]')).toHaveCount(8);await expect(tab.getByLabel('새 메시지',{exact:true})).toHaveCount(0);
  const positions=await peer.locator('[data-message-id]').evaluateAll(elements=>elements.map(el=>el.getAttribute('data-sequence')));expect(positions).toEqual(Array.from({length:8},(_,i)=>String(i+1)));
  await peer.getByRole('button',{name:'채팅창 접기',exact:true}).click();await post(request,w,w.owner,'다음 신규 메시지');await expect(tab.getByLabel('새 메시지',{exact:true})).toBeVisible();
  await peer.reload();await expect(peer.getByLabel('새 메시지',{exact:true})).toBeVisible();await peer.getByRole('button',{name:'그룹 전환'}).click();await expect(peer.getByLabel('새 메시지',{exact:true})).toHaveCount(0);await peer.getByRole('button',{name:'그룹 전환'}).click();await expect(peer.getByLabel('새 메시지',{exact:true})).toBeVisible();
  await peer.close();await tab.close();
});

test('history pages prepend without gaps and 15s polling repairs a dropped Redis delivery',async({page,request})=>{
  const w=await world(request,205);await view(page,w,w.owner);await open(page);await expect(page.locator('[data-message-id]')).toHaveCount(50);
  await page.getByRole('button',{name:'이전 대화 불러오기',exact:true}).click();await expect(page.locator('[data-message-id]')).toHaveCount(100);
  expect(await page.getByRole('log').locator('..').evaluate(element=>element.scrollTop)).toBeGreaterThan(500);
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'이전 대화 불러오기',exact:true}).click();
  await expect(page.locator('[data-message-id]')).toHaveCount(205);await expect(page.getByRole('button',{name:'이전 대화 불러오기',exact:true})).toHaveCount(0);
  await request.post(`${backend}/fixture/pause?paused=true`);await post(request,w,w.member,'전달 유실 복구');
  await expect(page.getByText('전달 유실 복구',{exact:true})).toBeVisible({timeout:25_000});
  await request.post(`${backend}/fixture/pause?paused=false`);await expect(page.locator('[data-message-id]')).toHaveCount(206);
});

test('profile, crown, departed member and withdrawn sender display refresh in an open window',async({page,request})=>{
  const w=await world(request);await view(page,w,w.owner);await open(page);await post(request,w,w.member,'표시를 유지할 대화');await expect(page.getByText('테스트 메이트',{exact:true})).toBeVisible();
  await change(request,w,'profile');await expect(page.getByText('변경된 메이트',{exact:true})).toBeVisible();
  await change(request,w,'host');await expect(page.getByLabel('방장',{exact:true})).toBeVisible();await page.getByRole('dialog').screenshot({path:'.chat-e2e/chat-overview.png'});
  await change(request,w,'remove');await expect(page.getByLabel('방장',{exact:true})).toHaveCount(0);await expect(page.getByText('변경된 메이트',{exact:true})).toBeVisible();
  await change(request,w,'withdraw');await expect(page.getByText('탈퇴한 사용자',{exact:true})).toBeVisible();await expect(page.getByText('표시를 유지할 대화',{exact:true})).toBeVisible();
});

test('kick, group deletion and lounge leave end chat while independent poke notifications keep working',async({context,request})=>{
  for(const action of ['remove','delete','lounge-leave']){
    const page=await context.newPage();const w=await world(request);await view(page,w,w.member,1,action==='lounge-leave'?w.loungeId:w.groupId);await open(page);
    await change(request,w,action,w.member,action==='lounge-leave'?w.loungeId:w.groupId);
    await expect(page.getByText('더 이상 이 채팅에 참여할 수 없어요.',{exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'메시지 입력'})).toBeDisabled();
    await request.post(`${backend}/fixture/poke?userId=${w.member.userId}`);await expect(page.getByRole('status',{name:'콕 알림 횟수'})).toHaveText('1');
    await page.close();
  }
});

test('emoji code points, IME, multiline, KST midnight and responsive floating layout',async({page,request})=>{
  const w=await world(request,2);await view(page,w,w.owner);await open(page);
  await expect(page.getByText('2026년 12월 15일',{exact:true})).toBeVisible();await expect(page.getByText('2026년 12월 16일',{exact:true})).toBeVisible();
  const input=page.getByRole('textbox',{name:'메시지 입력'});await input.fill('조합 중');await input.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true,keyCode:229});await expect(input).toHaveValue('조합 중');
  await input.fill('😀'.repeat(2001));await expect(page.getByRole('button',{name:'메시지 전송',exact:true})).toBeDisabled();await input.fill('😀'.repeat(2000));await expect(page.getByRole('button',{name:'메시지 전송',exact:true})).toBeEnabled();await page.getByRole('button',{name:'메시지 전송',exact:true}).click();await expect(page.locator('[data-message-id]')).toHaveCount(3);
  await input.fill('입력 중\n다음 줄');await page.getByRole('button',{name:'채팅창 접기',exact:true}).click();await open(page);await expect(input).toHaveValue('입력 중\n다음 줄');
  await page.screenshot({path:'.chat-e2e/chat-desktop.png'});await page.setViewportSize({width:390,height:844});
  const bounds=await page.getByRole('dialog').boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390);
  await page.screenshot({path:'.chat-e2e/chat-mobile.png'});
  await page.getByRole('button',{name:'채팅창 접기',exact:true}).click();const fab=page.getByRole('button',{name:'그룹 채팅 열기',exact:true});await fab.focus();const before=await fab.boundingBox();await fab.press('Alt+ArrowLeft');const after=await fab.boundingBox();expect(after!.x).toBeLessThan(before!.x);
});

test('new message notice preserves old scroll and collapsed preview expires without clearing New',async({page,request})=>{
 const w=await world(request,60);await view(page,w,w.owner);await open(page);
 const history=page.getByRole('log').locator('..');await history.evaluate(element=>{element.scrollTop=0;element.dispatchEvent(new Event('scroll',{bubbles:true}));});
 await post(request,w,w.member,'스크롤 중 수신');await expect(page.getByRole('button',{name:'새 메시지 ↓',exact:true})).toBeVisible();
 expect(await history.evaluate(element=>element.scrollTop)).toBeLessThan(100);
 await page.getByRole('button',{name:'새 메시지 ↓',exact:true}).click();expect(await history.evaluate(element=>element.scrollTop)).toBeGreaterThan(500);
 await page.getByRole('button',{name:'채팅창 접기',exact:true}).click();await post(request,w,w.member,'30초 미리보기');
 await expect(page.getByText('30초 미리보기',{exact:true})).toBeVisible();
 await expect(page.getByText('30초 미리보기',{exact:true})).toHaveCount(0,{timeout:35_000});await expect(page.getByLabel('새 메시지',{exact:true})).toBeVisible();
});

test('account withdrawal clears the active chat and prevents further sends',async({page,request})=>{
 const w=await world(request);await view(page,w,w.member);await open(page);await change(request,w,'withdraw');
 await expect(page.getByText('더 이상 이 채팅에 참여할 수 없어요.',{exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'메시지 입력'})).toBeDisabled();await expect(page.locator('[data-message-id]')).toHaveCount(0);
});
