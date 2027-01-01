"use client";

import { useEffect, useMemo, useState } from "react";
import { ChatTransportError } from "@/app/_lib/group-chat/engine/recovery.mjs";
import { chatIdentity, type ChatRuntime } from "@/app/_lib/group-chat/runtime";
import { getWebSocketUrl } from "@/app/api/websocket/api";
import GroupChatWidget from "./GroupChatWidget";

const TIMEOUT_MS = 10_000;

const fetchWithCookies = (url: string) =>
  fetch(url, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

async function currentToken() {
  const response = await fetchWithCookies("/api/auth/token");
  if (!response.ok) return null;
  return (await response.json()).token as string | null;
}

type GroupChatProps = {
  groupId: string;
  groupName: string;
  groupImageUrl?: string | null;
  focusingCount?: number;
};

export default function GroupChat({ groupId, ...groupInfo }: GroupChatProps) {
  const [userId, setUserId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  const runtime = useMemo<ChatRuntime>(
    () => ({
      socketUrl: getWebSocketUrl(),
      getAccessToken: currentToken,
      // 프록시를 거치며 만료된 토큰을 갱신하고, 현재 그룹 접근 권한을 확인한다.
      ensureAccess: async () => {
        const response = await fetchWithCookies(`/api/groups/${groupId}/chat/state`);
        if (!response.ok) throw new ChatTransportError(response.status);
      },
    }),
    [groupId],
  );

  useEffect(() => {
    let live = true;
    setUserId(null);
    setFailed(false);
    void runtime.ensureAccess!()
      .then(currentToken)
      .then((token) => {
        const identity = token && chatIdentity(token);
        if (!live) return;
        if (identity) setUserId(identity.userId);
        else setFailed(true);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [runtime, attempt]);

  if (userId) {
    return (
      <GroupChatWidget
        key={`${groupId}:${userId}`}
        groupId={groupId}
        userId={userId}
        runtime={runtime}
        {...groupInfo}
      />
    );
  }
  if (!failed) return null;
  return (
    <div
      role="status"
      className="fixed top-[100px] right-6 z-40 flex items-center gap-2 rounded-[4px] bg-gray-600/80 px-4 py-1.5 text-body2-14R text-white shadow-[0_0_12px_#00000026] backdrop-blur-[4px]"
    >
      채팅에 연결할 수 없어요.
      <button
        type="button"
        className="underline"
        onClick={() => setAttempt((value) => value + 1)}
      >
        다시 연결
      </button>
    </div>
  );
}
