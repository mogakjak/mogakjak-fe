"use client";
/* eslint-disable @next/next/no-img-element -- 프로필 이미지는 외부 호스트가 다양해 next/image 허용 목록으로 다룰 수 없다. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import type { RecoverySnapshot } from "@/app/_lib/group-chat/engine/recovery.mjs";
import { buildChatRows, chatTime } from "@/app/_lib/group-chat/presentation";

const DEFAULT_PROFILE = "/profileDefault.svg";
const BOTTOM_THRESHOLD = 40;
const LOAD_OLDER_THRESHOLD = 80;
const BUBBLE =
  "min-w-[46px] rounded-b-2xl p-3 text-body1-16R text-black whitespace-pre-wrap [overflow-wrap:anywhere]";
const SENT_BUBBLE = `${BUBBLE} rounded-tl-2xl rounded-tr-[4px] bg-red-100`;
const RECEIVED_BUBBLE = `${BUBBLE} rounded-tl-[4px] rounded-tr-2xl bg-white`;
const TIME = "shrink-0 text-caption-12R text-gray-500 whitespace-nowrap";

/** 시각이 들어올 자리에 표시한다. 금방 끝나는 전송에서는 깜빡이지 않도록 0.3초 뒤에 나타난다. */
function SendingIndicator() {
  return (
    <span
      role="img"
      aria-label="전송 중"
      className="mb-0.5 flex w-8 shrink-0 justify-end transition-opacity delay-300 duration-150 starting:opacity-0"
    >
      <span className="size-3.5 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" />
    </span>
  );
}

type ChatMessageListProps = {
  snapshot: RecoverySnapshot | null;
  userId: string;
  panelWidth: number;
  notice: { text: string; canReconnect: boolean } | null;
  onReconnect: () => void;
  onLoadOlder: () => Promise<void>;
  onRetry: (clientMessageId: string) => void;
};

