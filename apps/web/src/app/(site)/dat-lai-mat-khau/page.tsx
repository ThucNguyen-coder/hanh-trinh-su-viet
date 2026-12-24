import type { Metadata } from 'next';
import { AccountPage } from '@/components/site/form';
import { ResetPassword } from '@/components/site/password-reset';

// The address holds a secret token, so it must not be passed on to other sites.
export const metadata: Metadata = { title: 'Đặt lại mật khẩu', referrer: 'no-referrer' };

export default async function Page(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await props.searchParams;
  return (
    <AccountPage title="Đặt lại mật khẩu">
      <ResetPassword token={typeof token === 'string' ? token : ''} />
    </AccountPage>
  );
}
