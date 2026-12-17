import { FileAudio, Fingerprint, Info, MessageSquareQuote, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const SEVERITY_BADGE = {
  high: "border-deception/40 bg-deception/15 text-deception",
  medium: "border-caution/40 bg-caution/15 text-caution",
  low: "border-truth/40 bg-truth/15 text-truth",
};

export default function IndicatorsList({ scan }) {
  const indicators = Array.isArray(scan.key_indicators) ? scan.key_indicators : [];
  const quality = scan.quality_factors || {};

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-5 w-5 text-primary" />
          <h3 className="font-heading text-base font-semibold">Detected Behavioral Signals</h3>
        </div>

        {indicators.length === 0 ? (
          <p className="text-sm text-muted-foreground">No acute behavioral anomalies flagged.</p>
        ) : (
          <div className="space-y-3">
            {indicators.map((item, idx) => (
              <div
                key={`${item.signal}-${idx}`}
                className="rounded-xl border border-border/80 bg-background/60 p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-sm text-foreground">{item.signal}</span>
                  <div className="flex items-center gap-1.5">
                    {item.timestamp && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {item.timestamp}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 font-mono text-[10px] uppercase font-semibold",
                        SEVERITY_BADGE[item.severity] || SEVERITY_BADGE.medium,
                      )}
                    >
                      {item.severity || "medium"}
                    </span>
                  </div>
                </div>
                <div className="font-mono text-[11px] uppercase tracking-wide text-primary/90">
                  {item.category}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{item.explanation}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-5">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h3 className="font-heading text-base font-semibold">Lip-Reading & Oral Analysis</h3>
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">
            {scan.lip_reading_notes || "No visual lip data captured in this session."}
          </p>
        </div>

        {scan.transcript && (
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileAudio className="h-5 w-5 text-primary" />
              <h3 className="font-heading text-base font-semibold">Speech Transcript</h3>
            </div>
            <blockquote className="rounded-xl border border-border/70 bg-background/70 p-3.5 text-sm italic leading-relaxed text-foreground/90">
              “{scan.transcript}”
            </blockquote>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            <h3 className="font-heading text-base font-semibold">Certainty Calibration Factors</h3>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {[
              ["Lighting", quality.lighting],
              ["Face Visibility", quality.face_visibility],
              ["Lip Clarity", quality.lip_clarity],
              ["Audio Clarity", quality.audio_clarity],
            ].map(([label, val]) => (
              <div key={label} className="rounded-lg border border-border/70 bg-background/60 p-2.5">
                <div className="font-mono text-[10px] uppercase text-muted-foreground">{label}</div>
                <div className="mt-0.5 font-medium text-foreground">{val || "Standard"}</div>
              </div>
            ))}
          </div>
          {scan.subject_claim && (
            <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-secondary/40 p-3 text-xs">
              <MessageSquareQuote className="h-4 w-4 shrink-0 text-primary mt-0.5" />
              <div>
                <span className="font-semibold text-foreground">Tested Statement: </span>
                <span className="text-muted-foreground">{scan.subject_claim}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
