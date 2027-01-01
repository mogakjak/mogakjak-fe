import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import GroupChatWidget from '@/app/_components/group/chat/GroupChatWidget';
import { buildChatRows, canSendChat, chatDate, limitChatInput } from '@/app/_lib/group-chat/presentation';
import type { RecoverySnapshot } from '@/app/_lib/group-chat/engine/recovery.mjs';
const userId='00000000-0000-0000-0000-000000000001',groupId='00000000-0000-0000-0000-000000000002';
const mockChat={snapshot:null as RecoverySnapshot|null,send:jest.fn(),retry:jest.fn(),reconnect:jest.fn(),setOpen:jest.fn(),rendered:jest.fn(),older:jest.fn().mockResolvedValue(undefined)};
jest.mock('@/app/_hooks/chat/useGroupChat',()=>({useGroupChat:()=>mockChat}));
const runtime={socketUrl:'http://127.0.0.1/connect',getAccessToken:async()=>null};
function mount(){return render(<GroupChatWidget groupId={groupId} userId={userId} groupName="그룹" runtime={runtime}/>);}
function open(){fireEvent.click(screen.getByRole('button',{name:'그룹 채팅 열기'}));}
beforeEach(()=>{
 jest.clearAllMocks(); mockChat.send.mockReturnValue(true); sessionStorage.clear();
 mockChat.snapshot={phase:'ready',generation:1,completedSequence:'0',highestObservedSequence:'0',lastError:null,messages:[],requests:[],preview:null,
  readState:{groupId,lastReadSequence:'0',latestSequence:'0',latestOtherSequence:'0',hasNew:false,loaded:true,renderedSequence:'0'},isChatOpen:false,hasOlder:false,loadingOlder:false};
});
test('empty window, folding draft, multiline and composition preserve raw content',()=>{
 mount();open();expect(screen.getByText(/아직 대화가 없어요/)).toBeInTheDocument();
 const input=screen.getByRole('textbox',{name:'메시지 입력'});fireEvent.change(input,{target:{value:' \n조합 😀\t '}});
 fireEvent.keyDown(input,{key:'Enter',isComposing:true,keyCode:229});expect(mockChat.send).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'채팅창 접기'}));open();expect(screen.getByRole('textbox',{name:'메시지 입력'})).toHaveValue(' \n조합 😀\t ');
 fireEvent.keyDown(screen.getByRole('textbox',{name:'메시지 입력'}),{key:'Enter',shiftKey:true});expect(mockChat.send).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'메시지 전송'}));expect(mockChat.send).toHaveBeenCalledWith(' \n조합 😀\t ');
});
test('emoji code points use the same 2000 boundary as backend; blanks are not sendable',()=>{
 mount();open();const input=screen.getByRole('textbox',{name:'메시지 입력'}),send=screen.getByRole('button',{name:'메시지 전송'});
 fireEvent.change(input,{target:{value:'😀'.repeat(2000)}});expect(send).toBeEnabled();
 fireEvent.change(input,{target:{value:'😀'.repeat(2001)}});expect(input).toHaveValue('😀'.repeat(2000));expect(send).toBeEnabled();
 fireEvent.change(input,{target:{value:' \n\u200b\ufeff'}});expect(send).toBeDisabled();expect(canSendChat('\ud800')).toBe(false);
});
test('failed message retries its original id while a confirmed echo suppresses a duplicate pending row',()=>{
 mockChat.snapshot!.requests=[{clientMessageId:'failed-id',content:'실패 원문',status:'failed',attempts:3,error:{status:503,code:'CHAT_NETWORK_ERROR'}}];
 const view=mount();open();fireEvent.click(screen.getByRole('button',{name:'재전송'}));expect(mockChat.retry).toHaveBeenCalledWith('failed-id');
 mockChat.snapshot={...mockChat.snapshot!,messages:[{id:'id',groupId,sequence:'1',clientMessageId:'failed-id',content:'실패 원문',sentAt:'2026-12-16T00:00:00+09:00',sender:{userId,nickname:'나',profileUrl:null,groupRole:'HOST',isDeleted:false}}]};
 view.rerender(<GroupChatWidget groupId={groupId} userId={userId} groupName="그룹" runtime={runtime}/>);expect(screen.queryByRole('button',{name:'재전송'})).not.toBeInTheDocument();expect(screen.queryByLabelText('방장')).not.toBeInTheDocument();
});
test('KST midnight changes dates and plain text is never interpreted as markup',()=>{
 expect(chatDate('2026-12-15T14:59:59.999Z')).toBe('2026년 12월 15일');expect(chatDate('2026-12-15T15:00:00Z')).toBe('2026년 12월 16일');
 mockChat.snapshot!.messages=[{id:'id',groupId,sequence:'1',clientMessageId:'request',content:'<script>plain</script> **그대로**',sentAt:'2026-12-16T00:00:00+09:00',sender:{userId:'other',nickname:'탈퇴한 사용자',profileUrl:null,groupRole:null,isDeleted:true}}];
 mount();open();expect(screen.getByText('<script>plain</script> **그대로**')).toBeInTheDocument();expect(document.querySelector('script')).toBeNull();expect(screen.getByText('탈퇴한 사용자')).toBeInTheDocument();expect(screen.queryByLabelText('방장')).not.toBeInTheDocument();
});
test('opening confirms received UI state; a collapsed New marker does not confirm on its own',()=>{
 mockChat.snapshot!.readState={...mockChat.snapshot!.readState,hasNew:true,latestOtherSequence:'1',latestSequence:'1'};mount();
 expect(screen.getByLabelText('새 메시지')).toBeInTheDocument();expect(mockChat.rendered).not.toHaveBeenCalled();open();expect(mockChat.rendered).toHaveBeenCalledWith('0');
});

