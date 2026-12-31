import { REVIEW_INTERVALS_DAYS } from '@thw/typing-engine';
import type { Metadata } from 'next';
import Link from 'next/link';
import buttons from '../components/button.module.css';
import { Hero } from '../home/hero.tsx';
import styles from '../home/home.module.css';
import { HOME_LINE } from '../home/line.ts';
import { StageExample } from '../home/stage-example.tsx';
import { groupByPack } from '../learn/group.ts';
import { getLessons, getPacks } from '../server/api.ts';
import { tokenClasses } from '../server/highlight.ts';
import { DIFFICULTY_LABELS } from '../shared/format.ts';
import type { ExerciseData } from '../typing/model.ts';

export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Enough to see what is in a pack. The rest is one click away. */
const LESSONS_SHOWN = 8;

export default async function HomePage() {
  const [packs, lessons, tokens] = await Promise.all([
    getPacks(),
    getLessons(),
    tokenClasses(HOME_LINE, 'python'),
  ]);
  const line: ExerciseData = {
    id: 'home',
    label: 'Python',
    format: 'code',
    language: 'python',
    direction: 'ltr',
    text: HOME_LINE,
    revision: '',
    segments: [],
    tokens,
    isList: false,
  };
  const days = new Intl.ListFormat('en-GB').format(REVIEW_INTERVALS_DAYS.map(String));

  return (
    <>
      <section className={styles.hero}>
        <h1>Practise typing on something you want to learn</h1>
        <p className={styles.lead}>
          Type over the faint line. A blue caret means your left hand types next, an orange one your
          right.
        </p>
        <Hero exercise={line} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>The same line, three times, with less help each time</h2>
          <p>
            Copying a text trains your fingers, but on its own it probably does not teach you much
            about the text. So every lesson ends with you writing it from memory.
          </p>
        </div>
        <ol className={styles.stages}>
          <StageExample
            text={HOME_LINE}
            stage="shadow"
            typed={5}
            description="You see everything and type over it. Short notes explain each part while you type it."
          />
          <StageExample
            text={HOME_LINE}
            stage="fade"
            typed={5}
            description="About half the words are hidden behind their first letter. You fill them in."
          />
          <StageExample
            text={HOME_LINE}
            stage="recall"
            typed={5}
            description="Only the task and the name of each step stay. You write the rest."
          />
        </ol>
        <p className={styles.sectionNote}>
          What you pass comes back for review, after {days} days.
        </p>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Choose where to start</h2>
          <p>
            New to typing with ten fingers? Begin with the first course. It is normal to be slower
            for a while. If you know your way around the keyboard, go straight to the coding
            problems or to the Italian words.
          </p>
        </div>
        <div className={styles.packs}>
          {groupByPack(packs, lessons).map(({ pack, lessons: own }) => (
            <article key={pack.id} className={styles.pack}>
              <h3>{pack.title}</h3>
              <p>{pack.description}</p>
              <ol>
                {own.slice(0, LESSONS_SHOWN).map((lesson) => (
                  <li key={lesson.slug}>
                    <Link href={`/learn/${lesson.slug}`} prefetch={false}>
                      {lesson.title}
                      <span>{DIFFICULTY_LABELS[lesson.difficulty]}</span>
                    </Link>
                  </li>
                ))}
              </ol>
              {own[0] && (
                <p>
                  {own.length > LESSONS_SHOWN ? (
                    <Link href={`/learn#${pack.id}`} className={buttons.secondary} prefetch={false}>
                      See all {own.length} lessons
                    </Link>
                  ) : (
                    <Link
                      href={`/learn/${own[0].slug}`}
                      className={buttons.secondary}
                      prefetch={false}
                    >
                      Start with {own[0].title}
                    </Link>
                  )}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
