import { useRef } from "react";
import { Activity, Eye, Film, Loader2, Mic, ScanFace, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DEPTH_BADGE = {
  full_video_frames: {
    label: "FULL FRAME-BY-FRAME VIDEO + LIP + VOICE",
    cls: "border-truth/40 bg-truth/15 text-truth",
  },
  single_frame_vision: {
    label: "FACIAL VISION + MICRO-EXPRESSION",
    cls: "border-primary/40 bg-primary/15 text-primary",
  },
  cover_frame_vision: {
    label: "COVER FRAME VISION + DELIVERY BEHAVIOR",
    cls: "border-primary/40 bg-primary/15 text-primary",
  },
  voice_only: {
    label: "VOCAL ACOUSTICS & DELIVERY BEHAVIOR",
    cls: "border-caution/40 bg-caution/15 text-caution",
  },
  rhetorical_only: {
    label: "RHETORICAL & DELIVERY BEHAVIOR",
    cls: "border-caution/40 bg-caution/15 text-caution",
  },
};

function PillarCard({ icon: Icon, title, score, observation, showScore = true }) {
  const pct = Math.max(0, Math.min(100, Math.round(score || 0)));
  const tone =
    pct >= 60
      ? { bar: "bg-deception", text: "text-deception", tag: "HIGH STRESS" }
      : pct <= 38
        ? { bar: "bg-truth", text: "text-truth", tag: "CALM / ALIGNED" }
        : { bar: "bg-caution", text: "text-caution", tag: "ELEVATED" };

  return (
    <div className="rounded-xl border border-border/80 bg-background/70 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary shrink-0" />
          <h4 className="font-heading text-sm font-semibold text-foreground">{title}</h4>
        </div>
        {showScore && pct > 0 && (
          <span className={cn("font-mono text-[10px] font-bold", tone.text)}>
            {pct}% · {tone.tag}
          </span>
        )}
      </div>

      {showScore && pct > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div className={cn("h-full rounded-full transition-all duration-500", tone.bar)} style={{ width: `${pct}%` }} />
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">{observation}</p>
    </div>
  );
}

export default function FacialBehaviorPanel({ scan, onUpgradeVideoFile, upgrading = false }) {
  const fileInputRef = useRef(null);
  if (!scan) return null;

  const fb = scan.facial_behavior || {};
  const hasVisualScores =
    (scan.lip_reading_score || 0) > 0 || (scan.micro_expression_score || 0) > 0 || (scan.gaze_score || 0) > 0;

  const depthKey =
    fb.analysis_depth ||
    (scan.modality === "video" && (scan.frame_count || 0) > 1
      ? "full_video_frames"
      : hasVisualScores
        ? scan.modality === "url"
          ? "cover_frame_vision"
          : "single_frame_vision"
        : "voice_only");

  const depthMeta = DEPTH_BADGE[depthKey] || DEPTH_BADGE.cover_frame_vision;
  const canUpgradeToFullVideo = Boolean(onUpgradeVideoFile && depthKey !== "full_video_frames");

  return (
    <div className="rounded-2xl border border-primary/35 bg-card p-5 sm:p-6 space-y-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <ScanFace className="h-5 w-5 text-primary" />
            <h3 className="font-heading text-base sm:text-lg font-bold">
              Facial &amp; Behavioral Analysis
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Lip reading, FACS micro-expressions, eye/gaze telemetry, and vocal/posture behavior combined.
          </p>
        </div>

        <span className={cn("rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold", depthMeta.cls)}>
          {depthMeta.label}
        </span>
      </div>

      {fb.overall_behavioral_verdict && (
        <div className="rounded-xl border border-border/70 bg-secondary/40 px-4 py-3 text-xs sm:text-sm text-foreground/95 leading-relaxed flex items-start gap-2.5">
          <Activity className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <span>{fb.overall_behavioral_verdict}</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <PillarCard
          icon={Sparkles}
          title="Lip Reading & Oral Cues"
          score={scan.lip_reading_score}
          showScore={hasVisualScores}
          observation={
            fb.lip_reading_observation ||
            scan.lip_reading_notes ||
            "Evaluated lip compression, pursed lips, asymmetric corner pull, and speech-lip alignment."
          }
        />
        <PillarCard
          icon={ScanFace}
          title="Facial Micro-Expressions (FACS)"
          score={scan.micro_expression_score}
          showScore={hasVisualScores}
          observation={
            fb.micro_expression_observation ||
            "Inspected brow furrowing, nostril flare, facial symmetry, and emotional leakage."
          }
        />
        <PillarCard
          icon={Eye}
          title="Eyes & Gaze Behavior"
          score={scan.gaze_score}
          showScore={hasVisualScores}
          observation={
            fb.gaze_observation ||
            "Evaluated eye contact intensity, eyelid tension, blink shifts, and gaze stability."
          }
        />
        <PillarCard
          icon={Mic}
          title="Posture, Vocal & Delivery Behavior"
          score={scan.vocal_score}
          showScore
          observation={
            fb.body_and_voice_observation ||
            "Evaluated speaking cadence, pitch dynamics, body framing, and persuasive/evasive delivery."
          }
        />
      </div>

      {canUpgradeToFullVideo && (
        <div className="rounded-xl border border-dashed border-primary/45 bg-primary/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpgradeVideoFile(f);
            }}
          />
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 font-heading text-xs sm:text-sm font-semibold text-foreground">
              <Film className="h-4 w-4 text-primary shrink-0" />
              <span>Want Full Frame-by-Frame Lip Reading + Voice Pitch on This Reel?</span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Social platforms block raw MP4 downloads. Drop a quick screen recording or saved clip to fuse 5 chronological lip frames + raw voice acoustics with these fact checks.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={upgrading}
            className="shrink-0"
          >
            {upgrading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Extracting Lip Frames...
              </>
            ) : (
              <>
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Add Video / Screen Recording
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
