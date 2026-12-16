'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GroupChatRecovery, ChatTransportError, type RecoverySnapshot } from '@/app/_lib/group-chat/engine/recovery.mjs';
import { createChatHttpTransport } from '@/app/_lib/group-chat/engine/http-transport.mjs';
import { bindChatRecoveryTriggers } from '@/app/_lib/group-chat/engine/stomp-bindings.mjs';
import { connectChat, type ChatRuntime } from '@/app/_lib/group-chat/runtime';

export function useGroupChat(groupId: string, userId: string, runtime: ChatRuntime) {
  const engineRef = useRef<GroupChatRecovery | null>(null);
  const connection = useRef<ReturnType<typeof connectChat> | null>(null);
  const [snapshot, setSnapshot] = useState<RecoverySnapshot | null>(null);
  useEffect(() => {
    let live = true;
    const engine = new GroupChatRecovery({ groupId, userId,
      transport: createChatHttpTransport({ groupId, apiBaseUrl: runtime.apiBaseUrl, getAccessToken: runtime.getAccessToken }),
      onChange: next => { if (live) { setSnapshot(next); if (next.phase === 'ready' && next.completedSequence !== null && !next.lastError) connection.current?.healthy(); } },
      onAuthRequired: () => connection.current?.pause(),
      onAccessEnded: () => connection.current?.stop(),
      onError: failure => { if (failure.code === 'CHAT_SUBSCRIPTION_TIMEOUT') connection.current?.failed(new ChatTransportError()); },
    });
    engineRef.current = engine; setSnapshot(engine.snapshot());
    const connected = connectChat(engine, runtime); connection.current = connected;
    const stopTriggers = bindChatRecoveryTriggers(engine, { window, document });
    return () => {
      live = false; stopTriggers(); connected.stop(); engine.close();
      if (engineRef.current === engine) { engineRef.current = null; connection.current = null; }
    };
  }, [groupId, userId, runtime]);
  const send = useCallback((text: string) => {
    const engine = engineRef.current;
    if (!engine || engine.snapshot().phase !== 'ready' || engine.snapshot().completedSequence === null) return false;
    const id = engine.createRequest(text); void engine.transmit(id).catch(() => {}); return true;
  }, []);
  return { snapshot, send,
    retry: useCallback((id: string) => { void engineRef.current?.transmit(id).catch(() => {}); }, []),
    reconnect: useCallback(() => connection.current?.reconnect(), []),
    setOpen: useCallback((open: boolean) => engineRef.current?.setOpen(open), []),
    rendered: useCallback((position: string) => { void engineRef.current?.markRendered(position).catch(() => {}); }, []),
    older: useCallback(() => engineRef.current?.loadOlder() ?? Promise.resolve(), []),
  };
}
