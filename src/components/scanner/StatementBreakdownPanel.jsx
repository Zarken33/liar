import { AudioLines, CheckCircle2, Eye, Globe, ListChecks, ShieldCheck, UserCheck, XCircle } from "lucide-react";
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
  acoustic_check: { label: "Voice Acoustic Check", icon: AudioLines },
  visual_check: { label: "Visual Check", icon: Eye },
  fact_check: { label: "Web Fact Check", icon: Globe },
  context_check: { label: "Known Context", icon: UserCheck },
  behavioral: { label: "Behavioral Read", icon: ShieldCheck },
};

export default function StatementBreakdownPanel({ statements = [], globalTruthScore }) {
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
            Decisive TRUE or FALSE assessment for every claim using voice acoustics, visuals, facts, and delivery cues.
          </p>
        </div>

        <div className="rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-center">
          <div className="font-mono text-[10px] uppercase text-primary/90">Global Truth Score</div>
          <div className="font-mono text-xl font-bold text-primary">{computedGlobal}%</div>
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

      <div className="space-y-3">
        {normalized.map((item, idx) => {
          const meta = VERDICT_META[item.verdict];
          const Icon = meta.icon;
          const evMeta = EVIDENCE_META[item.evidence_type] || EVIDENCE_META.acoustic_check;
          const EvIcon = evMeta.icon;

          return (
            <div
              key={`${item.index}-${idx}`}
              className={cn("rounded-xl border bg-background/70 p-4 space-y-2 transition-colors", meta.border)}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-xs font-bold text-foreground">
                    #{item.index || idx + 1}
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

              <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground pl-8">
                {item.reason}
              </p>

              <div className="flex flex-wrap items-center gap-3 pl-8 pt-1 font-mono text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-foreground/90">
                  <EvIcon className="h-3 w-3 text-primary" />
                  {evMeta.label}
                </span>
                <span>TRUTH ODDS: {Math.round(item.truth_score ?? 50)}%</span>
                <span className="text-primary">CERTAINTY: {Math.round(item.certainty ?? 72)}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
