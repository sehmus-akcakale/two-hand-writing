import type { MetadataRoute } from 'next';
import { readEnv } from '../server/env.ts';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    // Personal pages have nothing to find without a session.
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/account', '/progress'] },
    sitemap: `${readEnv().publicOrigin}/sitemap.xml`,
  };
}
