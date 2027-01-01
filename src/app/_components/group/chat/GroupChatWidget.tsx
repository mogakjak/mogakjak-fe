"use client";
/* eslint-disable @next/next/no-img-element -- 그룹 이미지는 외부 호스트가 다양해 next/image 허용 목록으로 다룰 수 없다. */

import { PointerEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import clsx from "clsx";
import { useGroupChat } from "@/app/_hooks/chat/useGroupChat";
import type { ChatRuntime } from "@/app/_lib/group-chat/runtime";
import type { RecoverySnapshot } from "@/app/_lib/group-chat/engine/recovery.mjs";
import {
  CHAT_SIZE,
  canSendChat,
  chatError,
  clamp,
} from "@/app/_lib/group-chat/presentation";
import ChatComposer from "./ChatComposer";
import ChatFab, { FAB_SIZE, type Point } from "./ChatFab";
import ChatMessageList from "./ChatMessageList";

const SIDE_GAP = 24;
const TOP_GAP = 100; // 헤더 72 + 간격 28
const BOTTOM_GAP = 28;
const PANEL_GAP = 16;
const RESIZE_KEY_STEP = 20;
// 이전 버튼(우측 하단)에서 저장한 좌표를 물려받지 않도록 별도 키를 쓴다.
const POSITION_KEY = "groupChat.position";
const DEFAULT_GROUP_IMAGE = "/favicon.svg";

type Size = { width: number; height: number };

const clampFab = (point: Point, viewport: Size): Point => ({
  x: clamp(point.x, SIDE_GAP, viewport.width - FAB_SIZE - SIDE_GAP),
  y: clamp(point.y, TOP_GAP, viewport.height - FAB_SIZE - BOTTOM_GAP),
});

function readSavedPosition(): Point | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(POSITION_KEY) ?? "null");
    return Number.isFinite(saved?.x) && Number.isFinite(saved?.y) ? saved : null;
  } catch {
    return null;
  }
}

function getNotice(snapshot: RecoverySnapshot | null) {
  if (!snapshot) return null;
  const { phase, lastError, completedSequence } = snapshot;
  if (phase === "ended") return { text: chatError(403), canReconnect: false };
  if (phase === "auth-required") return { text: chatError(401), canReconnect: true };
  const status = lastError?.status;
  if (phase === "ready" && (status === 400 || status === 409)) {
    return { text: chatError(status), canReconnect: false };
  }
  const disconnected = phase !== "ready" && (completedSequence !== null || lastError);
  if (!disconnected && !lastError) return null;
  return {
    text: "연결이 끊겼어요. 다시 연결하는 중...",
    canReconnect: phase === "offline" || phase === "blocked",
  };
}

type GroupChatWidgetProps = {
  groupId: string;
  userId: string;
  groupName: string;
  groupImageUrl?: string | null;
  focusingCount?: number;
  runtime: ChatRuntime;
};

