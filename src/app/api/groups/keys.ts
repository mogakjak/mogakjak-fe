import type { GetInviteMatesParams, GetMatesParams } from "./api";

export const groupKeys = {
  all: () => ["groups"] as const,
  my: () => [...groupKeys.all(), "my"] as const,
  mates: (params?: GetMatesParams) =>
    [...groupKeys.all(), "mates", params ?? {}] as const,
  inviteMates: (groupId: string, params?: GetInviteMatesParams) =>
    [...groupKeys.all(), "invite-mates", groupId, params ?? {}] as const,
  inviteMatesAll: (groupId: string) =>
    [...groupKeys.all(), "invite-mates", groupId] as const,
  detail: (groupId: string) => [...groupKeys.all(), "detail", groupId] as const,
  notifications: (groupId: string) =>
    [...groupKeys.all(), "notifications", groupId] as const,
  focusCheck: (groupId: string) =>
    [...groupKeys.all(), "focus-check", groupId] as const,
  goal: (groupId: string) => [...groupKeys.all(), "goal", groupId] as const,
  invitations: (groupId: string) =>
    [...groupKeys.all(), "invitations", groupId] as const,
  chatState: (groupId: string) =>
    [...groupKeys.all(), "chat-state", groupId] as const,
  hostAck: (groupId: string) =>
    [...groupKeys.all(), "host-ack", groupId] as const,
};
