import type { SubmissionModerateState, SubmissionStatus, SubmissionValidity } from "@/services/constant";

export interface CmsSubmissionRecord {
  id: string;
  description: string;
  lat: number;
  lng: number;
  weatherSummary: string | null;
  weatherCode: number | null;
  status: SubmissionStatus;
  validity: SubmissionValidity;
  moderateState: SubmissionModerateState;
  rejectReason: string | null;
  createdBy: string;
  createdFrom: "cms" | "client";
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
}
