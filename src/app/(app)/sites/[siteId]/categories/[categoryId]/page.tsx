import { notFound } from "next/navigation";
import { CategoryDetailView } from "@/components/categories/category-detail-view";
import { requireAuth } from "@/lib/auth";
import {
  canDeleteCategory,
  canEditCategory,
  canSoftDelete,
  canVoidPayment,
} from "@/lib/permissions";
import { getCategoryPageData } from "@/server/pledges";

export default async function CategoryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string; categoryId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireAuth();
  const { siteId, categoryId } = await params;
  const resolvedSearchParams = await searchParams;

  const data = await getCategoryPageData(Number(siteId), Number(categoryId));
  if (!data) {
    notFound();
  }

  const initialQuery =
    typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q : "";

  return (
    <CategoryDetailView
      data={data}
      initialQuery={initialQuery}
      canEditCategory={canEditCategory(user)}
      canDeleteCategory={canDeleteCategory(user)}
      canVoidPayment={canVoidPayment(user)}
      canDeletePledge={canSoftDelete(user)}
    />
  );
}
