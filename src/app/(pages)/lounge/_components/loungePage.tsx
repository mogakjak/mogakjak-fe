"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GroupChat from "@/app/_components/group/chat/GroupChat";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/button";
import AlertModal from "@/app/_components/common/timer/alertModal";
import TimerEndModal from "@/app/_components/common/timerEndModal";
import Icon from "@/app/_components/common/Icons";
import ReviewPopup from "@/app/_components/group/review/reviewPopup";
import ToggleButton from "@/app/_components/group/modal/toggleButton";
import InviteModal from "@/app/_components/home/room/inviteModal";
import PreviewMain from "@/app/_components/home/previewMain";
import SidebarButton from "@/app/(pages)/group/_components/sidebar/sidebarButton";
import { useTimer } from "@/app/_contexts/TimerContext";
import Add from "/Icons/add.svg";
import { useOfficialLoungeSummary } from "@/app/_hooks/lounge/useOfficialLoungeSummary";
import { useOfficialLoungePresenceSubscription } from "@/app/_hooks/lounge/useOfficialLoungePresenceSubscription";
import { useEnterOfficialLounge } from "@/app/_hooks/lounge/useEnterOfficialLounge";
import { useLeaveOfficialLounge } from "@/app/_hooks/lounge/useLeaveOfficialLounge";
import { useSendOfficialLoungeCheer } from "@/app/_hooks/lounge/useSendOfficialLoungeCheer";
import { useUpdateOfficialLoungeFocusCheck } from "@/app/_hooks/lounge/useUpdateOfficialLoungeFocusCheck";
import { useAuthState } from "@/app/_hooks/login/useAuthState";
import { getUserIdFromToken } from "@/app/_lib/getJwtExp";
import { loungeKeys } from "@/app/api/lounge/keys";
import { groupKeys } from "@/app/api/groups/keys";
import GroupFriendField from "@/app/(pages)/group/_components/field/groupFriendField";
import type { HomeGroupMember, LoungeNpcMember } from "@/app/_types/groups";
import { sendGAEvent } from "@next/third-parties/google";
import { useSelectedTodoActualSeconds } from "@/app/_hooks/todo/useSelectedTodoActualSeconds";
import { useRandomQuote } from "@/app/_hooks/quotes/useRandomQuote";

// NPC 입·퇴장(활동 시간 종료, 3~5분 지연 충원/퇴장)은 실제 사용자 이벤트 없이도 일어나므로 주기적으로 갱신
const LOUNGE_SUMMARY_REFETCH_MS = 30 * 1000;

type LoungeEntry =
  | { kind: "member"; member: HomeGroupMember }
  | { kind: "npc"; npc: LoungeNpcMember };

function toDisplayStatus(
  member: Pick<HomeGroupMember, "participationStatus">,
) {
  if (member.participationStatus === "PARTICIPATING") return "active" as const;
  if (member.participationStatus === "RESTING") return "rest" as const;
  return "end" as const;
}

