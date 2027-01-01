export const codePointLength = (text: string) => Array.from(text).length;
export function canSendChat(text: string) {
  return codePointLength(text) <= 2000 && !/^[\p{White_Space}\u200B\uFEFF]*$/u.test(text)
    && !Array.from(text).some(character => character.codePointAt(0)! >= 0xd800 && character.codePointAt(0)! <= 0xdfff);
}
const dateFormatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit', hour12: true });
export const chatDate = (time: string) => dateFormatter.format(new Date(time));
export const chatTime = (time: string) => timeFormatter.format(new Date(time));
export function chatError(status?: number) {
  if (status === 401) return '로그인이 만료되었어요. 로그인 후 다시 연결해 주세요.';
  if (status === 403 || status === 404) return '더 이상 이 채팅에 참여할 수 없어요.';
  if (status === 409) return '같은 메시지의 내용이 달라요. 원래 메시지를 확인해 주세요.';
  if (status === 400) return '메시지 내용을 확인해 주세요.';
  return '연결이 불안정해요. 저장된 대화를 다시 확인하고 있어요.';
}
