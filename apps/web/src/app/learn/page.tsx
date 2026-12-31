import type { Metadata } from 'next';
import pageStyles from '../../components/page.module.css';
import { groupByPack } from '../../learn/group.ts';
import { LessonBrowser } from '../../learn/lesson-browser.tsx';
import { getLessons, getPacks } from '../../server/api.ts';

export const metadata: Metadata = {
  title: 'Lessons',
  description:
    'All lessons: a course for both hands, coding problems and Italian words to type and remember.',
  alternates: { canonical: '/learn' },
};

export default async function LearnPage() {
  const [packs, lessons] = await Promise.all([getPacks(), getLessons()]);
  return (
    <div className={pageStyles.page}>
      <LessonBrowser groups={groupByPack(packs, lessons)} />
    </div>
  );
}
