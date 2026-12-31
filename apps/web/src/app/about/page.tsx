import { CHARS_PER_HINT, PASS_ACCURACY, REVIEW_INTERVALS_DAYS } from '@thw/typing-engine';
import type { Metadata } from 'next';
import styles from './about.module.css';
import pageStyles from '../../components/page.module.css';
import { getPacks } from '../../server/api.ts';
import { REPOSITORY_URL } from '../../shared/site.ts';

export const metadata: Metadata = {
  title: 'About',
  description:
    'How the numbers are defined, what the research says, and where the lessons come from.',
  alternates: { canonical: '/about' },
};

const NUMBERS = [
  {
    name: 'Speed',
    definition:
      'Characters of the finished text, divided by 5, divided by minutes. Five characters count as one word, as in most typing tests. Spaces that we fill in at the start of a line do not count.',
  },
  {
    name: 'Accuracy',
    definition:
      'Correct key presses, divided by all key presses. A mistake that you corrected is still a mistake.',
  },
  {
    name: 'Consistency',
    definition:
      'How even your rhythm is, from 0 to 100%. It compares the number of keys you press in each second. 100% means every second was the same.',
  },
  {
    name: 'Time',
    definition: 'From your first key to your last. A break counts as 5 seconds at most.',
  },
  {
    name: 'Passed',
    definition: `At least ${PASS_ACCURACY}% accuracy, and at most one hint for every ${CHARS_PER_HINT} characters. Speed does not matter.`,
  },
];

export default async function AboutPage() {
  const packs = await getPacks();
  const days = new Intl.ListFormat('en-GB').format(REVIEW_INTERVALS_DAYS.map(String));

  return (
    <article className={`${pageStyles.page} ${styles.about}`}>
      <div className={pageStyles.intro}>
        <h1>What this site does, and what it can’t promise</h1>
        <p>
          You practise typing with both hands on a text that is worth knowing. For now these are
          typing drills, coding problems with their solutions, and Italian words. The site is free
          and its code is open.
        </p>
      </div>

      <section>
        <h2>What the research says</h2>
        <div>
          <p>We read the studies before we built this. In short:</p>
          <ul>
            <li>
              <strong>Copying is probably not enough to learn a text.</strong> In a trial with 232
              students, typing over visible code made no measurable difference to later exercises.
            </li>
            <li>
              <strong>Writing from memory works better.</strong> Many studies find that people
              remember more when they recall something than when they read it again. That is why
              lessons go from shadow to gaps to recall.
            </li>
            <li>
              <strong>Time between reviews helps you remember.</strong> What you pass comes back
              after {days} days. These exact numbers are our choice, and we have not tested them
              yet.
            </li>
            <li>
              <strong>Ten fingers are not clearly faster.</strong> In a study with 30 people, those
              who had learned touch typing were about as fast as those who had taught themselves.
              They did look at the keyboard less. In a much larger online test, trained typists were
              about 5 words per minute faster.
            </li>
            <li>
              <strong>Expect to be slower at first.</strong> In one study, students were slower
              right after a typing course, and faster than before three months later. Look at your
              accuracy first.
            </li>
          </ul>
          <p>
            We don’t know whether typing solutions helps in a job interview. Use this site to
            practise typing and to remember solutions you already understand.{' '}
            <a href={`${REPOSITORY_URL}/blob/main/docs/research/01-learning-and-product.md`}>
              Read the full notes with all sources
            </a>
            .
          </p>
        </div>
      </section>

      <section>
        <h2>What the numbers mean</h2>
        <div>
          <dl className={styles.numbers}>
            {NUMBERS.map(({ name, definition }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{definition}</dd>
              </div>
            ))}
          </dl>
          <p>
            In recall, your text has to match ours letter by letter. A different solution can be
            just as correct, and the site can’t see that yet.
          </p>
        </div>
      </section>

      <section>
        <h2>Shortcuts</h2>
        <div>
          <dl className={styles.numbers}>
            <div>
              <dt>
                <kbd>Ctrl</kbd> <kbd>Enter</kbd>
              </dt>
              <dd>Shows the hidden word at the caret, in gaps and recall. It counts as a hint.</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Enter</kbd>
              </dt>
              <dd>Starts the text again.</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl</kbd> <kbd>Backspace</kbd>
              </dt>
              <dd>Deletes back to the start of the word.</dd>
            </div>
            <div>
              <dt>
                <kbd>↑</kbd> or <kbd>↓</kbd>
              </dt>
              <dd>Reads the current line aloud, if you use a screen reader.</dd>
            </div>
          </dl>
          <p>On a Mac, use Command in place of Ctrl. Tab always leaves the typing box.</p>
        </div>
      </section>

      <section id="content">
        <h2>Where the lessons come from</h2>
        <div>
          <p>
            We write the explanations and solutions ourselves, and every solution is run against
            tests. Many of the problems are classics that other sites have too, so some lessons link
            to a similar one.
          </p>
          <p>
            Two-Hand Writing is not affiliated with LeetCode. LeetCode is a trademark of its owner,
            and we copy nothing from it.
          </p>
          <dl className={styles.numbers}>
            {packs.map((pack) => (
              <div key={pack.id}>
                <dt>{pack.title}</dt>
                <dd>
                  By {pack.attribution}, licence {pack.license}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section>
        <h2>Corrections and complaints</h2>
        <div>
          <p>
            Found a mistake, or something that should not be here?{' '}
            <a href={`${REPOSITORY_URL}/issues`}>Tell us in the repository</a>. The{' '}
            <a href={REPOSITORY_URL}>source code</a> is there too.
          </p>
        </div>
      </section>

      <section>
        <h2>What we store</h2>
        <div>
          <p>
            Without an account: your results, linked to a random number in a cookie. With an
            account: also your name, your email address and a protected form of your password. We
            never send what you type while you type it, only counts for each key at the end. There
            are no ads and no outside trackers. You can delete everything on the account page.
          </p>
        </div>
      </section>
    </article>
  );
}