test('a transport refusal at click time preserves the draft',()=>{
 mockChat.send.mockReturnValue(false);mount();open();const input=screen.getByRole('textbox',{name:'메시지 입력'});fireEvent.change(input,{target:{value:'보존할 입력'}});fireEvent.click(screen.getByRole('button',{name:'메시지 전송'}));expect(input).toHaveValue('보존할 입력');
});

const msg=(id:string,sender:string,sentAt:string)=>({id,groupId,sequence:id,clientMessageId:`c${id}`,content:`메시지 ${id}`,sentAt,sender:{userId:sender,nickname:`이름 ${sender}`,profileUrl:null,groupRole:'MEMBER' as const,isDeleted:false}});

test('input beyond 2,000 characters drops only newly typed text, never the text after the caret',()=>{
 const previous='a'.repeat(1998)+'끝';
 expect(limitChatInput(previous,'새😀글'+previous,4)).toEqual({text:'새'+previous,caret:1});
 expect(limitChatInput('','b'.repeat(2100),2100)).toEqual({text:'b'.repeat(2000),caret:2000});
 expect(limitChatInput('a','ab',2)).toEqual({text:'ab',caret:2});
});

test('consecutive messages show the sender once and the time on the last message of each minute',()=>{
 const rows=buildChatRows([msg('1','a','2026-12-16T01:00:10Z'),msg('2','a','2026-12-16T01:00:50Z'),msg('3','a','2026-12-16T01:01:00Z'),msg('4','b','2026-12-16T01:01:10Z'),msg('5','b','2026-12-16T15:01:10Z')]);
 expect(rows.map(row=>row.showSender)).toEqual([true,false,false,true,true]);
 expect(rows.map(row=>row.showTime)).toEqual([false,true,true,true,true]);
 expect(rows.map(row=>row.date)).toEqual(['2026년 12월 16일',null,null,null,'2026년 12월 17일']);
});

test('header shows group info; preview shows its sender and opens the chat',()=>{
 mockChat.snapshot!.messages=[msg('1','other','2026-12-16T01:00:00Z')];
 mockChat.snapshot!.readState={...mockChat.snapshot!.readState,hasNew:true};
 mockChat.snapshot!.preview={messageId:'1',sequence:'1',content:'메시지 1',expiresAt:Date.now()+30_000};
 render(<GroupChatWidget groupId={groupId} userId={userId} groupName="몰디브 팀" focusingCount={3} runtime={runtime}/>);
 fireEvent.click(screen.getByRole('button',{name:/이름 other.*방금 전.*메시지 1/}));
 expect(screen.getByRole('dialog',{name:'몰디브 팀 그룹 채팅'})).toBeInTheDocument();expect(screen.getByText('3명 함께 몰입 중')).toBeInTheDocument();
});

