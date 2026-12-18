import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, JetBrains_Mono, Manrope, Plus_Jakarta_Sans, Syne, Work_Sans } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { ConnectivityNotice } from "@/components/connectivity-notice";
import { Providers } from "@/components/providers";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });
const accentDisplay = Syne({ subsets: ["latin"], variable: "--font-accent-display" });
const sans = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const altSans = Work_Sans({ subsets: ["latin"], variable: "--font-alt-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });
const uiSans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-ui" });

export const metadata: Metadata = {
  title: "riveflow | Group money, kept clear",
  description: "Collect together or split a shared cost. Keep a clear record of what came in and where it went.",
  applicationName: "riveflow",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "riveflow" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#efece6",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${accentDisplay.variable} ${sans.variable} ${altSans.variable} ${mono.variable} ${uiSans.variable}`}>
        <Providers>
          <AuthProvider>
            <ConnectivityNotice />
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
