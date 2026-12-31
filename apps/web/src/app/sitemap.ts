import type { MetadataRoute } from 'next';
import { getLessons } from '../server/api.ts';
import { readEnv } from '../server/env.ts';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { publicOrigin } = readEnv();
  const lessons = await getLessons();
  return [
    ...['/', '/learn', '/about'].map((path) => ({ url: `${publicOrigin}${path}` })),
    ...lessons.map(({ slug }) => ({ url: `${publicOrigin}/learn/${slug}` })),
  ];
}
