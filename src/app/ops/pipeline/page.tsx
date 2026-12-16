import type { Metadata } from "next";
import { PipelineView } from "@/components/pipeline/pipeline-view";

export const metadata: Metadata = { title: "Pipeline · Teal Roofing" };

// Access is checked in app/ops/layout.tsx (and in src/proxy.ts before that).
export default function PipelinePage() {
  return <PipelineView />;
}
