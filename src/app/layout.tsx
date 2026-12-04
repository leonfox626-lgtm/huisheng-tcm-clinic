import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import "./globals.css";

const notoSansTC = Noto_Sans_TC({
  variable: "--font-noto-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoSerifTC = Noto_Serif_TC({
  variable: "--font-noto-serif",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#244538",
};

export const metadata: Metadata = {
  title: "惠生中醫診所｜新竹市北區・林胡弘醫師・余佳學醫師返台門診資訊",
  description:
    "惠生中醫診所官方網站。查詢林胡弘醫師與余佳學醫師最新返台看診檔期、早午晚診時刻、現場與預約掛號規則、即時休診公告與新竹市北區交通停車資訊。",
  applicationName: "惠生中醫",
  appleWebApp: {
    capable: true,
    title: "惠生中醫",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/icon-192.png"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${notoSansTC.variable} ${notoSerifTC.variable} scroll-smooth antialiased`}
    >
      <body className="min-h-screen bg-[#FAF7F2] text-[#1F2723] font-sans selection:bg-[#244538]/15 selection:text-[#244538]">
        {children}
      </body>
    </html>
  );
}
