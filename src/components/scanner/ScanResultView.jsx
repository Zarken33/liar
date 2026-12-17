import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, ExternalLink, Globe, RotateCcw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import VerdictGauge from "@/components/scanner/VerdictGauge";
import FacialBehaviorPanel from "@/components/scanner/FacialBehaviorPanel";
import StatementBreakdownPanel from "@/components/scanner/StatementBreakdownPanel";
import FrameTimelinePanel from "@/components/scanner/FrameTimelinePanel";
import IndicatorsList from "@/components/scanner/IndicatorsList";
import ShareVerdictCard from "@/components/scanner/ShareVerdictCard";

export default function ScanResultView({ scan: initialScan, onReset, showDossierLink = false }) {
  const [scan, setScan] = useState(initialScan);

  if (!scan) return null;

  const handleCopy = async () => {
    const statementsText = Array.isArray(scan.statement_breakdown)
      ? scan.statement_breakdown
          .map(
            (s) =>
              `  ${s.index}. [${String(s.verdict).toUpperCase()}] "${s.statement}" — ${s.reason} (${s.certainty}% certainty)`,
          )
          .join("\n")
      : "";

    const text = [
      `Are You A Liar? — Forensic Report`,
      `Title: ${scan.title}`,
      scan.source_url ? `Source URL: ${scan.source_url}` : "",
      `Verdict: ${String(scan.verdict || "").toUpperCase()}`,
      `Global Truth Score: ${scan.global_truth_score ?? 100 - (scan.deception_probability || 0)}%`,
      `Deception Probability: ${scan.deception_probability}%`,
      `Analysis Certainty: ${scan.certainty_score}%`,
      `Summary: ${scan.summary}`,
      scan.facial_behavior?.overall_behavioral_verdict
        ? `Facial & Behavioral Verdict: ${scan.facial_behavior.overall_behavioral_verdict}`
        : "",
      statementsText ? `Statement Breakdown:\n${statementsText}` : "",
      `Lip-Reading Notes: ${scan.lip_reading_notes}`,
    ]
      .filter(Boolean)
      .join("\n");
    await navigator.clipboard.writeText(text);
    toast.success("Forensic report copied to clipboard");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
            {scan.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase text-muted-foreground">
            <span>MODALITY: {scan.modality}</span>
            <span>· REPORT ID: {String(scan.id || "").slice(0, 10)}</span>
            {scan.baseline_used ? <span>· BASELINE {scan.baseline_pitch_hz}Hz</span> : null}
            {scan.source_url && (
              <a
                href={scan.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] text-primary hover:bg-primary/20 normal-case"
              >
                <Globe className="h-3 w-3" />
                {(scan.source_platform || "link").toUpperCase()} {scan.source_author ? `· ${scan.source_author}` : ""}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ShareVerdictCard scan={scan} />
          <Button variant="secondary" size="sm" onClick={handleCopy}>
            <Copy className="mr-1.5 h-3.5 w-3.5" />
            Copy
          </Button>
          {showDossierLink && scan.id && (
            <Button variant="outline" size="sm" asChild>
              <Link to="/scans/$scanId" params={{ scanId: scan.id }}>
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Dossier
              </Link>
            </Button>
          )}
          {onReset && (
            <Button size="sm" onClick={onReset}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              New Scan
            </Button>
          )}
        </div>
      </div>

      <VerdictGauge scan={scan} />
      <FacialBehaviorPanel scan={scan} />
      <StatementBreakdownPanel
        scanId={scan.id}
        statements={scan.statement_breakdown || []}
        globalTruthScore={scan.global_truth_score}
        empiricalAccuracy={scan.empirical_accuracy}
        onScanUpdated={(updated) => setScan(updated)}
      />
      <FrameTimelinePanel frames={scan.frame_timeline || []} />
      <IndicatorsList scan={scan} />

      <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-secondary/40 p-3.5 text-xs text-muted-foreground">
        <ShieldAlert className="h-4 w-4 shrink-0 text-caution mt-0.5" />
        <p>
          Probabilistic AI behavioral &amp; fact-check assessment for investigative insight and entertainment.
          Micro-expressions, lip tension, and vocal stress can also reflect fatigue or anxiety and are not
          legally admissible polygraph proof.
        </p>
      </div>
    </div>
  );
}
