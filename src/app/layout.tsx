import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Barlow, Barlow_Condensed, Big_Shoulders, DM_Mono } from "next/font/google";
import "./globals.css";

const display = Big_Shoulders({ variable: "--d", weight: "variable", axes: ["opsz"], subsets: ["latin"] });
const condensed = Barlow_Condensed({ variable: "--c", weight: ["600", "700"], subsets: ["latin"] });
const mono = DM_Mono({ variable: "--m", weight: ["400", "500"], subsets: ["latin"] });
const barlow = Barlow({ weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000",
  ),
  title: "Football Soul",
  description: "Find your football soul",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${condensed.variable} ${mono.variable}`}>
      <body className={barlow.className}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
