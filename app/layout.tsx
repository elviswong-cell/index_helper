import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth-provider";
import { Shell } from "@/components/header";
import { Toaster } from "@/components/ui/toaster";
import { LanguageProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "INDEX ACADEMY Job Board",
  description:
    "INDEX ACADEMY Job Board — browse open jobs, apply instantly, confirmed and pending lists managed automatically",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#23212c",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <LanguageProvider>
          <AuthProvider>
            <Toaster>
              <Shell>{children}</Shell>
            </Toaster>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
