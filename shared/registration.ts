export type RegistrationMode = "waitlist" | "closed" | "open";

export type RegistrationPolicy = {
  mode: RegistrationMode;
  inviteHours: number;
  requireMessage: boolean;
  notifyAdmins: boolean;
  emailInvites: boolean;
};

export type RegistrationSettings = RegistrationPolicy & {
  revision: number;
  mail: boolean;
  hasRecipients: boolean;
};

export type Application = {
  id: string;
  name: string | null;
  email: string;
  message: string | null;
  status: string;
  note: string | null;
  time: string;
  updated: string;
  expires: string | null;
  sent: string | null;
};

export const registrationLabels = {
  waitlist: "等候名单",
  closed: "关闭注册",
  open: "开放注册",
} as const;

export const applicationLabels: Record<string, string> = {
  pending: "待审核",
  invited: "已邀请",
  approved: "已撤销",
  registered: "已注册",
  rejected: "已拒绝",
  expired: "已过期",
  cancelled: "已取消",
};
