import type { Metadata } from "next";
import { Suspense } from "react";
import Robustness from "@/components/pages/Robustness";
import { PageSkeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Priority Robustness · SkillsBridge MY" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Robustness />
    </Suspense>
  );
}
