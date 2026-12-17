import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AudioLines, CheckCircle2, Eye, Globe, ListChecks, ShieldCheck, Target, UserCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { submitScanFeedback } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

const VERDICT_META = {
  true: {
    label: "TRUE",
    badge: "border-truth/45 bg-truth/15 text-truth",
    border: "border-truth/35",
    icon: CheckCircle2,
  },
  false: {
    label: "FALSE",
    badge: "border-deception/45 bg-deception/15 text-deception",
    border: "border-deception/40",
    icon: XCircle,
  },
};

const EVIDENCE_META = {
  acoustic_check: { label: "Voice Acoustic", icon: AudioLines },
  visual_check: { label: "Visual Check", icon: Eye },
  fact_check: { label: "Web Fact Check", icon: Globe },
  context_check: { label: "Known Context", icon: UserCheck },
  behavioral: { label: "Behavioral Read", icon: ShieldCheck },
};

export default function StatementBreakdownPanel({
  scanId,
  statements = [],
  globalTruthScore,
  empiricalAccuracy,
  onScanUpdated,
}) {
  const [gradingIdx, setGradingIdx] = useState(null);
  const saveFeedback = useServerFn(submitScanFeedback);

  if (!Array.isArray(statements) || statements.length === 0) return null;

  const normalized = statements.map((s) => ({
    ...s,
    verdict: s.verdict === "true" || (s.verdict !== "false" && (s.truth_score ?? 50) >= 50) ? "true" : "false",
  }));

  const trueCount = normalized.filter((s) => s.verdict === "true").length;
  const falseCount = normalized.length - trueCount;
  const total = normalized.length;

  const computedGlobal =
    typeof globalTruthScore === "number"
      ? Math.round(globalTruthScore)
      : Math.round((trueCount / total) * 100);

  const gradedCount = normalized.filter((s) => s.user_actual === "true" || s.user_actual === "false").length;

  const handleGrade = async (statementIndex, actualTruth) => {
    if (!scanId || gradingIdx !== null) return;
    setGradingIdx(statementIndex);
    try {
      const updated = await saveFeedback({
        data: { scan_id: scanId, statement_index: statementIndex, actual_truth: actualTruth },
      });
      onScanUpdated?.(updated);
      toast.success("Feedback logged — Empirical Accuracy updated!");
    } catch {
      toast.error("Could not save feedback.");
    } finally {
      setGradingIdx(null);
    }
  };

  return (
    <div className="rounded-2xl border border-primary/35 bg-card p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-primary" />
            <h3 className="font-heading text-base sm:text-lg font-bold">
              Statement-by-Statement Verdict Breakdown
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Swipe cards on mobile or grade each call below to track real detector accuracy.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {gradedCount > 0 && typeof empiricalAccuracy === "number" && (
            <div className="rounded-xl border border-truth/40 bg-truth/10 px-3 py-1.5 text-center">
              <div className="font-mono text-[9px] uppercase text-truth/90 flex items-center gap-1 justify-center">
                <Target className="h-3 w-3" />
                Verified Accuracy
              </div>
              <div className="font-mono text-lg font-bold text-truth">{Math.round(empiricalAccuracy)}%</div>
            </div>
          )}
          <div className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-center">
            <div className="font-mono text-[9px] uppercase text-primary/90">Global Truth Score</div>
            <div className="font-mono text-lg font-bold text-primary">{computedGlobal}%</div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-4 font-mono text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-truth">
            <CheckCircle2 className="h-4 w-4" />
            {trueCount} TRUE
          </span>
          <span className="inline-flex items-center gap-1.5 text-deception">
            <XCircle className="h-4 w-4" />
            {falseCount} FALSE
          </span>
          <span className="ml-auto text-muted-foreground">{total} CLAIMS CALLED</span>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary">
          {trueCount > 0 && (
            <div className="h-full bg-truth transition-all duration-500" style={{ width: `${(trueCount / total) * 100}%` }} />
          )}
          {falseCount > 0 && (
            <div className="h-full bg-deception transition-all duration-500" style={{ width: `${(falseCount / total) * 100}%` }} />
          )}
        </div>
      </div>

      {/* Horizontal swipeable cards on mobile, clean vertical stack on desktop */}
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-1 sm:overflow-visible sm:pb-0">
        {normalized.map((item, idx) => {
          const meta = VERDICT_META[item.verdict];
          const Icon = meta.icon;
          const evMeta = EVIDENCE_META[item.evidence_type] || EVIDENCE_META.acoustic_check;
          const EvIcon = evMeta.icon;
          const stNum = Number(item.index) || idx + 1;
          const hasFeedback = item.user_actual === "true" || item.user_actual === "false";
          const hit = hasFeedback && item.user_actual === item.verdict;

          return (
            <div
              key={`${stNum}-${idx}`}
              className={cn(
                "min-w-[85vw] sm:min-w-0 snap-center rounded-xl border bg-background/70 p-4 space-y-2.5 transition-colors",
                meta.border,
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-xs font-bold text-foreground">
                    #{stNum}
                  </span>
                  <p className="font-heading text-sm sm:text-base font-semibold text-foreground leading-snug">
                    “{item.statement}”
                  </p>
                </div>

                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-0.5 font-mono text-[11px] font-bold shrink-0",
                    meta.badge,
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </span>
              </div>

              <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground sm:pl-8">
                {item.reason}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 sm:pl-8 pt-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-foreground/90">
                    <EvIcon className="h-3 w-3 text-primary" />
                    {evMeta.label}
                  </span>
                  {item.pitch_delta_hz ? (
                    <span className="rounded bg-secondary px-2 py-0.5 text-caution">
                      PITCH {item.pitch_delta_hz > 0 ? `+${item.pitch_delta_hz}` : item.pitch_delta_hz} Hz
                    </span>
                  ) : null}
                  <span>TRUTH: {Math.round(item.truth_score ?? 50)}%</span>
                  <span className="text-primary">CERTAINTY: {Math.round(item.certainty ?? 74)}%</span>
                </div>

                {scanId && (
                  <div className="flex items-center gap-1.5">
                    {hasFeedback ? (
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold",
                          hit
                            ? "border-truth/40 bg-truth/15 text-truth"
                            : "border-deception/40 bg-deception/15 text-deception",
                        )}
                      >
                        {hit ? "✓ CAUGHT IT" : "✗ MISSED"}
                      </span>
                    ) : (
                      <>
                        <span className="font-mono text-[9px] uppercase text-muted-foreground">Actually:</span>
                        <button
                          type="button"
                          disabled={gradingIdx === stNum}
                          onClick={() => handleGrade(stNum, "true")}
                          className="rounded border border-truth/40 bg-truth/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-truth hover:bg-truth/20"
                        >
                          True
                        </button>
                        <button
                          type="button"
                          disabled={gradingIdx === stNum}
                          onClick={() => handleGrade(stNum, "false")}
                          className="rounded border border-deception/40 bg-deception/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-deception hover:bg-deception/20"
                        >
                          Lie
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
