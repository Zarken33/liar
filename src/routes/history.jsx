import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Globe, HelpCircle, History, ImageIcon, Mic, Target, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { deleteScan, listScans } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/history")({
  loader: () => listScans(),
  head: () => ({
    meta: [{ title: "Case History — Are You A Liar?" }],
  }),
  component: HistoryPage,
});

const VERDICT_STYLE = {
  deceptive: { label: "Deceptive", cls: "border-deception/40 bg-deception/15 text-deception", icon: AlertTriangle },
  inconclusive: { label: "Mixed", cls: "border-caution/40 bg-caution/15 text-caution", icon: HelpCircle },
  truthful: { label: "Truthful", cls: "border-truth/40 bg-truth/15 text-truth", icon: CheckCircle2 },
};

const MODALITY_ICON = { video: Video, image: ImageIcon, voice: Mic, url: Globe };

function HistoryPage() {
  const scans = Route.useLoaderData() || [];
  const router = useRouter();
  const removeScan = useServerFn(deleteScan);
  const [modalityFilter, setModalityFilter] = useState("all");
  const [verdictFilter, setVerdictFilter] = useState("all");

  const filtered = scans.filter((s) => {
    if (modalityFilter !== "all" && s.modality !== modalityFilter) return false;
    if (verdictFilter !== "all" && s.verdict !== verdictFilter) return false;
    return true;
  });

  const avgCertainty = scans.length
    ? Math.round(scans.reduce((acc, s) => acc + (Number(s.certainty_score) || 0), 0) / scans.length)
    : 0;
  const deceptiveCount = scans.filter((s) => s.verdict === "deceptive").length;
  const gradedScans = scans.filter((s) => typeof s.empirical_accuracy === "number" && s.empirical_accuracy > 0);
  const avgEmpirical = gradedScans.length
    ? Math.round(gradedScans.reduce((acc, s) => acc + s.empirical_accuracy, 0) / gradedScans.length)
    : null;

  const handleDelete = async (id) => {
    await removeScan({ data: { id } });
    toast.success("Case deleted");
    router.invalidate();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-primary" />
            Case History &amp; Accuracy Lab
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Saved multi-modal &amp; social link deception dossiers with verified empirical accuracy.
          </p>
        </div>
        <Button asChild size="sm">
          <Link to="/">New Scan</Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-[10px] uppercase text-muted-foreground">Total Scans</div>
          <div className="mt-1 font-mono text-2xl font-bold">{scans.length}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-[10px] uppercase text-muted-foreground">Deception Flagged</div>
          <div className="mt-1 font-mono text-2xl font-bold text-deception">{deceptiveCount}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-[10px] uppercase text-muted-foreground">Avg Certainty</div>
          <div className="mt-1 font-mono text-2xl font-bold text-primary">{avgCertainty}%</div>
        </div>
        <div className="rounded-xl border border-truth/35 bg-truth/5 p-4">
          <div className="font-mono text-[10px] uppercase text-truth flex items-center gap-1">
            <Target className="h-3 w-3" />
            Verified Accuracy
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-truth">
            {avgEmpirical !== null ? `${avgEmpirical}%` : "—"}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          ["all", "All"],
          ["url", "IG / YT Links"],
          ["video", "Video"],
          ["voice", "Voice"],
          ["image", "Image"],
        ].map(([m, label]) => (
          <Button
            key={m}
            type="button"
            size="sm"
            variant={modalityFilter === m ? "default" : "secondary"}
            onClick={() => setModalityFilter(m)}
          >
            {label}
          </Button>
        ))}
        <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap gap-2">
          {["all", "deceptive", "inconclusive", "truthful"].map((v) => (
            <Button
              key={v}
              type="button"
              size="sm"
              variant={verdictFilter === v ? "default" : "outline"}
              onClick={() => setVerdictFilter(v)}
              className="capitalize"
            >
              {v === "all" ? "All Verdicts" : v}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center space-y-3">
          <p className="text-sm text-muted-foreground">No scans match this filter yet.</p>
          <Button asChild size="sm">
            <Link to="/">Run Your First Scan</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((scan) => {
            const v = VERDICT_STYLE[scan.verdict] || VERDICT_STYLE.inconclusive;
            const VIcon = v.icon;
            const MIcon = MODALITY_ICON[scan.modality] || Video;
            return (
              <div
                key={scan.id}
                className="rounded-2xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-primary/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase", v.cls)}>
                      <VIcon className="h-3 w-3" />
                      {v.label}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                      <MIcon className="h-3 w-3" />
                      {scan.source_platform || scan.modality}
                    </span>
                    {scan.baseline_used && (
                      <span className="rounded-full border border-truth/35 bg-truth/10 px-2 py-0.5 font-mono text-[10px] text-truth">
                        BASELINE
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-primary">
                      Certainty {Math.round(scan.certainty_score || 0)}%
                    </span>
                    {typeof scan.empirical_accuracy === "number" && scan.empirical_accuracy > 0 && (
                      <span className="font-mono text-[11px] text-truth font-semibold">
                        Verified {Math.round(scan.empirical_accuracy)}%
                      </span>
                    )}
                  </div>
                  <Link
                    to="/scans/$scanId"
                    params={{ scanId: scan.id }}
                    className="block font-heading text-base font-semibold text-foreground hover:text-primary truncate"
                  >
                    {scan.title}
                  </Link>
                  <p className="text-xs text-muted-foreground line-clamp-2">{scan.summary}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-xl font-bold">{Math.round(scan.deception_probability || 0)}%</div>
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">Lie Risk</div>
                  </div>
                  <Button variant="secondary" size="sm" asChild>
                    <Link to="/scans/$scanId" params={{ scanId: scan.id }}>
                      Inspect
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(scan.id)}
                    aria-label="Delete scan"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-deception" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
