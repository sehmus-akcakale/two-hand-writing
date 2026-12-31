import { Inline } from '../components/inline.tsx';
import styles from './brief.module.css';
import type { BriefProps } from './registry.tsx';

export function TypingDrillBrief({ brief }: BriefProps<'typing-drill'>) {
  return (
    <>
      <section className={styles.section}>
        <h2>Goal</h2>
        <p>
          <Inline text={brief.goal} />
        </p>
      </section>
      <section className={styles.section}>
        <h2>How to do it</h2>
        <ul className={styles.list}>
          {brief.technique.map((tip) => (
            <li key={tip}>
              <Inline text={tip} />
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.section}>
        <h2>Keys in this lesson</h2>
        <ul className={styles.keys}>
          {brief.focusKeys.map((key) => (
            <li key={key}>
              <kbd>{key === ' ' ? 'space' : key}</kbd>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
