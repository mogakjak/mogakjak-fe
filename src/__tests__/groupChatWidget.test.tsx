import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import GroupChatWidget from '@/app/_components/group/chat/GroupChatWidget';
import { canSendChat, chatDate } from '@/app/_lib/group-chat/presentation';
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
 fireEvent.change(input,{target:{value:'😀'.repeat(2000)}});expect(send).toBeEnabled();expect(screen.getByText('2,000 / 2,000')).toBeInTheDocument();
 fireEvent.change(input,{target:{value:'😀'.repeat(2001)}});expect(send).toBeDisabled();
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
