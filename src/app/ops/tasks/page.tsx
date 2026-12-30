import type { Metadata } from "next";
import { TasksPage } from "@/components/tasks/tasks-page";

export const metadata: Metadata = { title: "Tasks · Teal Roofing" };

// Access is checked in app/ops/layout.tsx; only owners and ops can read tasks (the database enforces it).
export default function Page() {
  return <TasksPage />;
}
