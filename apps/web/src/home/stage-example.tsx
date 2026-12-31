import { buildMask, compileScript, type Stage } from '@thw/typing-engine';
import { STAGE_LABELS } from '../shared/stages.ts';
import styles from './home.module.css';

interface StageExampleProps {
  text: string;
  stage: Stage;
  /** How many characters are typed already. */
  typed: number;
  description: string;
}

/** Picked so that the longest word of the line is one of the hidden ones. */
const SEED = 3;

/** One stage, drawn with the engine's own mask, so it shows what really happens. */
export function StageExample({ text, stage, typed, description }: StageExampleProps) {
  const script = compileScript(text, 'code');
  const mask = buildMask(script, stage, SEED);
  return (
    <li className={styles.stage}>
      <h3>{STAGE_LABELS[stage]}</h3>
      <p className={styles.example} aria-hidden="true" translate="no">
        {script.cells.map(({ index, ch }) => {
          const hidden = mask[index] === 1;
          const state = index < typed ? 'typed' : hidden ? 'hidden' : 'shadow';
          return (
            <span
              key={index}
              className={styles[state]}
              data-caret={index === typed ? '' : undefined}
            >
              {state === 'hidden' ? '_' : ch}
            </span>
          );
        })}
      </p>
      <p>{description}</p>
    </li>
  );
}
