import { redirect } from 'next/navigation';

interface CategorySlugRedirectProps {
  params: Promise<{ locale: string; category: string; slug: string }>;
}

/**
 * Redirects legacy / alternate category-prefixed routes (/[category]/[slug])
 * to the canonical /news/[slug] structure to prevent duplicate content indexing.
 */
export default async function CategorySlugRedirect({ params }: CategorySlugRedirectProps) {
  const { locale, slug } = await params;
  const targetUrl = locale === 'en' ? `/en/news/${slug}` : `/news/${slug}`;
  redirect(targetUrl);
}
