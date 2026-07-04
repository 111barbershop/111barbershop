import { NotebookDashboard } from "@/components/NotebookDashboard";

export const dynamic = "force-dynamic";

export default function NotebookPage() {
  return (
    <main className="notebook-shell">
      <NotebookDashboard />
    </main>
  );
}