test('scrolling to the top loads older messages once; a message received while reading history shows the notice',()=>{
 mockChat.snapshot={...mockChat.snapshot!,hasOlder:true,messages:[msg('1','other','2026-12-16T01:00:00Z')]};
 const view=mount();open();const list=screen.getByRole('log').parentElement!;
 Object.defineProperties(list,{scrollHeight:{value:1000},clientHeight:{value:200}});list.scrollTop=0;fireEvent.scroll(list);fireEvent.scroll(list);
 expect(mockChat.older).toHaveBeenCalledTimes(1);
 mockChat.snapshot={...mockChat.snapshot!,messages:[...mockChat.snapshot!.messages,msg('2','other','2026-12-16T01:01:00Z')]};
 view.rerender(<GroupChatWidget groupId={groupId} userId={userId} groupName="그룹" runtime={runtime}/>);
 fireEvent.click(screen.getByRole('button',{name:'새 메시지'}));expect(list.scrollTop).toBe(1000);expect(screen.queryByRole('button',{name:'새 메시지'})).not.toBeInTheDocument();
});

test('disconnection keeps the history, blocks sending and offers a manual reconnect',()=>{
 mockChat.snapshot={...mockChat.snapshot!,phase:'offline',lastError:{status:0,code:'CHAT_NETWORK_ERROR'},messages:[msg('1','other','2026-12-16T01:00:00Z')]};
 mount();open();expect(screen.getByText('메시지 1')).toBeInTheDocument();
 fireEvent.change(screen.getByRole('textbox',{name:'메시지 입력'}),{target:{value:'안녕'}});expect(screen.getByRole('button',{name:'메시지 전송'})).toBeDisabled();
 expect(screen.getByText('연결이 끊겼어요. 다시 연결하는 중...')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'다시 연결'}));expect(mockChat.reconnect).toHaveBeenCalled();
});

test('the panel resizes by keyboard within its minimum size',()=>{
 mount();open();const panel=screen.getByRole('dialog'),handle=screen.getByRole('button',{name:'채팅창 크기 조절'});
 expect(panel).toHaveStyle({width:'536px',height:'520px'});
 fireEvent.keyDown(handle,{key:'ArrowLeft'});expect(panel).toHaveStyle({width:'556px'});
 for(let i=0;i<30;i++)fireEvent.keyDown(handle,{key:'ArrowRight'});expect(panel).toHaveStyle({width:'360px'});
});

test('a message being sent shows an indicator instead of text until it fails or is stored',()=>{
 const request={clientMessageId:'sending-id',content:'보내는 중인 글',status:'sending' as const,attempts:1,error:null};
 mockChat.snapshot!.requests=[request];const view=mount();open();
 expect(screen.getByRole('img',{name:'전송 중'})).toBeInTheDocument();expect(screen.queryByText(/전송 중/)).not.toBeInTheDocument();
 mockChat.snapshot={...mockChat.snapshot!,requests:[{...request,status:'failed'}]};view.rerender(<GroupChatWidget groupId={groupId} userId={userId} groupName="그룹" runtime={runtime}/>);
 expect(screen.queryByRole('img',{name:'전송 중'})).not.toBeInTheDocument();expect(screen.getByText('전송 실패')).toBeInTheDocument();expect(screen.getByText(/^\d\d:\d\d$/)).toBeInTheDocument();
});
test('the button and window open at the designed top-right spot, ignoring a position saved by the previous version',()=>{
 Object.assign(window,{innerWidth:1440,innerHeight:1024});sessionStorage.setItem('groupChat.fabPosition',JSON.stringify({x:1360,y:944}));
 mount();expect(screen.getByRole('button',{name:'그룹 채팅 열기'}).parentElement).toHaveStyle({left:'1340px',top:'100px'});
 open();expect(screen.getByRole('dialog')).toHaveStyle({left:'880px',top:'100px'});
});
