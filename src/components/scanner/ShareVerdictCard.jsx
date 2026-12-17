import { useRef, useState } from "react";
import html2canvas from "html2canvas";
import { Activity, CheckCircle2, Download, Share2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function ShareVerdictCard({ scan }) {
  const [exporting, setExporting] = useState(false);
  const cardRef = useRef(null);

  if (!scan) return null;

  const truth = Math.max(0, Math.min(100, Math.round(scan.global_truth_score ?? 100 - (scan.deception_probability || 0))));
  const lie = 100 - truth;
  const certainty = Math.round(scan.certainty_score || 0);
  const topClaims = (scan.statement_breakdown || []).slice(0, 4);

  const handleExport = async () => {
    if (!cardRef.current || exporting) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(cardRef.current, {
        backgroundColor: "#080c14",
        scale: 2,
        useCORS: true,
      });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Export failed");

      const file = new File([blob], `are-you-a-liar-verdict.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "Are You A Liar? — Verdict Card",
          text: `Global Truth Score: ${truth}% · Certainty: ${certainty}%`,
          files: [file],
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `are-you-a-liar-${String(scan.id || "verdict").slice(0, 8)}.png`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("9:16 Verdict Card downloaded!");
      }
    } catch {
      toast.error("Could not export verdict card.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="inline-flex">
      <Button type="button" variant="secondary" size="sm" onClick={handleExport} disabled={exporting}>
        {exporting ? <Download className="mr-1.5 h-3.5 w-3.5 animate-bounce" /> : <Share2 className="mr-1.5 h-3.5 w-3.5 text-primary" />}
        {exporting ? "Rendering..." : "Share 9:16 Card"}
      </Button>

      {/* Off-screen 9:16 social-ready forensic scorecard */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div
          ref={cardRef}
          className="w-[360px] min-h-[640px] bg-background text-foreground p-6 flex flex-col justify-between border border-primary/40"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                <span className="font-heading text-base font-bold">Are You A Liar?</span>
              </div>
              <span className="font-mono text-[10px] uppercase text-primary">FORENSIC VERDICT</span>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 text-center space-y-2">
              <div className="font-mono text-[11px] uppercase text-muted-foreground">GLOBAL TRUTH SCORE</div>
              <div className="font-mono text-5xl font-bold text-primary">{truth}%</div>
              <div className="flex justify-center gap-4 font-mono text-xs pt-1">
                <span className="text-truth font-bold">TRUTH {truth}%</span>
                <span className="text-deception font-bold">LIE {lie}%</span>
              </div>
              <div className="font-mono text-[11px] text-muted-foreground">
                CERTAINTY: {certainty}% {scan.baseline_used ? "· BASELINE CALIBRATED" : ""}
              </div>
            </div>

            {topClaims.length > 0 && (
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase text-muted-foreground">STATEMENT BREAKDOWN</div>
                {topClaims.map((c, idx) => (
                  <div key={idx} className="rounded-xl border border-border bg-card p-3 flex items-start justify-between gap-2">
                    <span className="text-xs font-medium leading-snug">“{c.statement}”</span>
                    {c.verdict === "true" ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-truth shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" /> TRUE
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-deception shrink-0">
                        <XCircle className="h-3.5 w-3.5" /> FALSE
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
            <span>BIOMETRIC DECEPTION LAB</span>
            <span>{String(scan.modality || "SCAN").toUpperCase()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
