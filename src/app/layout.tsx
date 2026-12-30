import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Inter, self-hosted (SIL Open Font License) so sign-in never waits on Google.
const inter = localFont({
  src: "./fonts/InterVariable-latin.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Teal Roofing Portal",
  description: "Teal Roofing operations portal",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browser extensions (Speechify, Grammarly…) add attributes to <html> before React loads;
    // this stops those from showing up as a hydration error. It only applies to this one tag.
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
