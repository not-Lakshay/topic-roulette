import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Jacquard_24, Texturina } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "./shell";
import "./spun.css";

// Texturina comes from textura, the script named after woven cloth. "Text" and "textile" are the same word.
const display = Texturina({ subsets: ["latin"], axes: ["opsz"], variable: "--display" });
const text = Hanken_Grotesk({ subsets: ["latin"], variable: "--text" });
const stitch = Jacquard_24({ subsets: ["latin"], weight: "400", variable: "--stitch" });

export const metadata: Metadata = { title: { default: "Spun", template: "%s · Spun" }, description: "One spin picks today's topic. Practising it weaves a row that stays." };
export const viewport: Viewport = { themeColor: "#1f0c22", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${stitch.variable}`}>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