export default function ChatMessageList({
  snapshot,
  userId,
  panelWidth,
  notice,
  onReconnect,
  onLoadOlder,
  onRetry,
}: ChatMessageListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const lastIdRef = useRef<string | null>(null);
  const requestCountRef = useRef(0);
  const anchorRef = useRef<{ id: string; offset: number } | null>(null);
  const [newBelow, setNewBelow] = useState(false);

  const messages = snapshot?.messages;
  const rows = useMemo(() => buildChatRows(messages ?? []), [messages]);
  const requestedAtRef = useRef(new Map<string, string>());
  const requestCount = snapshot?.requests.length ?? 0;
  const loadingOlder = snapshot?.loadingOlder ?? false;
  const ended = snapshot?.phase === "ended";
  const ready = snapshot?.phase === "ready" && snapshot.completedSequence !== null;
  const loaded = snapshot?.completedSequence != null;
  const canLoadOlder = ready && !!snapshot?.hasOlder && !loadingOlder;

  // 서버에 저장된 메시지가 도착하면 같은 요청의 임시 말풍선은 감춘다.
  const pending = (snapshot?.requests ?? []).filter(
    (request) =>
      request.status !== "sent" &&
      !messages?.some(
        (message) =>
          message.sender.userId === userId &&
          message.clientMessageId === request.clientMessageId,
      ),
  );

  // 전송 요청에는 시각이 없어, 화면에 처음 나타난 시각을 실패한 말풍선 옆에 표시한다.
  for (const { clientMessageId } of pending) {
    if (!requestedAtRef.current.has(clientMessageId)) {
      requestedAtRef.current.set(clientMessageId, new Date().toISOString());
    }
  }

  const scrollToBottom = useCallback(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    pinnedRef.current = true;
    setNewBelow(false);
  }, []);

  const loadOlder = useCallback(() => {
    const list = listRef.current;
    if (!list || !canLoadOlder || anchorRef.current) return;
    const top = list.getBoundingClientRect().top;
    const first = [...list.querySelectorAll<HTMLElement>("[data-message-id]")].find(
      (node) => node.getBoundingClientRect().bottom >= top,
    );
    if (first) {
      anchorRef.current = {
        id: first.dataset.messageId!,
        offset: first.getBoundingClientRect().top - top,
      };
    }
    void onLoadOlder().catch(() => {}); // 실패하면 다시 스크롤할 때 재시도한다.
  }, [canLoadOlder, onLoadOlder]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const latest = messages?.at(-1);
    const latestId = latest?.id ?? null;
    const arrived = latestId !== lastIdRef.current;
    const first = lastIdRef.current === null;
    const mine =
      (arrived && latest?.sender.userId === userId) ||
      requestCount > requestCountRef.current;
    lastIdRef.current = latestId;
    requestCountRef.current = requestCount;

    if (anchorRef.current && !loadingOlder) {
      const { id, offset } = anchorRef.current;
      anchorRef.current = null;
      const node = [...list.querySelectorAll<HTMLElement>("[data-message-id]")].find(
        (element) => element.dataset.messageId === id,
      );
      if (node) {
        list.scrollTop +=
          node.getBoundingClientRect().top - list.getBoundingClientRect().top - offset;
      }
      if (arrived && !first && !mine) setNewBelow(true);
    } else if (pinnedRef.current || first || mine) {
      scrollToBottom();
    } else if (arrived) {
      setNewBelow(true);
    }
  }, [messages, loadingOlder, requestCount, userId, scrollToBottom]);

  // 내역이 화면보다 짧으면 스크롤이 생기지 않으므로 바로 이전 대화를 채운다.
  useEffect(() => {
    const list = listRef.current;
    if (list && list.clientHeight > 0 && list.scrollHeight <= list.clientHeight) loadOlder();
    // 로딩 실패가 곧바로 반복 호출로 이어지지 않도록 메시지가 바뀔 때만 확인한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages?.length, ready]);

  // 창 크기나 입력란 높이가 바뀌어도 최하단 조회 상태를 유지한다.
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  const bubbleStyle = { maxWidth: Math.max(360, panelWidth - 176) };
  const lastIsMine = messages?.at(-1)?.sender.userId === userId;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {notice ? (
        <div
          role="status"
          className="absolute top-3 left-1/2 z-10 flex min-h-9 w-[360px] max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-2 rounded-[4px] bg-gray-600/80 px-4 py-1.5 text-body2-14R text-white shadow-[0_0_12px_#00000026] backdrop-blur-[4px]"
        >
          <Image src="/Icons/chat/warning.svg" alt="" width={24} height={24} />
          <span className="min-w-0 flex-1">{notice.text}</span>
          {notice.canReconnect && (
            <button type="button" className="shrink-0 underline" onClick={onReconnect}>
              다시 연결
            </button>
          )}
        </div>
      ) : (
        loadingOlder && (
          <p
            role="status"
            className="absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gray-600/80 px-4 py-1.5 text-caption-12R text-white"
          >
            이전 대화를 불러오는 중…
          </p>
        )
      )}

      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-4 [overflow-anchor:none] [scrollbar-color:var(--color-gray-400)_transparent] [scrollbar-width:thin]"
        onScroll={(event) => {
          const list = event.currentTarget;
          pinnedRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight <= BOTTOM_THRESHOLD;
          if (pinnedRef.current) setNewBelow(false);
          if (list.scrollTop <= LOAD_OLDER_THRESHOLD) loadOlder();
        }}
      >
        {!loaded && !ended && !notice && (
          <p role="status" className="m-auto text-body2-14R text-gray-600">
            대화를 불러오고 있어요…
          </p>
        )}
        {ready && rows.length === 0 && pending.length === 0 && (
          <div className="m-auto flex max-h-full min-h-0 flex-col items-center gap-[15px]">
            {/* 최소 크기 채팅창에서도 안내 문구가 보이도록 캐릭터만 줄어든다. */}
            <Image
              src="/Icons/chat/empty.svg"
              alt=""
              width={160}
              height={160}
              className="min-h-0 shrink object-contain"
            />
            <p className="shrink-0 text-center text-body2-14R text-gray-600">
              아직 대화가 없어요.
              <br />
              첫 메시지를 남겨보세요!
            </p>
          </div>
        )}

        <ol role="log" aria-live="polite" aria-relevant="additions text">
          {rows.map(({ message, date, showSender, showTime }, index) => {
            const mine = message.sender.userId === userId;
            const { nickname, profileUrl, groupRole, isDeleted } = message.sender;
            const time = showTime && (
              <time dateTime={message.sentAt} className={TIME}>
                {chatTime(message.sentAt)}
              </time>
            );
            return (
              <li
                key={message.id}
                data-message-id={message.id}
                data-sequence={message.sequence}
                className={clsx(index > 0 && (showSender ? "mt-4" : "mt-2"))}
              >
                {date && (
                  <div className="mb-4 py-2 text-center text-[12px] leading-[14px] text-gray-500">
                    {date}
                  </div>
                )}
                {mine ? (
                  <div className="flex items-end justify-end gap-2">
                    {time}
                    <p className={SENT_BUBBLE} style={bubbleStyle}>
                      {message.content}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <div className="w-10 shrink-0">
                      {showSender && (
                        <img
                          src={(!isDeleted && profileUrl) || DEFAULT_PROFILE}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="size-10 rounded-full object-cover"
                          onError={(event) => {
                            if (!event.currentTarget.src.endsWith(DEFAULT_PROFILE)) {
                              event.currentTarget.src = DEFAULT_PROFILE;
                            }
                          }}
                        />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      {showSender && (
                        <div className="flex items-center gap-1 text-body2-14R text-black">
                          <span className="truncate">
                            {isDeleted ? "탈퇴한 사용자" : nickname}
                          </span>
                          {groupRole === "HOST" && !isDeleted && (
                            <Image
                              src="/Icons/chat/crown.svg"
                              alt=""
                              role="img"
                              aria-label="방장"
                              width={16}
                              height={16}
                            />
                          )}
                        </div>
                      )}
                      <div className="flex items-end gap-2">
                        <p className={RECEIVED_BUBBLE} style={bubbleStyle}>
                          {message.content}
                        </p>
                        {time}
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          })}

          {pending.map((request, index) => (
            <li
              key={request.clientMessageId}
              className={clsx(
                "flex flex-col items-end gap-2",
                (index > 0 || rows.length > 0) &&
                  (index > 0 || lastIsMine ? "mt-2" : "mt-4"),
              )}
            >
              <div className="flex max-w-full items-end justify-end gap-2">
                {request.status === "failed" ? (
                  <span className={TIME}>
                    {chatTime(requestedAtRef.current.get(request.clientMessageId)!)}
                  </span>
                ) : (
                  <SendingIndicator />
                )}
                <p className={SENT_BUBBLE} style={bubbleStyle}>
                  {request.content}
                </p>
              </div>
              {request.status === "failed" && (
                <div className="flex items-center gap-2 text-[12px] leading-[14px]">
                  <span className="text-negative">전송 실패</span>
                  {!ended && (
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => onRetry(request.clientMessageId)}
                      className="flex items-center gap-1 rounded-full bg-white px-2.5 py-[5px] font-semibold text-gray-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Image src="/Icons/chat/retry.svg" alt="" width={14} height={14} />
                      재전송
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>

      {newBelow && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-3 left-1/2 flex h-9 -translate-x-1/2 items-center gap-1 rounded-full bg-gray-600/80 px-5 text-body2-14SB text-white shadow-[0_0_12px_#00000026] backdrop-blur-[4px]"
        >
          새 메시지
          <span className="grid size-6 place-items-center">
            <Image
              src="/Icons/chat/arrow.svg"
              alt=""
              width={14}
              height={15}
              className="-scale-y-100"
            />
          </span>
        </button>
      )}
    </div>
  );
}
