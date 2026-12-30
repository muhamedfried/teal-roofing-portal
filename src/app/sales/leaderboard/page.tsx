import { redirect } from "next/navigation";

/** The leaderboard now lives on the KPI page (the setter portal's home). */
export default function Page() {
  redirect("/sales");
}
