import type { Metadata } from 'next';
import pageStyles from '../../components/page.module.css';
import { ProgressScreen } from '../../progress/progress-screen.tsx';
import { getLessons } from '../../server/api.ts';

export const metadata: Metadata = {
  title: 'Progress',
  description: 'Your speed, accuracy and reviews.',
  robots: { index: false },
};

export default async function ProgressPage() {
  const lessons = await getLessons();
  const titles = Object.fromEntries(
    lessons.map(({ slug, title, exercises }) => [
      slug,
      {
        title,
        exercises: Object.fromEntries(exercises.map(({ id, label }) => [id, label])),
      },
    ]),
  );
  return (
    <div className={pageStyles.page}>
      <ProgressScreen titles={titles} />
    </div>
  );
}
