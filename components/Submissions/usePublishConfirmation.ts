"use client";

import { useTranslations } from "next-intl";
import type {
  SubmissionCreateValues,
  SubmissionModerationValues,
} from "@/services/schemas";
import type { ModalApi } from "@/components/ui/modal";

export function usePublishConfirmation(modal: Pick<ModalApi, "confirm">) {
  const t = useTranslations();
  const confirm = (count: number) =>
    modal.confirm({
      title: t("submission.actions.published"),
      content: t("submission.confirmPublish", { count }),
      okText: t("submission.actions.published"),
      cancelText: t("common.cancel"),
    });
  return async (
    submit: () => Promise<unknown>,
    rows: Pick<SubmissionCreateValues, "status" | "validity">[],
    change: SubmissionModerationValues = {},
  ): Promise<boolean> => {
    // Xét trạng thái sau thay đổi để xác nhận trước khi gửi, kể cả thao tác hàng loạt.
    const nonValidCount = rows.filter(
      (row) =>
        (change.status ?? row.status) === "published" &&
        (change.validity ?? row.validity) !== "valid",
    ).length;
    if (nonValidCount > 0 && !(await confirm(nonValidCount))) return false;
    await submit();
    return true;
  };
}
