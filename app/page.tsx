import HomePageView from "@/components/HomePage";
import type { Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

interface HomePageProps {
  searchParams: Promise<{
    testError?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;

  // Cho phep test `app/error.tsx` bang query param trong moi truong dev.
  if (process.env.NODE_ENV === "development" && params.testError === "route") {
    throw new Error("Dev route error test");
  }

  return <HomePageView />;
}
