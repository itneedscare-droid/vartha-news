import type { ArticleVersion, ArticleDiffField, ArticleDiffResult } from '../types/models';

/**
 * Editorial fields compared during version diffing.
 */
export const DIFF_FIELDS: Array<{ key: keyof ArticleVersion; label: string }> = [
  { key: 'title', label: 'Title / Headline' },
  { key: 'subtitle', label: 'Subtitle' },
  { key: 'slug', label: 'Slug' },
  { key: 'excerpt', label: 'Excerpt' },
  { key: 'content_plain', label: 'Content Plain' },
  { key: 'category_id', label: 'Category' },
  { key: 'thumbnail_url', label: 'Thumbnail URL' },
  { key: 'priority', label: 'Priority' },
  { key: 'is_featured', label: 'Featured' },
  { key: 'is_breaking', label: 'Breaking' },
  { key: 'seo_title', label: 'SEO Title' },
  { key: 'seo_description', label: 'SEO Description' },
  { key: 'seo_keywords', label: 'SEO Keywords' },
  { key: 'source', label: 'Source' },
  { key: 'source_url', label: 'Source URL' },
  { key: 'location_name', label: 'Location' },
  { key: 'status_snapshot', label: 'Status' },
];

/**
 * Computes structured field-level diff between two article version snapshots.
 * Does not expose internal or sensitive fields.
 */
export function diffArticleVersions(
  versionA: Partial<ArticleVersion>,
  versionB: Partial<ArticleVersion>
): ArticleDiffResult {
  const fields: Record<string, ArticleDiffField> = {};
  let changedFieldsCount = 0;

  for (const { key, label } of DIFF_FIELDS) {
    const valA = versionA[key];
    const valB = versionB[key];

    let isDifferent = false;

    if (Array.isArray(valA) || Array.isArray(valB)) {
      const arrA = Array.isArray(valA) ? valA : [];
      const arrB = Array.isArray(valB) ? valB : [];
      isDifferent = JSON.stringify(arrA) !== JSON.stringify(arrB);
    } else if (typeof valA === 'object' && valA !== null) {
      isDifferent = JSON.stringify(valA) !== JSON.stringify(valB);
    } else {
      isDifferent = valA !== valB;
    }

    if (isDifferent) {
      changedFieldsCount++;
    }

    fields[key as string] = {
      field: label,
      before: valA === undefined ? null : valA,
      after: valB === undefined ? null : valB,
      changed: isDifferent,
    };
  }

  return {
    changedFieldsCount,
    fields,
  };
}
