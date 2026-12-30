import { redirect } from "next/navigation";

/** The public setter link is the Add a lead form only; old leaderboard links land on the form. */
export default async function Page({ params }: PageProps<"/s/[key]/leaderboard">) {
  const { key } = await params;
  redirect(`/s/${key}`);
}
