import type { Metadata } from 'next';
import { AccountPage } from '@/components/site/form';
import { VerifyEmail } from '@/components/site/verify-email';

export const metadata: Metadata = { title: 'Xác thực email', referrer: 'no-referrer' };

export default async function VerifyPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await props.searchParams;
  return (
    <AccountPage title="Xác thực email">
      <VerifyEmail token={typeof token === 'string' ? token : ''} />
    </AccountPage>
  );
}
