import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorPage } from '@/components/site/error-page';
import { ErrorReporter } from '@/components/site/error-reporter';

const sent = vi.fn<typeof fetch>();
beforeEach(() => {
  sent.mockReset().mockResolvedValue(new Response());
  vi.stubGlobal('fetch', sent);
  window.history.replaceState(null, '', '/dat-lai-mat-khau?token=bi-mat');
});
afterEach(() => window.history.replaceState(null, '', '/'));

const bodies = () => sent.mock.calls.map((call) => String(call[1]?.body));

describe('US-41 friendly errors', () => {
  it('AC4: hides the technical details and logs them', async () => {
    render(<ErrorPage error={new Error('x is undefined in /srv/app.js')} />);
    expect(screen.getByRole('heading', { name: 'Trang này đang gặp sự cố' })).toBeVisible();
    expect(document.body).not.toHaveTextContent('undefined');
    await waitFor(() => expect(bodies()[0]).toContain('x is undefined'));
  });

  it('AC1: never sends what stands after the "?" of an address', () => {
    render(<ErrorReporter />);
    window.dispatchEvent(new ErrorEvent('error', { message: 'Lỗi một' }));
    expect(bodies()).toEqual([JSON.stringify({ message: 'Lỗi một', path: '/dat-lai-mat-khau' })]);
  });

  it('AC2: a failing log does not disturb the page', async () => {
    sent.mockRejectedValue(new Error('offline'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    render(<ErrorReporter />);
    window.dispatchEvent(new ErrorEvent('error', { message: 'Lỗi hai' }));
    await new Promise((done) => setTimeout(done, 20));
    process.off('unhandledRejection', unhandled);
    expect(sent).toHaveBeenCalledOnce();
    expect(unhandled).not.toHaveBeenCalled();
  });
});
