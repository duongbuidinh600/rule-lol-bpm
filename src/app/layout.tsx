import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Be_Vietnam_Pro } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

const heading = Barlow_Condensed({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  variable: "--font-heading",
});
const body = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: {
    default: "BPM LoL · Bảng xếp hạng",
    template: "%s · BPM LoL",
  },
  description: "Bảng xếp hạng và lịch sử các trận custom của nhóm BPM LoL.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.png", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0e17",
  colorScheme: "dark",
  // Lets the bottom navigation reach under the home indicator.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`dark ${heading.variable} ${body.variable}`}>
      <body className="min-h-screen font-sans text-esports-text antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