export default function LoungePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const enterMutation = useEnterOfficialLounge();
  const leaveMutation = useLeaveOfficialLounge();
  const cheerMutation = useSendOfficialLoungeCheer();
  const focusMutation = useUpdateOfficialLoungeFocusCheck();
  const { token } = useAuthState();
  const enteredFromHome = searchParams.get("entered") === "1";
  const [entered, setEntered] = useState(enteredFromHome);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const isEnteringRef = useRef(false);
  const hasEnteredRef = useRef(false);
  // 퇴실을 시작한 뒤에는 재입실을 막기 위한 플래그
  const hasLeftRef = useRef(false);
  const leaveRef = useRef(leaveMutation.mutateAsync);
  leaveRef.current = leaveMutation.mutateAsync;
  const pendingLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUserId = useMemo(() => getUserIdFromToken(token), [token]);
  const myTodoActual = useSelectedTodoActualSeconds();

  useOfficialLoungePresenceSubscription({
    enabled: entered,
  });

  const { data: lounge, isLoading: loungeLoading } = useOfficialLoungeSummary({
    enabled: entered,
    refetchInterval: entered ? LOUNGE_SUMMARY_REFETCH_MS : false,
  });

  const { isRunning, forceStopTimer } = useTimer();
  const [openInviteModal, setOpenInviteModal] = useState(false);
  const [openTimerEndModal, setOpenTimerEndModal] = useState(false);
  const [openReview, setOpenReview] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const isExitingRef = useRef(false);

  useEffect(() => {
    if (enteredFromHome) {
      setEntered(true);
    }
  }, [enteredFromHome]);

  const attemptEnter = useCallback(async () => {
    if (isEnteringRef.current || hasLeftRef.current) return;
    isEnteringRef.current = true;
    try {
      const next = await enterMutation.mutateAsync();
      hasEnteredRef.current = true;
      setEntered(true);
      queryClient.setQueryData(loungeKeys.summary(), next);
      queryClient.invalidateQueries({ queryKey: groupKeys.my() });
      if (!enteredFromHome) {
        router.replace("/lounge?entered=1");
      }
    } catch (error) {
      const err = error as Error & { status?: number };
      const errorMessage = err.message ?? "";
      const lowerMessage = errorMessage.toLowerCase();
      const isFull =
        err.status === 409 ||
        err.status === 423 ||
        err.status === 429 ||
        errorMessage.includes("열기로 가득") ||
        errorMessage.includes("정원") ||
        errorMessage.includes("인원이 가득") ||
        errorMessage.includes("접속할 수 없") ||
        lowerMessage.includes("full") ||
        lowerMessage.includes("capacity") ||
        lowerMessage.includes("max member");

      if (isFull) {
        hasEnteredRef.current = false;
        setEntered(false);
        setBlockedOpen(true);
        return;
      }

      console.error("공식 라운지 입실 실패:", error);
      router.replace("/");
    } finally {
      isEnteringRef.current = false;
    }
  }, [enterMutation, queryClient, router, enteredFromHome]);

  useEffect(() => {
    if (!entered) {
      void attemptEnter();
      return;
    }

    if (lounge && !lounge.hasEntered) {
      void attemptEnter();
      return;
    }

    if (lounge?.hasEntered) {
      hasEnteredRef.current = true;
    }
  }, [attemptEnter, entered, lounge]);

  // 탭 닫기(pagehide)나 헤더 링크 등으로 페이지를 벗어날 때(언마운트)도 퇴실 처리
  useEffect(() => {
    const leaveIfNeeded = () => {
      if (!hasEnteredRef.current) return;
      hasEnteredRef.current = false;
      void leaveRef
        .current()
        .catch((error) => console.error("공식 라운지 퇴실 실패:", error));
    };

    // StrictMode(개발 모드)의 즉시 재마운트에서는 퇴실하지 않도록 언마운트 퇴실을 한 틱 미룸
    if (pendingLeaveTimerRef.current) {
      clearTimeout(pendingLeaveTimerRef.current);
      pendingLeaveTimerRef.current = null;
    }

    window.addEventListener("pagehide", leaveIfNeeded);
    return () => {
      window.removeEventListener("pagehide", leaveIfNeeded);
      pendingLeaveTimerRef.current = setTimeout(leaveIfNeeded, 0);
    };
  }, []);

  const npcMembers: LoungeNpcMember[] = useMemo(
    () => lounge?.npcMembers ?? [],
    [lounge?.npcMembers],
  );

  // NPC는 실제 멤버와 구분 없이 입장 순서대로 섞어서 노출 (본인은 항상 맨 앞)
  const displayedEntries = useMemo<LoungeEntry[]>(() => {
    const entries: LoungeEntry[] = [
      ...(lounge?.members ?? []).map((member) => ({
        kind: "member" as const,
        member,
      })),
      ...npcMembers.map((npc) => ({ kind: "npc" as const, npc })),
    ];
    const enteredTime = (entry: LoungeEntry) => {
      const value =
        entry.kind === "member" ? entry.member.enteredAt : entry.npc.enteredAt;
      const time = value ? new Date(value).getTime() : NaN;
      return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
    };
    const isMe = (entry: LoungeEntry) =>
      entry.kind === "member" && entry.member.userId === currentUserId;
    return entries.sort((a, b) => {
      if (isMe(a)) return -1;
      if (isMe(b)) return 1;
      return enteredTime(a) - enteredTime(b);
    });
  }, [currentUserId, lounge?.members, npcMembers]);

  // NPC 응원은 서버에 보내지 않고 화면에서만 반영
  const [npcCheerCounts, setNpcCheerCounts] = useState<Record<string, number>>(
    {},
  );
  const npcIds = useMemo(
    () => new Set(npcMembers.map((npc) => npc.npcId)),
    [npcMembers],
  );

  const participatingMemberCount = useMemo(() => {
    const isParticipating = (m: Pick<HomeGroupMember, "participationStatus">) =>
      m.participationStatus !== "NOT_PARTICIPATING";
    return (
      (lounge?.members ?? []).filter(isParticipating).length +
      npcMembers.filter(isParticipating).length
    );
  }, [lounge?.members, npcMembers]);

  const memberListTotal = (lounge?.members?.length ?? 0) + npcMembers.length;
  const mateCount = lounge?.maxMemberCount ?? memberListTotal;
  const { data: randomQuote, isPending: quoteLoading } = useRandomQuote(entered);
  const quoteContent =
    randomQuote?.content?.trim() || lounge?.todayQuote?.content?.trim() || "";
  const hasQuote = Boolean(quoteContent);
  const focusEnabled = lounge?.myFocusCheckEnabled ?? false;

  const handleCheer = async (targetUserId: string) => {
    if (npcIds.has(targetUserId)) {
      setNpcCheerCounts((prev) => ({
        ...prev,
        [targetUserId]: (prev[targetUserId] ?? 0) + 1,
      }));
      return;
    }
    sendGAEvent("event", "lounge_cheer_click");
    try {
      await cheerMutation.mutateAsync(targetUserId);
    } catch (error) {
      console.error("공식 라운지 응원 실패:", error);
    }
  };

  const handleFinalExit = useCallback(async () => {
    if (isExitingRef.current) return;
    isExitingRef.current = true;
    setIsExiting(true);
    // entered를 false로 바꾸면 입실 effect가 다시 돌아 재입실되므로 상태는 유지하고 플래그로 막음
    hasLeftRef.current = true;
    try {
      await leaveMutation.mutateAsync();
      hasEnteredRef.current = false;
      router.push("/");
    } catch (error) {
      hasLeftRef.current = false;
      console.error("공식 라운지 퇴실 실패:", error);
    } finally {
      isExitingRef.current = false;
      setIsExiting(false);
    }
  }, [leaveMutation, router]);

  const handleBlockedClose = () => {
    setBlockedOpen(false);
    router.replace("/");
  };

  const handleFocusToggle = async (nextEnabled: boolean) => {
    try {
      await focusMutation.mutateAsync(nextEnabled);
    } catch (error) {
      console.error("집중 체크 설정 변경 실패:", error);
    }
  };

  const loungeTitle = lounge?.groupName ?? "공식 라운지";
  const showMemberSkeleton = loungeLoading || !lounge;

  return (
    <main className="w-full h-full max-w-[1440px] mx-auto flex flex-col gap-1 overflow-x-hidden pt-5">
      <div className="flex gap-1 px-6 mb-2">
        <p className="text-heading4-20SB">{loungeTitle}</p>
      </div>

      <div className="w-full h-full flex gap-5">
        <div className="self-stretch shrink-0">
          <PreviewMain state={true} groupId={lounge?.groupId ?? ""} />
        </div>

        <div className="flex flex-col items-center w-full gap-5 min-w-0 flex-1">
          <div className="flex gap-5 w-full">
            <div className="flex flex-3 min-w-0 flex-col gap-3 bg-white px-8 py-5 rounded-2xl">
              <h3 className="text-heading4-20SB text-black">오늘의 한마디</h3>
              <div className="flex h-[108px] flex-1 flex-col justify-center rounded-2xl border border-gray-200 bg-gray-100 px-10 py-8 text-gray-700 overflow-y-auto">
                {hasQuote ? (
                  <div className="text-center">
                    <p className="text-body1-16R leading-7">{quoteContent}</p>
                  </div>
                ) : (
                  <p className="text-center text-body1-16R leading-7 text-gray-500">
                    {quoteLoading
                      ? "명언을 불러오는 중이에요."
                      : "오늘의 한마디가 아직 없어요."}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-3 min-w-0 flex-col gap-3 bg-white px-8 py-5 rounded-2xl">
              <h3 className="text-heading4-20SB text-black">라운지 현황</h3>
              <div className="flex h-[108px] flex-1 flex-col items-center justify-center rounded-2xl border border-gray-200 bg-gray-100 px-6 py-6 text-gray-700">
                <p className="text-heading2-28SB text-center">
                  {participatingMemberCount}/{mateCount}명 🔥
                </p>
                <p className="mt-2 text-body1-16R text-center text-gray-600">
                  함께 몰입 중입니다
                </p>
              </div>
            </div>

            <div className="flex flex-2 min-w-0 flex-col gap-3 bg-white px-8 py-5 rounded-2xl">
              <h3 className="text-heading4-20SB text-black text-center">
                집중 체크 알림
              </h3>
              <div className="flex flex-col gap-4 mt-3">
                  <p className="text-heading2-28SB text-black text-center">
                    매 시 정각
                  </p>
                <div className="flex w-full justify-center">
                  <ToggleButton
                    checked={focusEnabled}
                    onChange={(e) => void handleFocusToggle(e.target.checked)}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="w-full bg-white rounded-2xl px-8 pt-8 pb-6 h-[590px] flex flex-col flex-1">
            <div className="flex justify-between mb-2">
              <p className="text-heading4-20R text-gray-600 mb-3">
                <b className="text-black">그룹원</b> {participatingMemberCount}/
                {memberListTotal}
              </p>
              <SidebarButton
                className="px-7 py-2 cursor-pointer"
                onClick={() => setOpenInviteModal(true)}
              >
                <Icon Svg={Add} size={24} className="text-gray-800" />
                그룹원 추가하기
              </SidebarButton>
            </div>
            <div className="flex flex-col items-center justify-center w-full flex-1 min-h-0">
              {showMemberSkeleton ? (
                <div className="w-full flex-1 overflow-y-auto">
                  <div className="grid grid-cols-4 gap-x-5 gap-y-3">
                    {Array.from({ length: 8 }).map((_, index) => (
                      <GroupFriendField
                        key={`skeleton-${index}`}
                        status="end"
                        level={1}
                        isLoading={true}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="w-full flex-1 overflow-y-auto">
                  <div className="grid grid-cols-4 gap-x-5 gap-y-3">
                    {displayedEntries.map((entry) => {
                      if (entry.kind === "npc") {
                        const { npc } = entry;
                        return (
                          <GroupFriendField
                            key={`npc-${npc.npcId}`}
                            status={toDisplayStatus(npc)}
                            friendName={npc.nickname}
                            level={npc.level}
                            isPublic={true}
                            isMate={false}
                            task={npc.todoTitle ?? undefined}
                            profileUrl={npc.profileUrl ?? undefined}
                            isCurrentUser={false}
                            isHost={false}
                            cheerCount={npcCheerCounts[npc.npcId] ?? 0}
                            userId={npc.npcId}
                            groupId={lounge?.groupId}
                            onCheerClick={handleCheer}
                            showCheerAction={true}
                          />
                        );
                      }
                      const { member } = entry;
                      const isCurrentUser = member.userId === currentUserId;
                      const todoActual = member.todo?.actualTimeInSeconds;
                      const activeTime = isCurrentUser && myTodoActual.hasTodo
                        ? myTodoActual.actualSeconds
                        : todoActual !== null && todoActual !== undefined
                          ? todoActual
                          : undefined;

                      return (
                      <GroupFriendField
                        key={member.userId}
                        status={toDisplayStatus(member)}
                        friendName={member.nickname}
                        level={member.level}
                        isPublic={true}
                        isMate={member.isMate ?? false}
                        activeTime={activeTime}
                        todoId={
                          isCurrentUser && myTodoActual.hasTodo
                            ? myTodoActual.todoId
                            : member.todo?.id
                        }
                        disableLiveTick={isCurrentUser && myTodoActual.hasTodo}
                        task={
                          isCurrentUser && myTodoActual.hasTodo
                            ? myTodoActual.taskTitle
                            : member.todo?.title ?? member.todoTitle ?? undefined
                        }
                        lastActiveAt={member.lastActiveAt ?? undefined}
                        profileUrl={member.profileUrl}
                        isCurrentUser={isCurrentUser}
                        isHost={false}
                        cheerCount={member.cheerCount ?? 0}
                        userId={member.userId}
                        groupId={lounge?.groupId}
                        onCheerClick={handleCheer}
                        showCheerAction={true}
                      />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex mt-4">
              <Button
                onClick={() => {
                  if (isRunning) {
                    setOpenTimerEndModal(true);
                  } else {
                    setOpenReview(true);
                  }
                }}
                leftIconSrc="/Icons/timerOut.svg"
                size="custom"
                className="text-body1-16SB h-11 px-5 text-base rounded-2xl ml-auto"
              >
                몰입 종료 후 나가기
              </Button>
            </div>
          </div>
        </div>
      </div>

      {openTimerEndModal && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
          onClick={() => setOpenTimerEndModal(false)}
        >
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <TimerEndModal
              onClose={() => setOpenTimerEndModal(false)}
              onConfirm={async () => {
                if (isRunning) {
                  try {
                    await forceStopTimer();
                  } catch (error) {
                    console.error("개인 타이머 강제 종료 실패:", error);
                  }
                }
                setOpenTimerEndModal(false);
                setOpenReview(true);
              }}
            />
          </div>
        </div>
      )}

      {entered && !isExiting && lounge?.groupId && (
        <GroupChat
          key={lounge.groupId}
          groupId={lounge.groupId}
          groupName={loungeTitle}
          groupImageUrl={lounge.imageUrl}
          focusingCount={participatingMemberCount}
        />
      )}
      {openReview && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
          onClick={() => setOpenReview(false)}
        >
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <ReviewPopup
              groupName={loungeTitle}
              sessionId=""
              onClose={() => setOpenReview(false)}
              onExitGroup={() => void handleFinalExit()}
              isExiting={isExiting}
            />
          </div>
        </div>
      )}

      {openInviteModal && lounge?.groupId && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
          onClick={() => setOpenInviteModal(false)}
        >
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <InviteModal
              groupId={lounge.groupId}
              onClose={() => setOpenInviteModal(false)}
            />
          </div>
        </div>
      )}

      <AlertModal
        isOpen={blockedOpen}
        onClose={handleBlockedClose}
        type="officialLoungeFull"
      />
    </main>
  );
}
