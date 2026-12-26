import type { Metadata, Viewport } from "next";
import { Darker_Grotesque } from "next/font/google";
import "./globals.css";
import { BloomProvider } from "@/context/BloomContext";
import { AppShell } from "@/components/AppShell";
import { CapacitorBridge } from "@/components/CapacitorBridge";

const darkerGrotesque = Darker_Grotesque({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-darker-grotesque",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bloom — Digital Marketing Workspace",
  description:
    "A calm, bright personal digital marketing management app for clients, content calendars, tasks, and brand files.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={darkerGrotesque.variable}>
      <body className="min-h-screen bg-white text-[#14121d] antialiased">
        <CapacitorBridge />
        <BloomProvider>
          <AppShell>{children}</AppShell>
        </BloomProvider>
      </body>
    </html>
  );
}
