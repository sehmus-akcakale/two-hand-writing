'use client';

import { useId, useRef } from 'react';
import { PreferencesForm } from './preferences-form.tsx';
import styles from './preferences.module.css';

/** The browser handles Escape, outside clicks and focus for a native popover. */
export function PreferencesPopover() {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const place = () => {
    if (!button.current || !panel.current) return;
    const box = button.current.getBoundingClientRect();
    panel.current.style.top = `${box.bottom + 8}px`;
    panel.current.style.right = `${Math.max(8, document.documentElement.clientWidth - box.right)}px`;
  };

  return (
    <>
      <button ref={button} type="button" popoverTarget={id} onClick={place}>
        Settings
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        className={styles.popover}
        role="dialog"
        aria-label="Settings"
      >
        <PreferencesForm />
      </div>
    </>
  );
}
