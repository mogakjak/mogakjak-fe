import { Client, type IStompSocket } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { bindChatSubscriptions } from './engine/stomp-bindings.mjs';
import { ChatTransportError, GroupChatRecovery } from './engine/recovery.mjs';

export type ChatRuntime = {
  apiBaseUrl?: string;
  socketUrl: string;
  socketMode?: 'sockjs' | 'websocket';
  getAccessToken(): Promise<string | null>;
  ensureAccess?(): Promise<void>;
};
export function chatIdentity(token: string): { userId: string; expiresAt: number } | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')));
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.userId) || !Number.isFinite(data.exp)) return null;
    return { userId: data.userId.toLowerCase(), expiresAt: data.exp * 1000 };
  } catch { return null; }
}

// Owns one chat connection, never touches the timer/notification clients.
export function connectChat(engine: GroupChatRecovery, options: ChatRuntime) {
  let stopped = false, generation = 0, attempts = 0;
  let client: Client | null = null;
  let binding: ReturnType<typeof bindChatSubscriptions> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined, expiryTimer: ReturnType<typeof setTimeout> | undefined;
  function shutdown() {
    generation++; clearTimeout(retryTimer); clearTimeout(expiryTimer);
    binding?.unsubscribe(); binding = null;
    const previous = client; client = null;
    if (previous) void previous.deactivate({ force: true }).catch(() => {});
  }
  function fail(error: unknown) {
    if (stopped || engine.snapshot().phase === 'ended') return;
    shutdown();
    const failure = error instanceof ChatTransportError ? error : new ChatTransportError();
    engine.connectionFailed(failure);
    if ([401, 403, 404].includes(failure.status) || attempts >= 5) return;
    const delay = Math.min(15_000, 1000 * 2 ** attempts++) * (0.75 + Math.random() * 0.5);
    retryTimer = setTimeout(() => { void connect(); }, delay);
  }
  async function connect() {
    if (stopped || engine.snapshot().phase === 'ended') return;
    shutdown(); engine.disconnect(); const current = generation;
    try {
      await options.ensureAccess?.();
      const token = await options.getAccessToken();
      if (stopped || generation !== current) return;
      const identity = token && chatIdentity(token);
      if (!identity || identity.userId !== engine.userId || identity.expiresAt <= Date.now()) throw new ChatTransportError(401, 'CHAT_AUTH_REQUIRED');
      const next = new Client({
        webSocketFactory: () => options.socketMode === 'websocket'
          ? new WebSocket(options.socketUrl) as unknown as IStompSocket
          : new SockJS(options.socketUrl) as unknown as IStompSocket,
        connectHeaders: { Authorization: `Bearer ${token}` }, reconnectDelay: 0,
        heartbeatIncoming: 4000, heartbeatOutgoing: 4000, connectionTimeout: 8000, debug: () => {},
        onConnect: () => {
          if (stopped || current !== generation) { void next.deactivate({ force: true }); return; }
          binding = bindChatSubscriptions(next, engine);
          expiryTimer = setTimeout(() => { void connect(); }, Math.min(2_147_000_000, Math.max(100, identity.expiresAt - Date.now() + 50)));
        },
        onWebSocketClose: () => { if (!stopped && current === generation) fail(new ChatTransportError()); },
        onStompError: () => {
          if (stopped || current !== generation) return;
          // The authenticated HTTP preflight distinguishes auth/access errors from transport failures.
          void (options.ensureAccess?.() ?? Promise.resolve()).then(
            () => { if (current === generation) fail(new ChatTransportError()); },
            error => { if (current === generation) fail(error); });
        },
      });
      client = next; next.activate();
    } catch (error) { if (current === generation) fail(error); }
  }
  void connect();
  return {
    reconnect() { attempts = 0; void connect(); },
    failed(error: ChatTransportError) { fail(error); },
    healthy() { attempts = 0; },
    pause() { shutdown(); },
    stop() { stopped = true; shutdown(); },
  };
}
