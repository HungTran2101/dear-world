"use client";

import { useSystemStore } from "@/store/systemStore";
import { useSubmissionMapStore } from "@/store/useSubmissionMapStore";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { usePinStore } from "@/store/usePinStore";
import { useTranslations } from "next-intl";
import { ClientSidebarContent } from "@/components/ClientSidebarContent";
import { RefractiveGlass } from "../ui/refractive-glass";

const panelVariants = {
  closed: { clipPath: "circle(0% at calc(100% - 20px) calc(100% - 20px))" },
  open: { clipPath: "circle(150% at calc(100% - 20px) calc(100% - 20px))" },
};

const SubmissionSidebar = () => {
  const authText = useTranslations("clientAuth");
  const hasPlacedPinRef = useRef(false);
  const mapReady = useSystemStore((state) => state.mapReady);
  const sidebarOpen = useSystemStore((state) => state.sidebarOpen);
  const setSidebarOpen = useSystemStore((state) => state.setSidebarOpen);
  const isToggleAnimatingRef = useRef(false);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [revealed, setRevealed] = useState(false);
  const [path, setPath] = useState<string>();
  const panelOpen = mapReady && sidebarOpen;
  const panelReady = panelOpen && revealed;

  useEffect(
    () =>
      usePinStore.subscribe((state) => {
        if (!state.isPlaced || useSubmissionMapStore.getState().isSubmitting) return;
        const firstPlacement = !hasPlacedPinRef.current;
        hasPlacedPinRef.current = true;
        if (!useSystemStore.getState().sidebarOpen) {
          if (firstPlacement) setSidebarOpen(true);
          return;
        }
        const panel = panelRef.current;
        if (!panel || panel.inert || !window.matchMedia("(pointer: fine)").matches) return;
        const input = descriptionRef.current ?? panel.querySelector<HTMLInputElement>("#client-email");
        input?.focus({ preventScroll: true });
      }),
    [setSidebarOpen],
  );

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    // Khung giữ nguyên kích thước khi đóng để đường đi của nút không đổi giữa hiệu ứng.
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const margin = parseFloat(getComputedStyle(frame).top);
      const openInset = 30;
      const widthInsideMargin = width - margin;
      const endX = widthInsideMargin - margin - openInset;
      const endY = height / 2 - openInset;
      setPath(`path('M 20 0 C ${widthInsideMargin / 2.5} -300 ${widthInsideMargin - 25} ${(height + 2 * margin) / 4} ${endX} ${endY}')`);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const buttonAnim = sidebarOpen
    ? { rotate: 85, offsetDistance: "100%" }
    : { rotate: 67, offsetDistance: "0%" };

  const handleSidebarToggle = () => {
    if (isToggleAnimatingRef.current) return;

    isToggleAnimatingRef.current = true;
    setSidebarOpen(!sidebarOpen);
  };

  useEffect(() => {
    if (!panelReady || useSubmissionMapStore.getState().isSubmitting) return;

    // Chờ panel mở hết và để người dùng cảm ứng tự bật bàn phím bằng cách chạm ô nhập.
    if (window.matchMedia("(pointer: fine)").matches) {
      panelRef.current?.querySelector<HTMLInputElement>("#client-email")?.focus({ preventScroll: true });
    }
  }, [panelReady]);

  return (
    <div ref={frameRef} className="sidebar-frame">
      <aside className="sidebar" style={{ visibility: mapReady ? undefined : "hidden" }}>
        <RefractiveGlass
          blur={3}
          bezelWidth={50}
        >
          <motion.div
            ref={panelRef}
            id="submission-sidebar-content"
            className="sidebar-content"
            data-revealed={panelReady}
            inert={!panelReady}
            initial="closed"
            animate={panelOpen ? "open" : "closed"}
            variants={panelVariants}
            transition={{
              duration: 0.6,
              delay: panelOpen ? 0.7 : 0,
            }}
            onAnimationStart={(phase) => {
              if (phase === "closed") setRevealed(false);
            }}
            onAnimationComplete={(phase) => {
              if (phase === "open") setRevealed(true);
            }}
          >
            <div className="sidebar-scroll">
              <ClientSidebarContent inputRef={descriptionRef} panelReady={panelReady} />
            </div>
          </motion.div>
        </RefractiveGlass>

        <motion.button
          id="submission-sidebar-toggle"
          type="button"
          aria-expanded={sidebarOpen}
          aria-controls="submission-sidebar-content"
          aria-label={authText(sidebarOpen ? "closeSidebar" : "openSidebar")}
          className="sidebar-button"
          onClick={handleSidebarToggle}
          animate={buttonAnim}
          transition={{
            duration: 0.7,
            delay: sidebarOpen ? 0 : 0.5,
            ease: sidebarOpen ? [0.1, 0.27, 1, -0.14] : [0.14, 0.95, 1, 0.84],
          }}
          style={{ offsetPath: path }}
          onAnimationComplete={() => {
            isToggleAnimatingRef.current = false;
          }}
        >
          <RefractiveGlass
            bezelWidth={20}
            glassThickness={50}
            style={{ "--glass-color": "118, 95, 248" } as CSSProperties}
          >
            <motion.div
              className="sidebar-button-glass"
              animate={{ scale: sidebarOpen ? 0.8 : 1 }}
              transition={{ delay: sidebarOpen ? 0.7 : 0.4 }}
            />
          </RefractiveGlass>

          <ChevronRight
            className="icon"
            color="var(--color-sidebar-icon)"
            style={{ transition: "stroke 1.5s ease" }}
          />
        </motion.button>
      </aside>
    </div>
  );
};

export default SubmissionSidebar;
