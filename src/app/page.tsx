import { redirect } from "next/navigation";

// The proxy sends signed-in people to their portal; this is the fallback.
export default function Home() {
  redirect("/login");
}
