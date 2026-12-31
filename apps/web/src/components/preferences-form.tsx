'use client';

import type { Preferences } from '@thw/contracts';
import { LAYOUTS } from '@thw/typing-engine';
import { useId } from 'react';
import { updatePreferences, usePreferences } from '../client/preferences.ts';
import styles from './preferences.module.css';

/** Saved as soon as something changes, so there is no button to forget. */
export function PreferencesForm() {
  const preferences = usePreferences();
  const id = useId();

  return (
    <div className={styles.form}>
      <div className={styles.field}>
        <label htmlFor={`${id}-layout`}>Keyboard layout</label>
        <select
          id={`${id}-layout`}
          value={preferences.layout}
          onChange={(event) =>
            updatePreferences({ layout: event.target.value as Preferences['layout'] })
          }
        >
          {Object.values(LAYOUTS).map((layout) => (
            <option key={layout.id} value={layout.id}>
              {layout.name}
            </option>
          ))}
        </select>
      </div>

      <Choice
        legend="When you make a mistake"
        name={`${id}-policy`}
        value={preferences.errorPolicy}
        options={[
          { value: 'advance', label: 'Go on, fix it with Backspace' },
          { value: 'stop', label: 'Wait for the right key' },
        ]}
        onChange={(errorPolicy) => updatePreferences({ errorPolicy })}
      />

      <Choice
        legend="Theme"
        name={`${id}-theme`}
        value={preferences.theme}
        options={[
          { value: 'system', label: 'Same as my device' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        onChange={(theme) => updatePreferences({ theme })}
      />

      <Toggle
        label="Show the on-screen keyboard"
        checked={preferences.showKeyboard}
        onChange={(showKeyboard) => updatePreferences({ showKeyboard })}
      />
      <Toggle
        label="Play a sound for each key"
        checked={preferences.sound}
        onChange={(sound) => updatePreferences({ sound })}
      />
    </div>
  );
}

interface ChoiceProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange(value: T): void;
}

function Choice<T extends string>({ legend, name, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset className={styles.field}>
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}

function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label className={styles.option}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
