import React from 'react';
import { render, screen } from '@testing-library/react';
import GroupRoomPage from '@/app/(pages)/group/_components/groupRoomPage';

const mockDetail = { data: undefined as unknown, isPending: true, error: null };
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('@/app/_hooks/groups/useGroupDetail', () => ({ useGroupDetail: () => mockDetail }));
jest.mock('@/app/_hooks/groups/useIsGroupHost', () => ({ useIsGroupHost: () => false }));
jest.mock('@/app/_hooks/_websocket/useWebSocket', () => ({ useWebSocket: () => ({ isConnected: false, connect: jest.fn(), disconnect: jest.fn() }) }));
jest.mock('@/app/api/groups/api', () => ({ getGroupHostAck: jest.fn().mockResolvedValue(null), putGroupHostAck: jest.fn() }));
jest.mock('@/app/_components/home/previewMain', () => ({ __esModule: true, default: () => null }));
jest.mock('@/app/(pages)/group/_components/groupPage', () => ({ __esModule: true, default: () => null }));
jest.mock('@/app/_components/group/chat/GroupChat', () => ({
  __esModule: true,
  default: ({ groupName, focusingCount }: { groupName: string; focusingCount: number }) => <p>{`${groupName} 채팅 ${focusingCount}명`}</p>,
}));

// useGroupMemberStatus는 그룹 정보가 없으면 memberStatuses를 반환하지 않으므로 실제 훅으로 확인한다.
test('the room renders while the group is loading and shows the chat once it has loaded', () => {
  const view = render(<GroupRoomPage groupid="group-1" />);
  expect(screen.queryByText(/채팅/)).not.toBeInTheDocument();
  Object.assign(mockDetail, {
    isPending: false,
    data: { groupId: 'group-1', name: '몰디브', imageUrl: null, participatingMemberCount: 2, members: [{ userId: 'u1', nickname: '나', level: 1 }] },
  });
  view.rerender(<GroupRoomPage groupid="group-1" />);
  expect(screen.getByText('몰디브 팀 채팅 2명')).toBeInTheDocument();
});
