import { redirect } from "next/navigation";

/** Old links (/ops/jobs/TR-1023) still work. */
export default async function OldJobLink({ params }: PageProps<"/ops/jobs/[jobId]">) {
  const { jobId } = await params;
  redirect(`/ops/leads/${jobId}`);
}
