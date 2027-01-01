import type { Message as ChatMessage } from './engine/recovery.mjs';

export const CHAT_MAX_LENGTH = 2000;
export const codePointLength = (text: string) => Array.from(text).length;
export function canSendChat(text: string) {
  return codePointLength(text) <= CHAT_MAX_LENGTH && !/^[\p{White_Space}\u200B\uFEFF]*$/u.test(text)
    && !Array.from(text).some(character => character.codePointAt(0)! >= 0xd800 && character.codePointAt(0)! <= 0xdfff);
}
const dateFormatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const chatDate = (time: string) => dateFormatter.format(new Date(time));
export const chatTime = (time: string) => timeFormatter.format(new Date(time));
export function chatError(status?: number) {
  if (status === 401) return '로그인이 만료되었어요. 로그인 후 다시 연결해 주세요.';
  if (status === 403 || status === 404) return '더 이상 이 채팅에 참여할 수 없어요.';
  if (status === 409) return '같은 메시지의 내용이 달라요. 원래 메시지를 확인해 주세요.';
  if (status === 400) return '메시지 내용을 확인해 주세요.';
  return '연결이 불안정해요. 저장된 대화를 다시 확인하고 있어요.';
}

/** 2,000자를 넘기는 입력은 커서 뒤 기존 내용은 지키고, 새로 입력된 부분만 잘라낸다. */
export function limitChatInput(previous: string, next: string, caret: number) {
  const over = codePointLength(next) - CHAT_MAX_LENGTH;
  if (over <= 0) return { text: next, caret };
  const before = Array.from(next.slice(0, caret));
  const old = Array.from(previous);
  let kept = 0;
  while (kept < before.length && before[kept] === old[kept]) kept++;
  const head = before.slice(0, Math.max(kept, before.length - over)).join('');
  const text = Array.from(head + next.slice(caret)).slice(0, CHAT_MAX_LENGTH).join('');
  return { text, caret: Math.min(head.length, text.length) };
}

export type ChatRow = { message: ChatMessage; date: string | null; showSender: boolean; showTime: boolean };
/** 연속 메시지는 첫 줄에만 발신자를, 같은 분의 마지막 줄에만 시각을 표시한다. */
export function buildChatRows(messages: ChatMessage[]): ChatRow[] {
  return messages.map((message, index) => {
    const previous = messages[index - 1], next = messages[index + 1];
    const date = chatDate(message.sentAt);
    const newDate = !previous || chatDate(previous.sentAt) !== date;
    const continues = next?.sender.userId === message.sender.userId
      && chatDate(next.sentAt) === date && chatTime(next.sentAt) === chatTime(message.sentAt);
    return { message, date: newDate ? date : null,
      showSender: newDate || previous.sender.userId !== message.sender.userId, showTime: !continues };
  });
}

export const CHAT_SIZE = { width: 536, height: 520, minWidth: 360, minHeight: 280, maxWidth: 900, maxHeight: 840 };
/** 채팅창 높이별 입력란 최대 줄 수 (3.05 시안) */
export const inputLineLimit = (height: number) => height < 360 ? 1 : height < 520 ? 3 : height < 840 ? 8 : 16;
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
