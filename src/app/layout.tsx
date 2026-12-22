import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import FacebookPixel from "@/components/FacebookPixel";
import { SITE_CONFIG, formatDzd } from "@/lib/config";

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

const SITE_URL = SITE_CONFIG.siteUrl;
const SITE_TITLE = `${SITE_CONFIG.product.title} — ${formatDzd(SITE_CONFIG.product.priceDzd)} | ${SITE_CONFIG.brandName}`;
const SITE_DESCRIPTION = `عرض من ${SITE_CONFIG.brandName}: ${SITE_CONFIG.product.title} بـ ${formatDzd(SITE_CONFIG.product.priceDzd)} فقط. الدفع عند الاستلام بعد المعاينة، توصيل لجميع الولايات خلال 24–48 ساعة، وضمان التبديل.`;
const OG_IMAGE_ALT = `ساعة أنيقة مع خاتم وبراسلي وعلبة هدايا مجانية — ${SITE_CONFIG.brandName}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_CONFIG.brandName,
  keywords: [
    "Affaire DZ",
    "ساعة رجالية",
    "ساعة يد رجالية",
    "طقم ساعة وخاتم",
    "ساعة وبراسلي",
    "علبة هدايا",
    "هدية للرجال",
    "هدية رجالية",
    "ساعة كوارتز",
    "خاتم ستانلس ستيل",
    "ساعة رجالية 1600 دج",
    "الدفع عند الاستلام",
    "توصيل لجميع الولايات",
    "توصيل 58 ولاية",
    "montres homme Algérie",
    "montre homme 1600 DA",
    "coffret cadeau montre",
    "paiement à la livraison Algérie",
  ],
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
    siteName: SITE_CONFIG.brandName,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: OG_IMAGE_ALT,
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
