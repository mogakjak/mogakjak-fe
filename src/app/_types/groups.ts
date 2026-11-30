export type MyGroup = {
  groupId: string;
  groupName: string;
  imageUrl?: string;
  isOfficialLounge?: boolean;
  currentMemberCount?: number;
  maxMemberCount?: number;
  hasEntered?: boolean;
  myFocusCheckEnabled?: boolean;
  todayQuote?: QuoteCard | null;
  members: HomeGroupMember[];
  /** 표시 전용 공식 라운지 NPC (실제 사용자/집중 기록 없음) */
  npcMembers?: LoungeNpcMember[];
  /** 화면 노출용 인원 수 (실제 사용자 + NPC, 실제 0명일 때 홈 노출 보정 포함) */
  displayMemberCount?: number;
};

/** A: 모각이(장시간 몰입형), B: 집중이(규칙적 몰입형), C: 동동이(유동적 작업형) */
export type LoungeNpcType = "A" | "B" | "C";

export type LoungeNpcMember = {
  npcId: string;
  npcType: LoungeNpcType;
  nickname: string;
  profileUrl?: string | null;
  level: number;
  participationStatus: "NOT_PARTICIPATING" | "RESTING" | "PARTICIPATING";
  enteredAt?: string | null;
  /** NPC 타이머는 비공개 정책이라 화면에 노출하지 않음 */
  personalTimerSeconds?: number | null;
  todoTitle?: string | null;
};

/** 멤버카드에 노출하는 선택 작업 스냅샷 (누적 몰입 시간) */
export type MemberTodoSnapshot = {
  id: string;
  title?: string | null;
  actualTimeInSeconds?: number | null;
};

export type HomeGroupMember = {
  userId: string;
  nickname: string;
  profileUrl: string;
  level: number;
  role?: "HOST" | "MEMBER";
  isActive?: boolean;
  lastActivityAt?: string | null;
  participationStatus?: "NOT_PARTICIPATING" | "RESTING" | "PARTICIPATING";
  enteredAt?: string | null;
  daysSinceLastParticipation?: number | null;
  personalTimerSeconds?: number | null;
  todoTitle?: string | null;
  todo?: MemberTodoSnapshot | null;
  lastActiveAt?: string | null;
  cheerCount?: number | null;
  isMate?: boolean;
};

export type Mate = {
  userId: string;
  nickname: string;
  profileUrl: string;
  level: number;
  groupNames: string[];
  role?: "HOST" | "MEMBER"; // 그룹 내 역할
  isActive?: boolean; // 활동 중 여부 (웹사이트 접속 중이거나 개인 타이머 실행 중)
  lastActivityAt?: string | null; // 마지막 활동 시간 (ISO 8601 형식)
};

export type SortInfo = {
  direction: string;
  nullHandling: string;
  ascending: boolean;
  property: string;
  ignoreCase: boolean;
};

export type PageableInfo = {
  unpaged: boolean;
  pageNumber: number;
  pageSize: number;
  paged: boolean;
  offset: number;
  sort: SortInfo[];
};

export type PageResponse<T> = {
  totalElements: number;
  totalPages: number;
  pageable: PageableInfo;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  size: number;
  content: T[];
  number: number;
  sort: SortInfo[];
  empty: boolean;
};

export type MatesPage = PageResponse<Mate>;

export type InviteMateStatus =
  | "CAN_INVITE"
  | "ALREADY_INVITED"
  | "ALREADY_GROUP_MEMBER"
  | "ALREADY_IN_OFFICIAL_LOUNGE";

export type InviteMate = {
  userId: string;
  nickname: string;
  profileUrl: string;
  level: number;
  groupNames: string[];
  inviteStatus: InviteMateStatus;
  isActive?: boolean;
  lastActivityAt?: string | null;
};

export type InviteMatesPage = PageResponse<InviteMate>;

export type CreateGroupBody = {
  name: string;
  imageUrl: string;
};

// 그룹 상세
export type GroupDetail = {
  groupId: string;
  name: string;
  imageUrl: string;
  accumulatedDuration?: number; // @deprecated 그룹 타이머 제거 예정
  members: GroupMembers;
  progressRate?: number; // @deprecated 그룹 목표 제거 예정
  groupGoal?: GroupGoal; // @deprecated 그룹 목표 제거 예정
  participatingMemberCount?: number;
  totalMemberCount?: number;
};

// 그룹 공동 목표
export type GroupGoal = {
  groupId: string;
  goalHours: number;
  goalMinutes: number;
};

// 그룹 멤버
export type GroupMembers = {
  userId: string;
  nickname: string;
  profileUrl: string;
  level?: number;
}[];

// 그룹 멤버 상태 (실시간 업데이트용)
export type GroupMemberStatus = {
  groupId: string;
  userId: string;
  nickname: string;
  profileUrl?: string;
  level: number;
  role?: "HOST" | "MEMBER";
  participationStatus: "NOT_PARTICIPATING" | "RESTING" | "PARTICIPATING";
  enteredAt?: string;
  daysSinceLastParticipation?: number;
  personalTimerSeconds?: number;
  todoTitle?: string;
  todo?: MemberTodoSnapshot | null;
  cheerCount?: number;
};

// 알림
export type NotiReq = {
  notificationCycle: number;
};

export type NotiRes = {
  groupId: string;
  groupName: string;
  isNotificationAgreed: boolean;
  notificationCycle: number;
  notificationMessage: string;
};

export type GroupFocusCheckReq = {
  enabled: boolean;
};

export type GroupFocusCheckRes = {
  groupId: string;
  myFocusCheckEnabled: boolean;
};

//  목표시간
export interface GroupGoalReq {
  hour: number;
  minute: number;
}

export interface GroupGoalRes {
  groupId: string;
  goalHours: number;
  goalMinutes: number;
}

//초대
export type InviteRequest = {
  inviteeId: string;
};

export type InviteResponse = {
  statusCode: number;
  message: string;
  data: Record<string, never>; // 빈 객체
};

// 콕 찌르기 관련 타입
export type CommonGroup = {
  groupId: string;
  groupName: string;
  imageUrl?: string;
  memberCount: number;
  maxMemberCount: number;
  myParticipationStatus: "NOT_PARTICIPATING" | "RESTING" | "PARTICIPATING";
  targetParticipationStatus: "NOT_PARTICIPATING" | "RESTING" | "PARTICIPATING";
};

export type PokeRequest = {
  targetUserId: string;
  groupId: string;
};

export type PokeNotification = {
  fromUserId: string;
  fromUserNickname: string;
  targetUserId: string;
  groupId: string;
  groupName: string;
  message: string;
};

export type CheerNotification = {
  fromUserId: string;
  fromUserNickname: string;
  targetUserId: string;
  groupId: string;
  groupName: string;
  message: string;
};

export type GroupMeta = {
  groupId: string;
  groupName: string;
};

export type GroupHostAckStatus = {
  needsAcknowledgment: boolean;
};

export type QuoteCard = {
  id: string;
  content: string;
  author: string;
};
