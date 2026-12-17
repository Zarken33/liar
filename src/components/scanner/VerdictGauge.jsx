import { AlertTriangle, CheckCircle2, HelpCircle, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const VERDICT_CONFIG = {
  deceptive: {
    label: "DECEPTION DETECTED",
    badgeClass: "border-deception/40 bg-deception/15 text-deception",
    strokeClass: "stroke-deception",
    textClass: "text-deception",
    icon: AlertTriangle,
  },
  inconclusive: {
    label: "MIXED / PARTIAL TRUTH",
    badgeClass: "border-caution/40 bg-caution/15 text-caution",
    strokeClass: "stroke-caution",
    textClass: "text-caution",
    icon: HelpCircle,
  },
  truthful: {
    label: "LIKELY TRUTHFUL",
    badgeClass: "border-truth/40 bg-truth/15 text-truth",
    strokeClass: "stroke-truth",
    textClass: "text-truth",
    icon: CheckCircle2,
  },
};

function MetricBar({ label, value }) {
  const score = Math.max(0, Math.min(100, Math.round(value || 0)));
  const barColor = score >= 58 ? "bg-deception" : score <= 42 ? "bg-truth" : "bg-caution";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono font-semibold text-foreground">{score}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={cn("h-full rounded-full transition-all duration-700", barColor)}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

export default function VerdictGauge({ scan }) {
  const cfg = VERDICT_CONFIG[scan.verdict] || VERDICT_CONFIG.inconclusive;
  const Icon = cfg.icon;
  const deception = Math.max(0, Math.min(100, Math.round(scan.deception_probability || 0)));
  const truth = 100 - deception;
  const certainty = Math.max(0, Math.min(100, Math.round(scan.certainty_score || 0)));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (deception / 100) * circumference;

  const hasVisualScores =
    (scan.lip_reading_score || 0) > 0 || (scan.micro_expression_score || 0) > 0 || (scan.gaze_score || 0) > 0;
  const isVoiceOnly = scan.modality === "voice" && !hasVisualScores;
  const isUrlNoVision = scan.modality === "url" && !hasVisualScores;

  const metrics = isUrlNoVision
    ? [
        { label: "Rhetorical & Hype Manipulation Risk", value: scan.vocal_score },
        { label: "Statement Falsehood Ratio", value: deception },
      ]
    : isVoiceOnly
      ? [
          { label: "Vocal & Acoustic Deception Stress", value: scan.vocal_score },
          { label: "Statement Falsehood Ratio", value: deception },
        ]
      : [
          { label: "Lip-Reading & Oral Cues", value: scan.lip_reading_score },
          { label: "Micro-Expression Stress", value: scan.micro_expression_score },
          { label: "Ocular & Gaze Tension", value: scan.gaze_score },
          { label: "Vocal & Delivery Behavior", value: scan.vocal_score },
        ];

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-semibold", cfg.badgeClass)}>
          <Icon className="h-4 w-4" />
          <span>{cfg.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="rounded-full border border-border bg-secondary/70 px-3 py-1 font-mono text-xs">
            <span className="text-truth font-semibold">{truth}% TRUTH</span>
            <span className="mx-1.5 text-muted-foreground">/</span>
            <span className="text-deception font-semibold">{deception}% LIE</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-xs text-primary">
            <ShieldCheck className="h-4 w-4" />
            <span>CERTAINTY: {certainty}%</span>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[200px_1fr] md:items-center">
        <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
          <svg className="h-40 w-40 -rotate-90" viewBox="0 0 140 140">
            <circle cx="70" cy="70" r={radius} fill="none" className="stroke-secondary" strokeWidth="12" />
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              className={cn("transition-all duration-700", cfg.strokeClass)}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={cn("font-mono text-3xl font-bold", cfg.textClass)}>{deception}%</span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Lie Probability
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-foreground/90">{scan.summary}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {metrics.map((m) => (
              <MetricBar key={m.label} label={m.label} value={m.value} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
