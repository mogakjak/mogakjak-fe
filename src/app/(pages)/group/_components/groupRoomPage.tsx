"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PreviewMain from "@/app/_components/home/previewMain";
import GroupPage from "@/app/(pages)/group/_components/groupPage";
import Icon from "@/app/_components/common/Icons";
import Edit from "/Icons/edit.svg";
import { useGroupDetail } from "@/app/_hooks/groups/useGroupDetail";
import RoomModal from "@/app/_components/home/room/roomModal";
import { useGroupMemberStatus } from "@/app/_hooks/_websocket/status/useGroupMemberStatus";
import { useIsGroupHost } from "@/app/_hooks/groups/useIsGroupHost";
import { getGroupHostAck, putGroupHostAck } from "@/app/api/groups/api";
import GroupChat from "@/app/_components/group/chat/GroupChat";
import AlertModal from "@/app/_components/common/timer/alertModal";

type GroupRoomPageProps = {
  groupid: string;
};

export default function GroupRoomPage({ groupid }: GroupRoomPageProps) {
  const [groupEditOpen, setGroupEditOpen] = useState(false);
  const [hostAckModalOpen, setHostAckModalOpen] = useState(false);
  const router = useRouter();

  // 그룹 아이디 확인
  const validGroupId = groupid && groupid !== "undefined" ? groupid : "";
  const { data, isPending, error } = useGroupDetail(validGroupId, {
    enabled: !!validGroupId,
  });

  const { memberStatuses } = useGroupMemberStatus({
    groupId: validGroupId,
    groupData: data!,
    enabled: !!validGroupId && !!data,
  });
  const isHost = useIsGroupHost(memberStatuses);
  // 그룹 정보가 로딩되기 전에는 타입과 달리 memberStatuses가 없다.
  const focusingCount =
    Array.from(memberStatuses?.values() ?? []).filter(
      (status) => status.participationStatus !== "NOT_PARTICIPATING",
    ).length || data?.participatingMemberCount || 0;

  useEffect(() => {
    if (!validGroupId) return;

    const checkHostAck = async () => {
      try {
        const response = await getGroupHostAck(validGroupId);
        if (response?.needsAcknowledgment) {
          setHostAckModalOpen(true);
        }
      } catch (error) {
        console.error("새로운 방장 확인 API 호출 실패:", error);
      }
    };

    checkHostAck();
  }, [validGroupId]);

  const handleHostAckConfirm = async () => {
    try {
      if (validGroupId) {
        await putGroupHostAck(validGroupId);
      }
    } catch (error) {
      console.error("방장 확인 처리 실패:", error);
    } finally {
      setHostAckModalOpen(false);
    }
  };

  useEffect(() => {
    if (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const statusCode = (error as { status?: number; response?: { status?: number } })?.status || (error as { response?: { status?: number } })?.response?.status;

      if (
        statusCode === 404 ||
        errorMessage.includes("404") ||
        errorMessage.includes("그룹을 찾을 수 없습니다") ||
        errorMessage.includes("그룹을 찾을 수 없음") ||
        errorMessage.toLowerCase().includes("not found")
      ) {
        router.replace("/");
      }
    }
  }, [error, router]);

  const handleExitGroup = () => {
    router.push("/");
  };

  return (
    <main className="w-full h-full max-w-[1440px] mx-auto flex flex-col gap-1 overflow-x-hidden pt-5">
      <div className="flex gap-1 px-6 mb-2">
        {isPending ? (
          <div className="flex items-center gap-2">
            <div className="h-6 w-40 bg-gray-200 rounded-md animate-pulse" />
            <div className="h-5 w-5 bg-gray-200 rounded-md animate-pulse" />
          </div>
        ) : (
          <>
            <p className="text-heading4-20SB">{data?.name} 팀</p>
            {isHost && (
              <button onClick={() => setGroupEditOpen(true)} aria-label="그룹 편집">
                <Icon Svg={Edit} size={20} className="text-gray-600" />
              </button>
            )}
          </>
        )}
      </div>

      <div className="w-full h-full flex gap-5">
        <div className="self-stretch">
          <PreviewMain state={true} groupId={validGroupId} />
        </div>

        {isPending || !data ? (
          <div className="w-full h-full bg-white animate-pulse rounded-2xl" />
        ) : (
          <GroupPage
            onExitGroup={handleExitGroup}
            groupData={data}
            isLoading={isPending}
          />
        )}
      </div>

      {data && validGroupId && (
        <GroupChat
          key={validGroupId}
          groupId={validGroupId}
          groupName={`${data.name} 팀`}
          groupImageUrl={data.imageUrl}
          focusingCount={focusingCount}
        />
      )}
      {groupEditOpen && (
        <div className="z-50 fixed inset-0 bg-black/30 flex items-center justify-center">
          <RoomModal
            mode="edit"
            groupId={data?.groupId}
            initialName={data?.name}
            initialImageUrl={data?.imageUrl}
            onClose={() => setGroupEditOpen(false)}
          />
        </div>
      )}

      {hostAckModalOpen && (
        <AlertModal
          isOpen={hostAckModalOpen}
          onClose={handleHostAckConfirm}
          type="newHostAck"
        />
      )}
    </main>
  );
}
