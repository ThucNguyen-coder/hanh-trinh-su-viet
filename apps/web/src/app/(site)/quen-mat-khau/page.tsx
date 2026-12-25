import type { Metadata } from 'next';
import { AccountPage } from '@/components/site/form';
import { ForgotPassword } from '@/components/site/password-reset';

export const metadata: Metadata = { title: 'Quên mật khẩu' };

export default function Page() {
  return (
    <AccountPage title="Quên mật khẩu">
      <ForgotPassword />
    </AccountPage>
  );
}
