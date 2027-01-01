"use client";

import { PointerEvent, RefObject, useRef } from "react";
import Image from "next/image";
import clsx from "clsx";

export const FAB_SIZE = 76;
const KEY_STEP = 20;
const DRAG_THRESHOLD = 6;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

export type Point = { x: number; y: number };

type ChatFabProps = {
  buttonRef: RefObject<HTMLButtonElement | null>;
  position: Point;
  alignRight: boolean;
  hasNew: boolean;
  preview: { nickname: string; content: string } | null;
  onOpen: () => void;
  onMove: (position: Point) => void;
};

export default function ChatFab({
  buttonRef,
  position,
  alignRight,
  hasNew,
  preview,
  onOpen,
  onMove,
}: ChatFabProps) {
  const dragRef = useRef<{ start: Point; origin: Point; moved: boolean } | null>(null);
  const skipClickRef = useRef(false);

  const handlePointerMove = (event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.start.x;
    const dy = event.clientY - drag.start.y;
    if (Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD) drag.moved = true;
    if (drag.moved) onMove({ x: drag.origin.x + dx, y: drag.origin.y + dy });
  };

  return (
    <div
      className="fixed z-40 size-[76px]"
      style={{ left: position.x, top: position.y }}
    >
      {preview && (
        <button
          type="button"
          onClick={onOpen}
          className={clsx(
            "absolute top-0.5 flex h-[72px] w-max max-w-[min(360px,calc(100vw-132px))] min-w-[117px] flex-col justify-center gap-2 rounded-2xl bg-white px-4 text-left leading-normal shadow-[0_0_20px_#00000040]",
            alignRight ? "right-full mr-2" : "left-full ml-2",
          )}
        >
          <span className="flex w-full gap-2 text-[14px] whitespace-nowrap">
            <span className="truncate font-semibold text-black">{preview.nickname}</span>
            <span className="shrink-0 text-gray-500">방금 전</span>
          </span>
          <span role="status" className="w-full truncate text-[16px] text-black">
            {preview.content}
          </span>
        </button>
      )}

      <button
        ref={buttonRef}
        type="button"
        aria-label="그룹 채팅 열기"
        title="드래그 또는 Alt+방향키로 이동"
        className="relative size-full touch-none rounded-full select-none"
        onClick={() => {
          if (skipClickRef.current) skipClickRef.current = false;
          else onOpen();
        }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          skipClickRef.current = false;
          dragRef.current = {
            start: { x: event.clientX, y: event.clientY },
            origin: position,
            moved: false,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => {
          skipClickRef.current = dragRef.current?.moved ?? false;
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onKeyDown={(event) => {
          const step = ARROWS[event.key];
          if (!event.altKey || !step) return;
          event.preventDefault();
          onMove({ x: position.x + step[0], y: position.y + step[1] });
        }}
      >
        {/* 그림자를 포함한 112px 에셋이라 버튼(72px) 밖으로 20px씩 넘친다. */}
        <Image
          src="/Icons/chat/fab.svg"
          alt=""
          width={112}
          height={112}
          draggable={false}
          className="pointer-events-none absolute -top-[18px] -left-[18px] max-w-none"
        />
      </button>
      {/* 버튼의 aria-label에 가려지지 않도록 버튼 밖에 둔다. */}
      {hasNew && (
        <span
          role="img"
          aria-label="새 메시지"
          className="pointer-events-none absolute top-0 left-[52px]"
        >
          <Image src="/Icons/chat/new.svg" alt="" width={24} height={24} />
        </span>
      )}
    </div>
  );
}
