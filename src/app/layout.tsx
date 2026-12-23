import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BugHunter AI — Autonomous Website Testing & Repair",
  description:
    "Autonomous website testing, issue detection, Gemini root-cause diagnosis, and human-approved GitHub code repair.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
