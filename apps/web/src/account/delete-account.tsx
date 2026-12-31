'use client';

import { useRef, useState } from 'react';
import { deleteAccount } from '../client/account.ts';
import { ApiRequestError } from '../client/api.ts';
import buttons from '../components/button.module.css';
import styles from './account.module.css';

const TEXTS = {
  account: {
    title: 'Delete account',
    body: 'This deletes your account, every result and all statistics.',
    button: 'Delete my account',
  },
  guest: {
    title: 'Delete guest practice',
    body: 'This deletes the results and statistics you collected as a guest.',
    button: 'Delete my practice',
  },
} as const;

export function DeleteAccount({ what }: { what: keyof typeof TEXTS }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const { title, body, button } = TEXTS[what];

  const confirm = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await deleteAccount();
      dialog.current?.close();
    } catch (error) {
      setProblem(error instanceof ApiRequestError ? error.message : 'Deleting did not work');
    }
    setBusy(false);
  };

  return (
    <section className={styles.block}>
      <h2>{title}</h2>
      <p>{body}</p>
      <p>
        <button
          type="button"
          className={buttons.secondary}
          onClick={() => dialog.current?.showModal()}
        >
          {title}
        </button>
      </p>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="delete-title">
        <h2 id="delete-title">{title}?</h2>
        <p>{body} Nobody can bring it back.</p>
        <p role="alert" className={styles.problem}>
          {problem && `${problem}. Nothing was deleted.`}
        </p>
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={buttons.secondary}
            onClick={() => dialog.current?.close()}
          >
            Keep it
          </button>
          <button
            type="button"
            className={buttons.primary}
            disabled={isBusy}
            onClick={() => void confirm()}
          >
            {button}
          </button>
        </div>
      </dialog>
    </section>
  );
}
