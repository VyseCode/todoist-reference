import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Donezo — Get things done",
  description: "Donezo is a fictional task manager inspired by modern productivity apps. Independent reference implementation; not affiliated with any real product.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
