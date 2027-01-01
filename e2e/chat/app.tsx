import React, { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import GroupChatWidget from '../../src/app/_components/group/chat/GroupChatWidget';
import { ChatTransportError } from '../../src/app/_lib/group-chat/engine/recovery.mjs';

type Fixture = { groupId: string; otherGroupId: string; token: string; userId: string; apiBaseUrl: string; socketMode?: 'sockjs' | 'websocket' };
declare global { interface Window { __CHAT_FIXTURE: Fixture } }
function FixtureApp() {
  const fixture = window.__CHAT_FIXTURE;
  const [groupId, setGroupId] = useState(fixture.groupId), [pokes,setPokes] = useState(0);
  const runtime = useMemo(() => ({ apiBaseUrl: fixture.apiBaseUrl, socketUrl: `${fixture.apiBaseUrl}/connect`, socketMode: fixture.socketMode, getAccessToken: async () => fixture.token,
    ensureAccess: async () => { const response=await fetch(`${fixture.apiBaseUrl}/api/groups/${groupId}/chat/state`,{ headers:{ Authorization:`Bearer ${fixture.token}` },credentials:'include',cache:'no-store' }); if(!response.ok)throw new ChatTransportError(response.status); },
  }),[fixture,groupId]);
  useEffect(() => {
    const client=new Client({ webSocketFactory:()=>new SockJS(`${fixture.apiBaseUrl}/connect`),connectHeaders:{Authorization:`Bearer ${fixture.token}`},reconnectDelay:0,debug:()=>{},
      onConnect:()=>{client.subscribe(`/topic/user/${fixture.userId}/poke`,()=>setPokes(value=>value+1));},
    }); client.activate(); return()=>{void client.deactivate({force:true});};
  },[fixture]);
  return <><main style={{padding:32,color:'#323437',fontFamily:'system-ui'}}><h1>그룹 채팅 연동 검증</h1><button onClick={()=>setGroupId(groupId===fixture.groupId?fixture.otherGroupId:fixture.groupId)}>그룹 전환</button><output aria-label="콕 알림 횟수">{pokes}</output></main><GroupChatWidget key={groupId} groupId={groupId} userId={fixture.userId} groupName={groupId===fixture.groupId?'통합 테스트':'다른 그룹'} focusingCount={2} runtime={runtime}/></>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><FixtureApp/></StrictMode>);
