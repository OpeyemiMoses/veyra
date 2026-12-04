import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Veyra — Intelligent Revenue & Treasury Operations',
  description:
    'Tell Veyra who owes your business money. It recovers receivables within your rules, verifies Celo settlement on-chain, and manages treasury funds under owner-scoped authority.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A] antialiased selection:bg-[#D7FF32] selection:text-[#0A0B0A]">
        {children}
      </body>
    </html>
  );
}
