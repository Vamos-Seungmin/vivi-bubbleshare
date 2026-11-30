import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Workspace } from "../../components/workspace";

export default async function Page({
  params,
}: {
  params: Promise<{ view?: string[] }>;
}) {
  const { view = [] } = await params;
  const [section] = view;
  const isList =
    view.length === 1 &&
    ["topics", "actions", "observations", "quality", "usage"].includes(section);
  const isDetail =
    view.length === 2 &&
    ["topics", "actions", "observations", "recommendations"].includes(section);
  if (view.length > 0 && !isList && !isDetail) notFound();

  return (
    <Suspense
      fallback={
        <main className="opening" role="status">
          워크스페이스를 불러오는 중…
        </main>
      }
    >
      <Workspace />
    </Suspense>
  );
}
