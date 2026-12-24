/** Errors sent per page load, so a broken page cannot flood the log. */
const MAX_REPORTS = 10;
const sent = new Set<string>();

/**
 * Writes a browser error to the server's log (US-41). Only the message and the
 * path go along: addresses can carry secret tokens after the "?".
 */
export function reportError(message: string): void {
  const text = message.trim().slice(0, 500);
  if (!text || sent.has(text) || sent.size >= MAX_REPORTS) return;
  sent.add(text);
  fetch('/api/v1/client-errors', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: text, path: window.location.pathname }),
  }).catch(() => undefined); // reporting must never cause a second error
}
