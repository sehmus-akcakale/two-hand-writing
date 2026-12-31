'use client';

import type { Me } from '@thw/contracts';
import { useState } from 'react';
import { logout, useMe, type Loadable } from '../client/account.ts';
import { ApiRequestError } from '../client/api.ts';
import buttons from '../components/button.module.css';
import { PreferencesForm } from '../components/preferences-form.tsx';
import styles from './account.module.css';
import { DeleteAccount } from './delete-account.tsx';
import { RegisterForm, SignInForm } from './forms.tsx';

export function AccountScreen() {
  const me = useMe();
  return (
    <>
      <h1>Account</h1>
      <div className={styles.columns}>
        <div className={styles.person}>
          <Person me={me} />
        </div>
        <section className={styles.preferences} aria-labelledby="preferences-title">
          <h2 id="preferences-title">Preferences</h2>
          <p>Changes are saved at once, in this browser and in your account if you have one.</p>
          <PreferencesForm />
        </section>
      </div>
    </>
  );
}

function Person({ me }: { me: Loadable<Me> }) {
  if (me.state === 'loading') return <p role="status">Looking for your account.</p>;
  if (me.state === 'failed') {
    return (
      <div className={styles.block}>
        <h2>Accounts are not available right now</h2>
        <p>
          The server did not answer. You can still practise and change your preferences. Reload this
          page to try again.
        </p>
      </div>
    );
  }
  if (me.value.status === 'member') return <Member me={me.value} />;
  return <Visitor isGuest={me.value.status === 'guest'} />;
}

function Member({ me }: { me: Me }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await logout();
    } catch (error) {
      setProblem(error instanceof ApiRequestError ? error.message : 'Signing out did not work');
      setBusy(false);
    }
  };

  return (
    <>
      <section className={styles.block}>
        <h2>{me.displayName}</h2>
        <p>You are signed in as {me.email}. Your practice is saved in this account.</p>
        <p>
          <button
            type="button"
            className={buttons.secondary}
            disabled={isBusy}
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </p>
        <p role="alert">{problem}</p>
      </section>
      <DeleteAccount what="account" />
    </>
  );
}

function Visitor({ isGuest }: { isGuest: boolean }) {
  const [form, setForm] = useState<'register' | 'sign-in'>('register');
  return (
    <>
      <section className={styles.block}>
        <div className={styles.choice} role="group" aria-label="What would you like to do?">
          <button
            type="button"
            aria-pressed={form === 'register'}
            onClick={() => setForm('register')}
          >
            Create an account
          </button>
          <button
            type="button"
            aria-pressed={form === 'sign-in'}
            onClick={() => setForm('sign-in')}
          >
            Sign in
          </button>
        </div>
        {form === 'register' ? (
          <>
            <p>
              {isGuest
                ? 'You have practised as a guest. That practice moves into your new account.'
                : 'You can practise without an account. With one, your progress is there on every device.'}
            </p>
            <RegisterForm />
          </>
        ) : (
          <>
            {isGuest && (
              <p className={styles.warning}>
                You have practised as a guest in this browser. Signing in to an account you already
                have does not add that practice to it. Create a new account to keep it.
              </p>
            )}
            <SignInForm />
          </>
        )}
      </section>
      {isGuest && <DeleteAccount what="guest" />}
    </>
  );
}
