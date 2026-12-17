import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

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
  themeColor: "#111317",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="min-h-screen bg-esports-bg font-sans text-esports-text antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
