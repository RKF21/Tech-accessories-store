import type { Metadata } from "next";

import { getSiteUrl } from "@/lib/site-url";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: "NEXORA | Thoughtful Tech Accessories",
    template: "%s | NEXORA",
  },
  description:
    "Discover a considered collection of tech accessories for your everyday setup.",
  openGraph: {
    siteName: "NEXORA",
    title: "NEXORA | Thoughtful Tech Accessories",
    description:
      "Discover a considered collection of tech accessories for your everyday setup.",
    type: "website",
    locale: "en_BD",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
