import HomePageView from "@/components/HomePage";
import type { Metadata, ResolvingMetadata, Viewport } from "next";
import { getTranslations } from "next-intl/server";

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

export async function generateMetadata(
  _props: HomePageProps,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const [t, { openGraph }] = await Promise.all([getTranslations("meta"), parent]);
  const homeUrl = "https://dearworld.space/";

  return {
    title: t("homeTitle"),
    alternates: { canonical: homeUrl },
    openGraph: { ...openGraph, url: homeUrl },
  };
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;

  // Cho phep test `app/error.tsx` bang query param trong moi truong dev.
  if (process.env.NODE_ENV === "development" && params.testError === "route") {
    throw new Error("Dev route error test");
  }

  return <HomePageView />;
}
