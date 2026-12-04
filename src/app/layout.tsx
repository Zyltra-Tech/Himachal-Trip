import type { Metadata } from "next";
import "./globals.css";
import { AppProviders } from "@/components/providers/app-providers";
import { SnowfallCanvas } from "@/components/winter/snowfall-canvas";

export const metadata: Metadata = {
  title: "Welcome to Himachal Trip 🏔️ — Collaborative Packing & Trip Planner",
  description:
    "Plan and coordinate your winter expedition across Manali, Sissu, Jispa, Sethan, and Kasol with real-time individual member packing checklists.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans winter-mesh antialiased selection:bg-sky-300/40">
        <AppProviders>
          <SnowfallCanvas />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
