'use client';
/* eslint-disable @next/next/no-img-element -- User-selected avatar hosts are rendered directly without an image proxy. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGroupChat } from '@/app/_hooks/chat/useGroupChat';
import { type ChatRuntime } from '@/app/_lib/group-chat/runtime';
import { canSendChat, chatDate, chatError, chatTime, codePointLength } from '@/app/_lib/group-chat/presentation';
import styles from './chat.module.css';
const EMOJI = ['😊', '👍', '🔥', '💪', '🎉', '❤️', '🥰', '👏'];
type Position = { x: number; y: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

export default function GroupChatWidget({ groupId, userId, groupName, runtime }: { groupId: string; userId: string; groupName: string; runtime: ChatRuntime }) {
  const chat = useGroupChat(groupId, userId, runtime);
  const [mounted, setMounted] = useState(false), [open, setOpen] = useState(false), [draft, setDraft] = useState(''), [emoji, setEmoji] = useState(false);
  const [position, setPosition] = useState<Position | null>(null), [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [unpinned, setUnpinned] = useState(false), [newBelow, setNewBelow] = useState(false);
  const list = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), fab = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ start: Position; origin: Position; moved: boolean } | null>(null), skipClick = useRef(false);
  const lastMessage = useRef<string | null>(null), prepend = useRef<{ height: number; top: number; id: string | null; offset: number } | null>(null);
  const state = chat.snapshot;
  const { setOpen: syncOpen, rendered: confirmRendered } = chat;
  useEffect(() => {
    setMounted(true);
    const resize = () => {
      setViewport({ width: innerWidth, height: innerHeight });
      setPosition(old => ({ x: clamp(old?.x ?? innerWidth - 80, 16, innerWidth - 72), y: clamp(old?.y ?? innerHeight - 80, 16, innerHeight - 72) }));
    };
    resize();
    try { const saved = JSON.parse(sessionStorage.getItem('groupChat.fabPosition') ?? 'null'); if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) setPosition({ x: clamp(saved.x,16,innerWidth-72), y: clamp(saved.y,16,innerHeight-72) }); } catch { /* optional position preference */ }
    window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => { syncOpen(open); if (open) input.current?.focus(); }, [open, syncOpen]);
  useEffect(() => {
    if (open && state?.phase === 'ready' && state.completedSequence !== null) confirmRendered(state.messages.at(-1)?.sequence ?? '0');
  }, [open, state?.messages, state?.phase, state?.completedSequence, confirmRendered]);
  useLayoutEffect(() => {
    if (!open || !list.current) return;
    const element = list.current, latest = state?.messages.at(-1)?.id ?? null;
    if (prepend.current) {
      if (state?.loadingOlder) return;
      const anchor = [...element.querySelectorAll<HTMLElement>('[data-message-id]')].find(node => node.dataset.messageId === prepend.current?.id);
      element.scrollTop = anchor ? element.scrollTop + anchor.getBoundingClientRect().top - element.getBoundingClientRect().top - prepend.current.offset
        : prepend.current.top + element.scrollHeight - prepend.current.height;
      prepend.current = null;
    } else if (!unpinned || lastMessage.current === null) { element.scrollTop = element.scrollHeight; setNewBelow(false); }
    if (unpinned && lastMessage.current !== null && latest !== lastMessage.current) setNewBelow(true);
    lastMessage.current = latest;
  }, [open, state?.messages, state?.loadingOlder, unpinned]);
  useLayoutEffect(() => { if (input.current) { input.current.style.height = 'auto'; input.current.style.height = `${Math.min(input.current.scrollHeight, 120)}px`; } }, [draft, open]);
  const move = (next: Position) => { const value = { x: clamp(next.x,16,innerWidth-72), y: clamp(next.y,16,innerHeight-72) }; setPosition(value); return value; };
  const save = (next: Position) => { try { sessionStorage.setItem('groupChat.fabPosition', JSON.stringify(next)); } catch { /* private browsing */ } };
  function submit() {
    if (!canSendChat(draft) || state?.phase !== 'ready' || state.completedSequence === null) return;
    const text = draft; if (chat.send(text)) { setDraft(''); setUnpinned(false); input.current?.focus(); }
  }
  const panelWidth = Math.min(420, viewport.width - 32), panelHeight = Math.min(580, viewport.height - 112);
  const panel = position ? { width: panelWidth, height: panelHeight,
    left: clamp(position.x - panelWidth + 56, 16, viewport.width - panelWidth - 16),
    top: clamp(position.y >= panelHeight + 28 ? position.y - panelHeight - 12 : position.y + 68, 16, viewport.height - panelHeight - 16) } : {};
  const pending = state?.requests.filter(request => request.status !== 'sent' && !state.messages.some(message => message.sender.userId === userId && message.clientMessageId === request.clientMessageId)) ?? [];
  const ready = state?.phase === 'ready' && state.completedSequence !== null;
  const ended = state?.phase === 'ended';
  let previousDate = '';
  if (!mounted) return null;
  return createPortal(<div className={styles.root}>
    {open && <section role="dialog" aria-label={`${groupName} 그룹 채팅`} className={styles.panel} style={panel} onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); fab.current?.focus(); } }}>
      <header className={styles.header}><div><strong>{groupName}</strong><span>그룹 채팅</span></div><button type="button" aria-label="채팅창 접기" onClick={() => { setOpen(false); fab.current?.focus(); }}>−</button></header>
      {(state?.lastError || state?.phase === 'offline' || state?.phase === 'auth-required' || ended) && <div className={styles.notice} role="status">{ended ? '더 이상 이 채팅에 참여할 수 없어요.' : chatError(state?.lastError?.status)}{!ended && <button type="button" onClick={chat.reconnect}>다시 연결</button>}</div>}
      <div className={styles.history} ref={list} onScroll={event => { const el = event.currentTarget; setUnpinned(el.scrollHeight - el.scrollTop - el.clientHeight > 40); }}>
        {state?.hasOlder && <button type="button" className={styles.older} disabled={state.loadingOlder} onClick={() => {
          if (list.current) {
            const box = list.current.getBoundingClientRect();
            const anchor = [...list.current.querySelectorAll<HTMLElement>('[data-message-id]')].find(node => node.getBoundingClientRect().bottom > box.top);
            prepend.current = { height:list.current.scrollHeight,top:list.current.scrollTop,id:anchor?.dataset.messageId ?? null,offset:anchor ? anchor.getBoundingClientRect().top-box.top : 0 };
          }
          void chat.older().catch(() => { prepend.current = null; });
        }}>{state.loadingOlder ? '이전 대화 불러오는 중…' : '이전 대화 불러오기'}</button>}
        {!ready && !ended && <p className={styles.empty} role="status">대화를 불러오고 있어요…</p>}
        {ready && !state.messages.length && <p className={styles.empty}>아직 대화가 없어요.<br />함께하는 사람들에게 인사를 건네보세요!</p>}
        <ol className={styles.messages} role="log" aria-live="polite" aria-relevant="additions text">
          {state?.messages.map(message => {
            const date = chatDate(message.sentAt), dateChanged = date !== previousDate; previousDate = date;
            const mine = message.sender.userId === userId;
            return <li key={message.id} data-message-id={message.id} data-sequence={message.sequence}>
              {dateChanged && <div className={styles.date}>{date}</div>}
              <div className={`${styles.row} ${mine ? styles.mine : ''}`}>
                {!mine && <span className={styles.avatar}>{message.sender.profileUrl && !message.sender.isDeleted ? <img src={message.sender.profileUrl} alt="" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.display = 'none'; }} /> : '👤'}</span>}
                <div className={styles.messageBody}>{!mine && <div className={styles.sender}>{message.sender.isDeleted ? '탈퇴한 사용자' : message.sender.nickname}{message.sender.groupRole === 'HOST' && !message.sender.isDeleted && <span aria-label="방장"> 👑</span>}</div>}
                  <div className={styles.bubbleLine}><p className={styles.bubble}>{message.content}</p><time dateTime={message.sentAt}>{chatTime(message.sentAt)}</time></div>
                </div>
              </div>
            </li>;
          })}
          {pending.map(request => <li className={styles.pending} key={request.clientMessageId}><p>{request.content}</p><span>{request.status === 'failed' ? '전송 실패' : '전송 중…'}</span>{request.status === 'failed' && !ended && <button type="button" disabled={!ready} onClick={() => chat.retry(request.clientMessageId)}>재전송</button>}</li>)}
        </ol>
      </div>
      {newBelow && open && <button className={styles.newBelow} type="button" onClick={() => { setUnpinned(false); setNewBelow(false); if(list.current) list.current.scrollTop = list.current.scrollHeight; }}>새 메시지 ↓</button>}
      {emoji && <div className={styles.emoji} aria-label="이모지 선택">{EMOJI.map(value => <button key={value} type="button" aria-label={`${value} 넣기`} onClick={() => {
        const start = input.current?.selectionStart ?? draft.length, end = input.current?.selectionEnd ?? draft.length;
        setDraft(draft.slice(0,start)+value+draft.slice(end)); setEmoji(false);
        requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start+value.length,start+value.length); });
      }}>{value}</button>)}</div>}
      <form className={styles.composer} onSubmit={event => { event.preventDefault(); submit(); }}>
        <textarea ref={input} aria-label="메시지 입력" placeholder={ended ? '채팅이 종료되었어요' : '메시지를 입력하세요'} value={draft} disabled={ended} rows={2} onChange={event => setDraft(event.target.value)} aria-invalid={codePointLength(draft)>2000} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) { event.preventDefault(); submit(); }
        }} />
        <div className={styles.composerBar}><button type="button" aria-label="이모지 선택 열기" aria-expanded={emoji} onClick={() => setEmoji(!emoji)} disabled={ended}>☺</button><span className={codePointLength(draft)>2000 ? styles.overLimit : ''}>{codePointLength(draft).toLocaleString('ko-KR')} / 2,000</span><button type="submit" className={styles.send} disabled={!ready || !canSendChat(draft)} aria-label="메시지 전송">↑</button></div>
      </form>
    </section>}
    <div className={styles.fabWrap} style={position ? { left: position.x, top: position.y } : { right:24,bottom:24 }}>
      {!open && state?.preview && state.readState.hasNew !== false && <div className={styles.preview} style={position ? { left: clamp(position.x + 56 - Math.min(250,viewport.width-32),16,viewport.width-Math.min(250,viewport.width-32)-16)-position.x, right:'auto' } : {}} role="status">{state.preview.content}</div>}
      {!open && state?.readState.hasNew === true && <span className={styles.new} aria-label="새 메시지">New</span>}
      <button ref={fab} type="button" className={styles.fab} aria-label={open ? '그룹 채팅 접기' : '그룹 채팅 열기'} aria-expanded={open} title="드래그 또는 Alt+방향키로 이동" onClick={() => { if (skipClick.current) { skipClick.current = false; return; } setOpen(!open); }}
        onPointerDown={event => { if (!position || event.button !== 0) return; drag.current = { start:{x:event.clientX,y:event.clientY},origin:position,moved:false }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { const current = drag.current; if(!current) return; const dx=event.clientX-current.start.x,dy=event.clientY-current.start.y; if(Math.abs(dx)+Math.abs(dy)>6) current.moved=true; if(current.moved) move({x:current.origin.x+dx,y:current.origin.y+dy}); }}
        onPointerUp={event => { if(drag.current?.moved) { skipClick.current=true; if(position) save(position); } drag.current=null; event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { drag.current=null; }}
        onKeyDown={event => { if(!event.altKey || !position || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return; event.preventDefault(); save(move({x:position.x+(event.key==='ArrowRight'?20:event.key==='ArrowLeft'?-20:0),y:position.y+(event.key==='ArrowDown'?20:event.key==='ArrowUp'?-20:0)})); }}>
        <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.8"/><path d="M7 9h10M7 13h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
      </button>
    </div>
  </div>, document.body);
}
