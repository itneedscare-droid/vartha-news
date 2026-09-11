import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAdminCategories } from '@/lib/cms/categories';
import { ArticleForm } from '@/components/admin/editor/ArticleForm';
import { PERMISSIONS } from '@vartha/shared';

interface NewArticlePageProps {
  params: Promise<{ locale: string }>;
}

export default async function NewArticlePage({ params }: NewArticlePageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.ARTICLE_CREATE)) {
    throw new Error('Unauthorized: Missing article creation permission');
  }

  const categories = await listAdminCategories();

  return (
    <ArticleForm
      categories={categories}
      role={staff.role}
      userId={staff.user.id}
      locale={locale}
    />
  );
}
