import { Inline } from '../components/inline.tsx';
import { STAGE_LABELS } from '../shared/stages.ts';
import styles from './brief.module.css';
import type { BriefProps } from './registry.tsx';
import { Spoiler } from './spoiler.tsx';

export function VocabularyBrief({ brief }: BriefProps<'vocabulary'>) {
  return (
    <>
      <section className={styles.section}>
        <h2>What to do</h2>
        <p>
          Type the text beside each meaning. From {STAGE_LABELS.fade} on, the order is different
          every time, so that you remember the words and not the list.
        </p>
      </section>
      <Spoiler label="Show the words">
        <section className={styles.section}>
          <h2>Good to know</h2>
          <ul className={styles.list}>
            {brief.tips.map((tip) => (
              <li key={tip}>
                <Inline text={tip} />
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.section}>
          <h2>Words</h2>
          <dl className={styles.words}>
            {brief.entries.map(({ term, meaning, example }) => (
              <div key={term}>
                <dt lang={brief.language} dir={brief.direction}>
                  {term}
                </dt>
                <dd>{meaning}</dd>
                <dd className={styles.usage}>
                  <span lang={brief.language} dir={brief.direction}>
                    {example.text}
                  </span>{' '}
                  {example.meaning}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </Spoiler>
    </>
  );
}
