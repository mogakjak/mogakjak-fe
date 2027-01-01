"use client";

import { RefObject, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { Button } from "@/components/button";
import { inputLineLimit, limitChatInput } from "@/app/_lib/group-chat/presentation";

const LINE_HEIGHT = 22.4;
// 한 줄 배치에서 글자 영역을 뺀 나머지: 좌우 여백 40 + 간격 8 + 전송 76 + 입력란 여백·테두리 42 + 지우기 32
const SINGLE_LINE_CHROME = 198;

type ChatComposerProps = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  draft: string;
  onDraftChange: (draft: string) => void;
  onSubmit: () => void;
  canSubmit: boolean;
  ended: boolean;
  panelWidth: number;
  panelHeight: number;
};

export default function ChatComposer({
  inputRef,
  draft,
  onDraftChange,
  onSubmit,
  canSubmit,
  ended,
  panelWidth,
  panelHeight,
}: ChatComposerProps) {
  const mirrorRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<number | null>(null);
  const [wraps, setWraps] = useState(false);
  const maxLines = inputLineLimit(panelHeight);
  const multiline = wraps && maxLines > 1;

  // 배치가 바뀌면 입력란 너비도 바뀌므로, 항상 한 줄 배치 너비를 기준으로 줄바꿈 여부를 판단한다.
  useLayoutEffect(() => {
    setWraps((mirrorRef.current?.offsetHeight ?? 0) > LINE_HEIGHT * 1.5);
  }, [draft, panelWidth]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "0px";
    input.style.height = `${Math.min(Math.max(input.scrollHeight, LINE_HEIGHT), maxLines * LINE_HEIGHT)}px`;
  }, [inputRef, draft, multiline, maxLines, panelWidth]);

  useLayoutEffect(() => {
    if (caretRef.current === null) return;
    inputRef.current?.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  }, [inputRef, draft]);

  const change = (input: HTMLTextAreaElement) => {
    const limited = limitChatInput(draft, input.value, input.selectionStart);
    if (limited.text !== input.value) caretRef.current = limited.caret;
    onDraftChange(limited.text);
  };

  return (
    <form
      className={clsx(
        "relative flex shrink-0 gap-2 border-t border-gray-300 bg-white px-5 pt-5 pb-7",
        multiline ? "flex-col items-end" : "items-center",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div
        ref={mirrorRef}
        aria-hidden
        className="invisible absolute top-0 left-0 whitespace-pre-wrap break-words text-body1-16R"
        style={{ width: Math.max(panelWidth - SINGLE_LINE_CHROME, 0) }}
      >
        {draft + "\u200b"}
      </div>

      <div
        className={clsx(
          "flex min-w-0 gap-2 rounded-lg border border-gray-200 bg-gray-100 pl-5",
          multiline ? "w-full items-center py-3 pr-1" : "h-12 flex-1 items-center pr-5",
        )}
      >
        <textarea
          ref={inputRef}
          rows={1}
          aria-label="메시지 입력"
          placeholder={ended ? "채팅이 종료되었어요" : "메시지를 입력해주세요"}
          value={draft}
          disabled={ended}
          onChange={(event) => change(event.target)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              event.keyCode !== 229
            ) {
              event.preventDefault();
              onSubmit();
            }
          }}
          className="block min-w-0 flex-1 resize-none overflow-y-auto overscroll-contain bg-transparent text-body1-16R text-black outline-none [scrollbar-color:var(--color-gray-400)_transparent] [scrollbar-width:thin] placeholder:text-gray-500"
        />
        {draft && !multiline && !ended && (
          <button
            type="button"
            aria-label="입력 내용 지우기"
            className="shrink-0"
            onClick={() => {
              onDraftChange("");
              inputRef.current?.focus();
            }}
          >
            <Image src="/Icons/chat/clear.svg" alt="" width={24} height={24} />
          </button>
        )}
      </div>

      <Button
        type="submit"
        aria-label="메시지 전송"
        disabled={!canSubmit}
        className="shrink-0 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
      >
        전송
      </Button>
    </form>
  );
}
