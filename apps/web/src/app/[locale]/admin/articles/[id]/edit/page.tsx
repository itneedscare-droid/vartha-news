import React from 'react';
import { notFound } from 'next/navigation';
import { requireStaffUser } from '@/lib/cms/auth';
import { getAdminArticleById } from '@/lib/cms/articles';
import { listAdminCategories } from '@/lib/cms/categories';
import { ArticleForm } from '@/components/admin/editor/ArticleForm';

interface EditArticlePageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function EditArticlePage({ params }: EditArticlePageProps) {
  const { locale, id } = await params;
  const staff = await requireStaffUser();

  const [articleResult, categories] = await Promise.all([
    getAdminArticleById(id),
    listAdminCategories(),
  ]);

  if (!articleResult?.article) {
    notFound();
  }

  return (
    <ArticleForm
      initialArticle={articleResult.article}
      categories={categories}
      role={staff.role}
      userId={staff.user.id}
      versions={articleResult.versions}
      attachments={articleResult.attachments}
      locale={locale}
    />
  );
}
