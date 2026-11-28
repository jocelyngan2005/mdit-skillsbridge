import type { Metadata } from "next";
import { Suspense } from "react";
import StateEvidence from "@/components/pages/StateEvidence";
import { PageSkeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "State Evidence · SkillsBridge MY" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StateEvidence />
    </Suspense>
  );
}
