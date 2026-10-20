import type { MetadataRoute } from 'next';
import { BASE_URL, IS_STAGING } from '@/lib/constants';

export default function robots(): MetadataRoute.Robots {
  if (IS_STAGING) {
    return {
      rules: [{ userAgent: '*', disallow: ['/'] }],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/guest', '/precios'],
        disallow: ['/api/', '/admin/', '/feed/', '/create/', '/profile/', '/habits/', '/legal/', '/sapo/', '/focus/', '/messages/', '/search/', '/invitar/', '/initiatives/'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
