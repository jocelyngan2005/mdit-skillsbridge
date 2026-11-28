import type { Metadata } from "next";
import { Suspense } from "react";
import Overview from "@/components/pages/Overview";
import { PageSkeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Priority Overview · SkillsBridge MY" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}
