import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Christmas Secret Santa", description: "One Team. One Gift. One Beautiful Surprise." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
