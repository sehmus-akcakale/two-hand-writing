import { Inline } from '../components/inline.tsx';
import styles from './brief.module.css';
import type { BriefProps } from './registry.tsx';
import { Spoiler } from './spoiler.tsx';

export function CodeProblemBrief({ brief }: BriefProps<'code-problem'>) {
  return (
    <>
      <section className={styles.section}>
        <h2>Problem</h2>
        {brief.problem.map((paragraph) => (
          <p key={paragraph}>
            <Inline text={paragraph} />
          </p>
        ))}
      </section>

      <section className={styles.section}>
        <h2>{brief.examples.length === 1 ? 'Example' : 'Examples'}</h2>
        {brief.examples.map((example) => (
          <div key={example.input} className={styles.example}>
            <dl>
              <dt>Input</dt>
              <dd>
                <code>{example.input}</code>
              </dd>
              <dt>Output</dt>
              <dd>
                <code>{example.output}</code>
              </dd>
            </dl>
            {example.explanation && (
              <p>
                <Inline text={example.explanation} />
              </p>
            )}
          </div>
        ))}
      </section>

      {brief.constraints.length > 0 && (
        <section className={styles.section}>
          <h2>Limits</h2>
          <ul className={styles.list}>
            {brief.constraints.map((constraint) => (
              <li key={constraint}>
                <Inline text={constraint} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Spoiler label="Show the approach">
        <section className={styles.section}>
          <h2>Approach: {lowerFirst(brief.pattern)}</h2>
          {brief.approach.map((step) => (
            <p key={step}>
              <Inline text={step} />
            </p>
          ))}
        </section>
        {brief.pitfalls.length > 0 && (
          <section className={styles.section}>
            <h2>Watch out</h2>
            <ul className={styles.list}>
              {brief.pitfalls.map((pitfall) => (
                <li key={pitfall}>
                  <Inline text={pitfall} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={styles.section}>
          <h2>Cost</h2>
          <dl className={styles.cost}>
            <dt>Time</dt>
            <dd>
              <code>{brief.complexity.time}</code>
            </dd>
            <dt>Space</dt>
            <dd>
              <code>{brief.complexity.space}</code>
            </dd>
          </dl>
          <p>
            <Inline text={brief.complexity.why} />
          </p>
        </section>
      </Spoiler>
    </>
  );
}

/** "Hash map lookup" inside a sentence, but keep names like "BFS" as they are. */
function lowerFirst(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}
