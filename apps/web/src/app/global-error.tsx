'use client';

import './globals.css';
import { ErrorPage } from '@/components/site/error-page';

/** Used when even the layout breaks, so it brings its own html and body. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="vi">
      <body>
        <title>Sự cố | Sử Việt Hành</title>
        <ErrorPage error={error} />
      </body>
    </html>
  );
}
