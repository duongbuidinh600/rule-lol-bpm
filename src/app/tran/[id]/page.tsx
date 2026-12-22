import { redirect } from "next/navigation";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/tran/${id}/tong-quan`);
}
