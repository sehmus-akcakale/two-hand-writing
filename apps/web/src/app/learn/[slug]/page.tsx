import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { kinds, LessonBrief } from '../../../kinds/registry.tsx';
import { LessonScreen } from '../../../lesson/lesson-screen.tsx';
import { References } from '../../../lesson/references.tsx';
import type { LessonData } from '../../../lesson/types.ts';
import { getLesson } from '../../../server/api.ts';
import { tokenClasses } from '../../../server/highlight.ts';

interface LessonPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getLesson(slug);
  if (!detail) return { title: 'Lesson not found' };
  return {
    title: detail.lesson.title,
    description: detail.lesson.summary,
    alternates: { canonical: `/learn/${slug}` },
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const detail = await getLesson((await params).slug);
  if (!detail) notFound();
  const { lesson, exerciseRevisions, next } = detail;
  const { afterPass, isList } = kinds[lesson.kind];

  const data: LessonData = {
    slug: lesson.slug,
    title: lesson.title,
    difficulty: lesson.difficulty,
    next,
    afterPass,
    exercises: await Promise.all(
      lesson.exercises.map(async (exercise) => ({
        ...exercise,
        isList,
        revision: exerciseRevisions[exercise.id] ?? '',
        tokens:
          exercise.format === 'code' ? await tokenClasses(exercise.text, exercise.language) : null,
      })),
    ),
  };

  return (
    <LessonScreen
      lesson={data}
      brief={
        <>
          <LessonBrief lesson={lesson} />
          <References
            references={lesson.references}
            license={detail.license}
            attribution={detail.attribution}
          />
        </>
      }
    />
  );
}
