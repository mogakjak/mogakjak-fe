# 그룹 채팅 3.05 프론트 연동 (#119)

일반 그룹과 입장 중 공식 라운지에 채팅 FAB/창을 연결한다. 이전 내역, 일반 텍스트·이모지, 같은 ID 재전송, 주기적 누락 복구, 그룹별 New와 다중 탭 확인 상태를 지원한다. Markdown은 렌더링하지 않는다.

## 화면 및 연결

- 화면은 Figma 3.05를 따른다. 창은 기본 536×520px, 최소 360×280px, 최대 900×840px이며 viewport를 넘지 않는다. 크기 조절과 FAB 드래그/Alt+방향키 이동을 지원하고, FAB 좌표만 sessionStorage에 보관한다. 메시지·초안·토큰은 저장하지 않는다.
- 입력은 원문 코드 포인트 기준 2,000자, Enter 전송/Shift+Enter 줄바꿈/IME 보호, 창 높이에 따라 최대 1/3/8/16줄까지 늘어나고 이후 내부 스크롤. 2,000자를 넘는 입력은 잘라낸다. Figma에 없는 글자 수와 이모지 선택기는 두지 않으며, 이모지는 기기 키보드로 입력한다. 접으면 초안을 유지하며 실제 새로고침을 넘는 보존은 제공하지 않는다.
- 열린 창에서 수신·렌더 완료한 위치만 확인 처리한다. 접힌 창은 New만 표시하며 상대방 실시간 미리보기는 최초 수신 후 30초에 만료한다. 홈 그룹 카드의 New는 30초마다 조회한다. 안 읽은 개수는 제공하지 않는다.
- 위로 스크롤하면 이전 내역을 불러온다. 이전 내역 추가 시 보이는 메시지를 기준으로 스크롤 위치를 보존한다. 위로 읽는 중 새 메시지가 오면 하단 이동 버튼을 표시한다.
- 채팅 전용 STOMP Client는 기존 타이머/알림 Client와 독립적이다. 재접속 전 기존 `/api` 프록시의 인증 갱신·현재 권한 검사를 거쳐 최신 토큰으로 CONNECT한다. 네트워크 재시도는 최대 5회이며 수동 재연결이 가능하다.
- 소켓 주소는 기존 `getWebSocketUrl()`과 `NEXT_PUBLIC_API_PROXY`를 사용한다. 세션 종료·강퇴·그룹 삭제·라운지 퇴장·계정 탈퇴 시 채팅만 정리한다.
- 엔진 출처와 해시는 `src/app/_lib/group-chat/engine/SOURCE.md`, 동기화 도구는 `scripts/syncGroupChatEngine.mjs` 참조.

## 검증 재현

```sh
npm ci --ignore-scripts
npx tsc --noEmit
npm test -- --runInBand
npm run build
npm audit --omit=dev
```

브라우저 검증은 백엔드 작업 트리에서 실행한다. Java 21, Docker MySQL(33413)의 전용 `issue119_verify` DB, Redis(33616), Node 18+, Chrome이 필요하다. 테스트는 전용 DB를 create-drop하며 운영 주소를 거부한다.

```sh
ISSUE119_MYSQL_URL='jdbc:mysql://127.0.0.1:33413/issue119_verify?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Seoul' \
ISSUE119_FRONTEND_DIR=/absolute/path/to/mogakjak-fe \
ISSUE116_REDIS_PORT=33616 \
./gradlew test --tests '*GroupChatBrowserIntegrationTest' --console=plain
```

실제 프론트 컴포넌트/훅/엔진과 실제 두 백엔드 HTTP·SockJS 서버, MySQL, Redis를 사용한다. 인증은 테스트 JWT를 메모리에 주입하고 공식 라운지 입장 판정만 테스트 fixture로 제어한다. Next 프록시의 실제 운영 쿠키 갱신과 기존 전체 화면 이동은 이 fixture 범위 밖이다. 실패 trace에는 테스트 인증 정보가 포함될 수 있어 커밋하지 않는다.

## 출시 전 확인

백엔드 #113/#116/#118 SQL과 최신 worker를 먼저 반영한다. 프론트·백엔드 두 PR이 모두 필요하다. 추가 #119 SQL은 없다. 배포 환경의 실제 로그인/갱신·라운지 입퇴장 smoke test는 별도로 남는다. 기존 로컬 인증·프록시 수정은 이 브랜치에 포함하지 않았다.

보안 검사에서 발견한 기존 의존성 문제는 Next 15.5.31 및 호환 패치로 정리했다. Next의 PostCSS는 동일 메이저 8.5.35 override를 사용한다. 프로덕션 의존성 audit 기준으로 검증하며 개발 도구 전체의 취약점 0건을 의미하지 않는다.

## 화면 증거

![데스크톱 채팅](images/group-chat-overview.png)

![모바일 장문·입력](images/group-chat-mobile.png)
