'use client';

import { useId, useState, type FormEvent, type HTMLInputAutoCompleteAttribute } from 'react';
import { login, register } from '../client/account.ts';
import { ApiRequestError } from '../client/api.ts';
import buttons from '../components/button.module.css';
import styles from './account.module.css';

/** Same limits as packages/contracts/src/auth.ts, which the server enforces. */
const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

interface Problem {
  message: string;
  fields: Readonly<Record<string, string>>;
}

function useSubmit(send: (data: FormData) => Promise<void>) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isBusy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setProblem(null);
    try {
      await send(new FormData(form));
      // The page shows the account now, and this form is gone.
    } catch (error) {
      const known = error instanceof ApiRequestError ? error : null;
      const fields = known?.fields ?? {};
      setProblem({ message: known?.message ?? 'Something went wrong. Try again.', fields });
      const first = Object.keys(fields)[0];
      const input = first ? form.elements.namedItem(first) : null;
      if (input instanceof HTMLElement) input.focus();
      setBusy(false);
    }
  };
  return { problem, isBusy, onSubmit: (event: FormEvent<HTMLFormElement>) => void onSubmit(event) };
}

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

export function RegisterForm() {
  const { problem, isBusy, onSubmit } = useSubmit((data) =>
    register({
      displayName: text(data, 'displayName').trim(),
      email: text(data, 'email').trim(),
      password: text(data, 'password'),
    }),
  );
  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <Field
        name="displayName"
        label="Name"
        autoComplete="nickname"
        maxLength={40}
        problem={problem}
      />
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={254}
        problem={problem}
      />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={`At least ${PASSWORD_MIN} characters. We can’t reset it for you yet, so use one you will find again.`}
        problem={problem}
      />
      <FormProblem problem={problem} />
      <button type="submit" className={buttons.primary} disabled={isBusy}>
        {isBusy ? 'Creating your account' : 'Create account'}
      </button>
    </form>
  );
}

export function SignInForm() {
  const { problem, isBusy, onSubmit } = useSubmit((data) =>
    login({ email: text(data, 'email').trim(), password: text(data, 'password') }),
  );
  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={254}
        problem={problem}
      />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        maxLength={PASSWORD_MAX}
        problem={problem}
      />
      <FormProblem problem={problem} />
      <button type="submit" className={buttons.primary} disabled={isBusy}>
        {isBusy ? 'Signing in' : 'Sign in'}
      </button>
    </form>
  );
}

interface FieldProps {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  autoComplete: HTMLInputAutoCompleteAttribute;
  minLength?: number;
  maxLength: number;
  hint?: string;
  problem: Problem | null;
}

function Field({ name, label, hint, problem, ...input }: FieldProps) {
  const id = useId();
  const message = problem?.fields[name];
  const described = [hint && `${id}-hint`, message && `${id}-problem`].filter(Boolean).join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        required
        aria-invalid={message ? true : undefined}
        aria-describedby={described || undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {message && (
        <p id={`${id}-problem`} className={styles.problem}>
          {message}
        </p>
      )}
    </div>
  );
}

function FormProblem({ problem }: { problem: Problem | null }) {
  // A message next to a field already says it. Then only screen readers need this.
  const isRepeated = problem !== null && Object.values(problem.fields).includes(problem.message);
  return (
    <p role="alert" className={isRepeated ? 'visually-hidden' : styles.problem}>
      {problem && `${problem.message}${/[.!?]$/.test(problem.message) ? '' : '.'}`}
    </p>
  );
}
