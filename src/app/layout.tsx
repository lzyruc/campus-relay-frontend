import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegistration } from "@/components/PwaInstallPrompt";

/**
 * 字体已本地化（public/fonts/），不再使用 next/font/google。
 *
 * 原因：next/font 在构建时需要访问 fonts.googleapis.com，
 * 国内网络下会失败，导致拿到项目的同学无法构建。
 * 三套字体（Noto Sans SC / Noto Serif SC / IBM Plex Mono）
 * 的 @font-face 已由 scripts/extract-fonts.js 生成到 public/fonts/fonts.css。
 */

export const metadata: Metadata = {
  applicationName: "校园接力",
  title: "校园接力 Campus Relay — 人大中关村校区物品代领平台",
  description:
    "A little help, one campus away. 中国人民大学中关村校区与通州校区校园物品代领、校园帮办平台：发布委托、接单互助、累计接单报酬与信誉评价。",
  keywords: ["校园接力", "Campus Relay", "人大", "中关村校区", "通州校区", "物品代领", "校园帮办"],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/pwa-apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "校园接力",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#f0eee6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className="font-noto-sans-sc font-noto-serif-sc font-ibm-plex-mono">
      <body>
        <PwaRegistration />
        {children}
      </body>
    </html>
  );
}
