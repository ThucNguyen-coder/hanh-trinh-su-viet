import type { Metadata } from 'next';
import { AccountPage } from '@/components/site/form';
import { RegisterForm } from '@/components/site/register-form';

export const metadata: Metadata = { title: 'Đăng ký' };

export default function RegisterPage() {
  return (
    <AccountPage title="Tạo tài khoản">
      <RegisterForm />
    </AccountPage>
  );
}
