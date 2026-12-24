import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ErrorReporter } from '@/components/site/error-reporter';
import { SessionProvider } from '@/components/site/session';

export const metadata: Metadata = {
  title: { default: 'Sử Việt Hành', template: '%s | Sử Việt Hành' },
  description: 'Game 3D trên web: đứng giữa một tình huống lịch sử Việt Nam và tự ra quyết định.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <ErrorReporter />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
