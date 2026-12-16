import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import FacebookPixel from "@/components/FacebookPixel";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["500", "700", "800", "900"],
  variable: "--font-cairo",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#222355",
};

const SITE_URL = "https://afairdz.vercel.app";
const SITE_TITLE = "طقم ساعة رجالية فاخرة + خاتم وبراسلي مجاناً — 1600 دج | Affaire DZ";
const SITE_DESCRIPTION =
  "عرض حصري من Affaire DZ: طقم ساعة رجالية فاخرة + خاتم ستانلس + براسلي أنيق داخل علبة إهداء بـ 1600 دج فقط. توصيل لـ 58 ولاية والدفع بعد المعاينة عند الاستلام.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: "Affaire DZ",
  keywords: "Affaire DZ, ساعات رجالية الجزائر, طقم ساعة وخاتم وبراسلي, ساعة 1600 دج, توصيل 58 ولاية, الدفع عند الاستلام",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    url: `${SITE_URL}/`,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: "Affaire DZ",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "طقم ساعة رجالية فاخرة مع خاتم وبراسلي في علبة إهداء — Affaire DZ",
      },
    ],
    locale: "ar_DZ",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable}>
      <head>
        <link rel="icon" href="/logo.png" />
        <link rel="preconnect" href="https://i.imgur.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://i.imgur.com" />
        <link rel="dns-prefetch" href="https://connect.facebook.net" />
      </head>
      <body className="font-sans bg-slate-50 text-slate-900 antialiased selection:bg-[#222355] selection:text-white">
        <FacebookPixel />
        {children}
      </body>
    </html>
  );
}
