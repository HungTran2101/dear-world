"use client";

import { useTranslations } from "next-intl";
import { Header } from "@/components/shared/Header";
import { LoadingDots } from "@/components/shared/LoadingDots";

export function CmsRouteLoading() {
  const t = useTranslations();
  const label = t("common.loading");
  return (
    <Header
      title={label}
      actions={<span role="status" aria-label={label}><LoadingDots /></span>}
    />
  );
}
