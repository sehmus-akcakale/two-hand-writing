import type { Metadata } from 'next';
import { AccountScreen } from '../../account/account-screen.tsx';
import pageStyles from '../../components/page.module.css';

export const metadata: Metadata = {
  title: 'Account',
  description: 'Sign in, create an account and change your preferences.',
  robots: { index: false },
};

export default function AccountPage() {
  return (
    <div className={pageStyles.page}>
      <AccountScreen />
    </div>
  );
}
