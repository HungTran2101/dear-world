export type IpLimitSource = "website" | "cms";

export type IpLimitReason = "login" | "register" | "accountCreation" | "cmsIp" | "cmsUsername";

export interface CmsIpLimitRecord {
  id: string;
  ip: string | null;
  reasons: IpLimitReason[];
  usernames: string[];
  blockedUntil: string;
  expiresAt: string;
  createdAt: string;
  createdAtExact: boolean;
}
