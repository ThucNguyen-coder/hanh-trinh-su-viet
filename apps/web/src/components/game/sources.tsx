import type { SourceView } from '@su-viet/shared';
import { ExternalLink } from 'lucide-react';

/** The citation is always readable here, even when the outside link is dead (US-16). */
export function SourceList({ sources }: { sources: SourceView[] }) {
  if (!sources.length) return <p>Phần này chưa có nguồn.</p>;
  return (
    <ul className="grid gap-3">
      {sources.map((source) => {
        const isLink = /^https?:\/\//i.test(source.pageOrUrl);
        return (
          <li key={source.sourceId} className="grid border-l-4 border-marigold pl-3">
            <strong>{source.title}</strong>
            <span>{[source.author, source.year].filter(Boolean).join(', ')}</span>
            {isLink ? (
              <a
                href={source.pageOrUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1 break-all underline"
              >
                {decode(source.pageOrUrl)}
                <ExternalLink aria-label="(mở ở tab mới)" className="mt-1 size-4 shrink-0" />
              </a>
            ) : (
              <span>{source.pageOrUrl}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function decode(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

export function SourceDetails({ sources }: { sources: SourceView[] }) {
  return (
    <details className="rounded-md bg-mist p-3 text-ink">
      <summary className="font-semibold">Xem nguồn tư liệu ({sources.length})</summary>
      <div className="mt-3">
        <SourceList sources={sources} />
      </div>
    </details>
  );
}

/** Text written by editors: blank lines separate paragraphs. */
export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="grid max-w-prose gap-3">
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  );
}
