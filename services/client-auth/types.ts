import type { CLIENT_STATUSES } from "@/app/api/client/constant";

export type ClientStatus = (typeof CLIENT_STATUSES)[number];
export type SubmissionAvailability = "ready" | "cooldown" | "daily-limit";
export type ClientVerificationEmailError =
  | "emailFailed"
  | "emailQuotaExceeded"
  | "emailDomainInvalid"
  | "emailDnsTemporary";
export interface ClientIdentity {
  id: string;
  email: string;
  status: ClientStatus;
  suspendedUntil: string | null;
  verificationDeadline: string;
  resendAvailableAt: string | null;
  canResend: boolean;
  availability: SubmissionAvailability;
  availableAt: string | null;
}
export interface ClientSessionResponse {
  user: ClientIdentity | null;
}
export interface ClientVerificationResponse {
  status: "success" | "invalid";
}
export interface ClientVerificationResendResponse {
  ok: true;
  resendAvailableAt: string;
}
export interface ClientRegistrationResponse extends ClientSessionResponse {
  emailError: boolean;
  emailErrorCode?: ClientVerificationEmailError;
}
export interface ClientCredentials {
  email: string;
  password: string;
  captchaToken: string;
  locale?: "en" | "vi";
}
