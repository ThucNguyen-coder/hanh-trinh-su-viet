'use client';

import type { SourceView } from '@su-viet/shared';
import { SourceList } from '@/components/game/sources';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

/** Always the sources of the chapters published right now (US-63). */
export function PublicSources() {
  const { data, error, reload } = useLoad(() => api.get<SourceView[]>('/sources'), []);
  if (error) {
    return (
      <Notice
        kind="error"
        action={
          <Button size="small" onClick={reload}>
            Thử lại
          </Button>
        }
      >
        {error.message}
      </Notice>
    );
  }
  if (!data) return <p>Đang tải danh mục nguồn…</p>;
  if (!data.length) return <p>Chưa có nguồn: chưa có chương nào được xuất bản.</p>;
  return <SourceList sources={data} />;
}
