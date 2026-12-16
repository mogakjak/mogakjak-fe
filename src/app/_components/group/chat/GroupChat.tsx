'use client';
import { useEffect, useMemo, useState } from 'react';
import { ChatTransportError } from '@/app/_lib/group-chat/engine/recovery.mjs';
import { chatIdentity, type ChatRuntime } from '@/app/_lib/group-chat/runtime';
import GroupChatWidget from './GroupChatWidget';
import { getWebSocketUrl } from '@/app/api/websocket/api';
import styles from './chat.module.css';

async function currentToken() {
  const response = await fetch('/api/auth/token', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return null;
  return (await response.json()).token as string | null;
}
export default function GroupChat({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0), [failed, setFailed] = useState(false);
  const runtime = useMemo<ChatRuntime>(() => ({
    socketUrl: getWebSocketUrl(),
    getAccessToken: currentToken,
    ensureAccess: async () => {
      const response = await fetch(`/api/groups/${groupId}/chat/state`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new ChatTransportError(response.status);
    },
  }), [groupId]);
  useEffect(() => {
    let live = true; setUserId(null); setFailed(false);
    void runtime.ensureAccess!().then(currentToken).then(token => {
      const identity = token && chatIdentity(token); if (live) { if(identity) setUserId(identity.userId); else setFailed(true); }
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [runtime, attempt]);
  return userId ? <GroupChatWidget key={`${groupId}:${userId}`} groupId={groupId} userId={userId} groupName={groupName} runtime={runtime} /> : failed ? <div className={styles.unavailable} role="status">채팅에 연결할 수 없어요.<button type="button" onClick={() => setAttempt(value => value+1)}>다시 연결</button></div> : null;
}
