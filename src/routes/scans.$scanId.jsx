import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { getScan } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import ScanResultView from "@/components/scanner/ScanResultView";

export const Route = createFileRoute("/scans/$scanId")({
  loader: async ({ params }) => {
    const scan = await getScan({ data: { id: params.scanId } });
    if (!scan) throw notFound();
    return scan;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title || "Forensic Dossier"} — Are You A Liar?` }],
  }),
  component: ScanDetailPage,
});

function ScanDetailPage() {
  const scan = Route.useLoaderData();

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-5">
      <div>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/history">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Case History
          </Link>
        </Button>
      </div>
      <ScanResultView scan={scan} />
    </div>
  );
}
