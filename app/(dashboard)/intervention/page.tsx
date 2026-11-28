import type { Metadata } from "next";
import { Suspense } from "react";
import InterventionExplorer from "@/components/pages/InterventionExplorer";
import { PageSkeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Intervention Explorer · SkillsBridge MY" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InterventionExplorer />
    </Suspense>
  );
}
