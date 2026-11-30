"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWebSocket } from "@/app/_hooks/_websocket/useWebSocket";
import { loungeKeys } from "@/app/api/lounge/keys";
import { groupKeys } from "@/app/api/groups/keys";
import type { HomeGroupMember, LoungeNpcMember, MyGroup } from "@/app/_types/groups";
import { normalizeNpcMembers } from "@/app/api/lounge/api";

export type OfficialLoungePresenceUpdateMessage = {
  loungeId: string;
  eventType: "ENTER" | "LEAVE" | "DISCONNECT" | string;
  changedUserId: string;
  currentMemberCount: number;
  maxMemberCount: number;
  members: HomeGroupMember[];
  npcMembers?: LoungeNpcMember[] | null;
  displayMemberCount?: number | null;
};

/** presence 메시지에 NPC 정보가 없으면 기존 값을 유지 */
const pickNpcFields = (message: OfficialLoungePresenceUpdateMessage) => ({
  ...(message.npcMembers != null && {
    npcMembers: normalizeNpcMembers(message.npcMembers),
  }),
  ...(message.displayMemberCount != null && {
    displayMemberCount: message.displayMemberCount,
  }),
});

type UseOfficialLoungePresenceSubscriptionOptions = {
  enabled?: boolean;
  onUpdate?: (message: OfficialLoungePresenceUpdateMessage) => void;
};

export function useOfficialLoungePresenceSubscription({
  enabled = true,
  onUpdate,
}: UseOfficialLoungePresenceSubscriptionOptions = {}) {
  const queryClient = useQueryClient();

  const handleMessage = useCallback((message: OfficialLoungePresenceUpdateMessage) => {
    onUpdate?.(message);

    queryClient.setQueryData<MyGroup | undefined>(loungeKeys.summary(), (prev) => {
      if (!prev || !prev.isOfficialLounge || prev.groupId !== message.loungeId) {
        return prev;
      }

      return {
        ...prev,
        currentMemberCount: message.currentMemberCount,
        maxMemberCount: message.maxMemberCount,
        members: message.members,
        ...pickNpcFields(message),
      };
    });

    // 실제 사용자 입·퇴장에 따라 NPC 구성이 바뀌므로 최신 NPC 목록을 다시 받아옴
    if (message.npcMembers == null) {
      void queryClient.invalidateQueries({ queryKey: loungeKeys.summary() });
    }

    queryClient.setQueryData<MyGroup[] | undefined>(groupKeys.my(), (prev) => {
      if (!prev) return prev;

      return prev.map((group) => {
        if (!group.isOfficialLounge || group.groupId !== message.loungeId) {
          return group;
        }

        return {
          ...group,
          currentMemberCount: message.currentMemberCount,
          maxMemberCount: message.maxMemberCount,
          members: message.members,
          ...pickNpcFields(message),
        };
      });
    });
  }, [onUpdate, queryClient]);

  return useWebSocket<OfficialLoungePresenceUpdateMessage>({
    enabled,
    destination: "/topic/lounge/presence",
    onMessage: handleMessage,
    waitForLoad: true,
  });
}