export default function GroupChatWidget({
  groupId,
  userId,
  groupName,
  groupImageUrl,
  focusingCount,
  runtime,
}: GroupChatWidgetProps) {
  const chat = useGroupChat(groupId, userId, runtime);
  const { snapshot, setOpen: syncOpen, rendered: confirmRendered } = chat;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [viewport, setViewport] = useState<Size | null>(null);
  const [moved, setMoved] = useState<Point | null>(null);
  const [size, setSize] = useState<Size>({
    width: CHAT_SIZE.width,
    height: CHAT_SIZE.height,
  });
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  const resizeRef = useRef<{ start: Point; size: Size } | null>(null);

  useEffect(() => {
    const measure = () => setViewport({ width: innerWidth, height: innerHeight });
    measure();
    setMoved(readSavedPosition());
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    syncOpen(open);
    if (open) inputRef.current?.focus();
    else if (restoreFocusRef.current) fabRef.current?.focus();
    restoreFocusRef.current = open;
  }, [open, syncOpen]);

  const ready = snapshot?.phase === "ready" && snapshot.completedSequence !== null;
  const ended = snapshot?.phase === "ended";

  useEffect(() => {
    if (open && ready) confirmRendered(snapshot?.messages.at(-1)?.sequence ?? "0");
  }, [open, ready, snapshot?.messages, confirmRendered]);

  if (!viewport) return null;

  const fab = clampFab(moved ?? { x: Infinity, y: TOP_GAP }, viewport);
  // 버튼이 있는 쪽 모서리에 채팅창을 붙이고, 반대쪽 모서리로 크기를 조절한다.
  const alignRight = fab.x + FAB_SIZE / 2 >= viewport.width / 2;
  const alignBottom = fab.y + FAB_SIZE / 2 > viewport.height / 2;
  const maxWidth = Math.min(CHAT_SIZE.maxWidth, viewport.width - PANEL_GAP * 2);
  const maxHeight = Math.min(
    CHAT_SIZE.maxHeight,
    Math.max(viewport.height - TOP_GAP - PANEL_GAP, Math.min(CHAT_SIZE.minHeight, viewport.height)),
  );
  const width = Math.min(clamp(size.width, CHAT_SIZE.minWidth, CHAT_SIZE.maxWidth), maxWidth);
  const height = Math.min(clamp(size.height, CHAT_SIZE.minHeight, CHAT_SIZE.maxHeight), maxHeight);
  const left = clamp(
    alignRight ? fab.x + FAB_SIZE - width : fab.x,
    PANEL_GAP,
    viewport.width - width - PANEL_GAP,
  );
  const top = clamp(
    alignBottom ? fab.y + FAB_SIZE - height : fab.y,
    PANEL_GAP,
    viewport.height - height - PANEL_GAP,
  );

  const move = (point: Point) => {
    const next = clampFab(point, viewport);
    setMoved(next);
    try {
      sessionStorage.setItem(POSITION_KEY, JSON.stringify(next));
    } catch {
      // 저장소를 쓸 수 없으면 이번 화면에서만 위치를 유지한다.
    }
  };

  const resizeBy = (base: Size, dx: number, dy: number) =>
    setSize({
      width: clamp(base.width + (alignRight ? -dx : dx), CHAT_SIZE.minWidth, maxWidth),
      height: clamp(base.height + (alignBottom ? -dy : dy), CHAT_SIZE.minHeight, maxHeight),
    });

  const resizeHandlers = (horizontal: boolean, vertical: boolean) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizeRef.current = {
        start: { x: event.clientX, y: event.clientY },
        size: { width, height },
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const drag = resizeRef.current;
      if (!drag) return;
      resizeBy(
        drag.size,
        horizontal ? event.clientX - drag.start.x : 0,
        vertical ? event.clientY - drag.start.y : 0,
      );
    },
    onPointerUp: () => {
      resizeRef.current = null;
    },
    onPointerCancel: () => {
      resizeRef.current = null;
    },
  });

  const canSubmit = ready && canSendChat(draft);
  const submit = () => {
    if (!canSubmit || !chat.send(draft)) return;
    setDraft("");
    inputRef.current?.focus();
  };

  const { preview, readState } = snapshot ?? {};
  const previewSender = snapshot?.messages.find(
    (message) => message.id === preview?.messageId,
  )?.sender;

  return createPortal(
    open ? (
      <section
        role="dialog"
        aria-label={`${groupName} 그룹 채팅`}
        className="fixed z-40 rounded-[20px] shadow-[0_0_20px_#00000040]"
        style={{ left, top, width, height }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing) setOpen(false);
        }}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-[20px] bg-gray-200">
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-300 bg-white p-5">
            <div className="flex min-w-0 items-center gap-4">
              <img
                src={groupImageUrl || DEFAULT_GROUP_IMAGE}
                alt=""
                className="size-12 shrink-0 rounded-lg border border-gray-200 object-cover"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <strong className="truncate text-body1-16SB text-black">{groupName}</strong>
                {focusingCount !== undefined && (
                  <span className="text-caption-12R text-gray-500">
                    {focusingCount}명 함께 몰입 중
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="채팅창 접기"
              onClick={() => setOpen(false)}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-gray-200"
            >
              <Image src="/Icons/chat/close.svg" alt="" width={24} height={24} />
            </button>
          </header>

          <ChatMessageList
            snapshot={snapshot}
            userId={userId}
            panelWidth={width}
            notice={getNotice(snapshot)}
            onReconnect={chat.reconnect}
            onLoadOlder={chat.older}
            onRetry={chat.retry}
          />

          <ChatComposer
            inputRef={inputRef}
            draft={draft}
            onDraftChange={setDraft}
            onSubmit={submit}
            canSubmit={canSubmit}
            ended={ended}
            panelWidth={width}
            panelHeight={height}
          />
        </div>

        <div
          {...resizeHandlers(true, false)}
          className={clsx(
            "absolute inset-y-5 w-2 cursor-ew-resize touch-none",
            alignRight ? "-left-1" : "-right-1",
          )}
        />
        <div
          {...resizeHandlers(false, true)}
          className={clsx(
            "absolute inset-x-5 h-2 cursor-ns-resize touch-none",
            alignBottom ? "-top-1" : "-bottom-1",
          )}
        />
        <button
          type="button"
          aria-label="채팅창 크기 조절"
          title="드래그 또는 방향키로 크기 조절"
          {...resizeHandlers(true, true)}
          onKeyDown={(event) => {
            const dx = { ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0;
            const dy = { ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0;
            if (!dx && !dy) return;
            event.preventDefault();
            resizeBy({ width, height }, dx * RESIZE_KEY_STEP, dy * RESIZE_KEY_STEP);
          }}
          className={clsx(
            "absolute size-5 touch-none rounded-full",
            alignRight ? "-left-1" : "-right-1",
            alignBottom ? "-top-1" : "-bottom-1",
            alignRight === alignBottom ? "cursor-nwse-resize" : "cursor-nesw-resize",
          )}
        />
      </section>
    ) : (
      <ChatFab
        buttonRef={fabRef}
        position={fab}
        alignRight={alignRight}
        hasNew={readState?.hasNew === true}
        preview={
          preview && readState?.hasNew !== false
            ? {
                nickname: previewSender?.nickname ?? "",
                content: preview.content,
              }
            : null
        }
        onOpen={() => setOpen(true)}
        onMove={move}
      />
    ),
    document.body,
  );
}
