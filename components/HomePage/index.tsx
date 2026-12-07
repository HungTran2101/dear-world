"use client";

import Toolbar from "@/components/Toolbar";
import SubmissionSidebar from "@/components/SubmissionSidebar";
import Title from "@/components/Title";
import QueryProvider from "@/components/shared/QueryProvider";
import { ClientSession } from "@/components/ClientSession";
import dynamic from "next/dynamic";
import { useEffect } from "react";

// Dynamically import MapView to avoid SSR issues with MapLibre
const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
});
export default function HomePageView() {
  useEffect(() => {
    if (!window.matchMedia("(any-pointer: coarse)").matches) return;

    // Safari có thể bỏ qua giới hạn viewport khi người dùng chụm hai ngón để zoom trang.
    const preventPageZoom = (event: Event) => event.preventDefault();
    document.addEventListener("gesturestart", preventPageZoom, { passive: false });
    document.addEventListener("gesturechange", preventPageZoom, { passive: false });

    return () => {
      document.removeEventListener("gesturestart", preventPageZoom);
      document.removeEventListener("gesturechange", preventPageZoom);
    };
  }, []);

  return (
    <QueryProvider>
      <ClientSession>
        <main className="main">
          <Title />
          <Toolbar />
          {/* Submission sidebar */}
          <SubmissionSidebar />
          {/* Map — fills the viewport */}
          <div className="mapArea">
            <MapView />
          </div>
        </main>
      </ClientSession>
    </QueryProvider>
  );
}
