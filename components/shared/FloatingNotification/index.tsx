"use client";

import { RefractiveGlass } from "@/components/ui/refractive-glass";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Portal } from "radix-ui";
import { useEffect, useState, type ReactNode } from "react";

interface FloatingNotificationProps {
  content: ReactNode;
  placement?: "top" | "bottom";
  duration?: number;
  closeIcon?: boolean;
}

export function FloatingNotification({
  content,
  placement = "top",
  duration = 5000,
  closeIcon = false,
}: FloatingNotificationProps) {
  const t = useTranslations("common");
  const reducedMotion = useReducedMotion();
  const [dismissed, setDismissed] = useState(false);
  const hasContent = content != null && typeof content !== "boolean";
  const offset = reducedMotion ? 0 : placement === "top" ? "calc(-100% - 2rem)" : "calc(100% + 2rem)";

  useEffect(() => {
    if (!hasContent) {
      setDismissed(false);
      return;
    }

    // Giữ thông báo đang chờ cho tới khi nơi gọi truyền kết quả hoặc xóa nội dung.
    if (dismissed || duration <= 0) return;
    const timer = window.setTimeout(() => setDismissed(true), duration);
    return () => window.clearTimeout(timer);
  }, [dismissed, duration, hasContent]);

  return (
    <Portal.Root role="status" aria-atomic="true">
      <AnimatePresence>
        {hasContent && !dismissed && (
          <RefractiveGlass>
            <motion.div
              className="floatingNotification"
              data-placement={placement}
              initial={reducedMotion ? false : { y: offset, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: offset, opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.3 }}
            >
              <div className="floatingNotification-content">{content}</div>
              {closeIcon && (
                <button
                  type="button"
                  className="floatingNotification-close"
                  aria-label={t("close")}
                  onClick={() => setDismissed(true)}
                >
                  <X aria-hidden="true" size={16} />
                </button>
              )}
            </motion.div>
          </RefractiveGlass>
        )}
      </AnimatePresence>
    </Portal.Root>
  );
}
