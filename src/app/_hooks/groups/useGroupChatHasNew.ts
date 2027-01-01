"use client";

import { useQuery } from "@tanstack/react-query";
import { getGroupChatState } from "@/app/api/groups/api";
import { groupKeys } from "@/app/api/groups/keys";

/** 홈 그룹 목록용 새 메시지 여부. 조회에 실패하면 표시하지 않는다. */
export function useGroupChatHasNew(groupId: string) {
  const { data } = useQuery({
    queryKey: groupKeys.chatState(groupId),
    queryFn: () => getGroupChatState(groupId),
    refetchInterval: 30_000,
    staleTime: 0,
    gcTime: 0, // 그룹방에서 읽고 돌아왔을 때 이전 표시가 잠깐 남지 않게 한다.
    retry: false,
  });
  return data?.hasNew ?? false;
}
