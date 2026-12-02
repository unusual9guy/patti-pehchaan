import type { ReactNode } from "react";

export const metadata = { title: "Patti Pehchaan", description: "Know every medicine strip at home. On WhatsApp." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: "0 auto", maxWidth: 720, padding: 16, lineHeight: 1.5 }}>{children}</body>
    </html>
  );
}
