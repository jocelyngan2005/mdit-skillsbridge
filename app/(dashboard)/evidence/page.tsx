import type { Metadata } from "next";
import { Suspense } from "react";
import Evidence from "@/components/pages/Evidence";
import { PageSkeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Evidence & Accountability · SkillsBridge MY" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Evidence />
    </Suspense>
  );
}
