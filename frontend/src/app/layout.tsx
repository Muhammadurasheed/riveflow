import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Lato, Plus_Jakarta_Sans } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { ConnectivityNotice } from "@/components/connectivity-notice";
import { Providers } from "@/components/providers";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const display = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--nf-display" });
const sans = Lato({ subsets: ["latin"], weight: ["400", "700"], variable: "--nf-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--nf-mono" });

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
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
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
