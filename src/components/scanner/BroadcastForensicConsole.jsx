import { useEffect, useRef } from "react";
import { Radio, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

function SignalRow({ label, value, accentClass }) {
  const pct = Math.max(4, Math.min(100, Math.round(value || 0)));
  return (
    <div className="grid grid-cols-[118px_1fr_32px] items-center gap-3 text-xs">
      <span className="text-muted-foreground font-medium truncate">{label}</span>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/90">
        <div
          className={cn("h-full rounded-full transition-all duration-300", accentClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-[10px] text-muted-foreground text-right">{pct}%</span>
    </div>
  );
}

// Broadcast-style dual oscilloscope: vertical symmetric VOICE waveform + smooth P(LIE) curve
function VoiceAndLieOscilloscope({ voiceBars = [], lieTrace = [], isDeceptive = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(rect.width * dpr));
    const H = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    // Subtle baseline grid line
    const midY = H * 0.56;
    ctx.strokeStyle = "rgba(125, 211, 252, 0.14)";
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(W, midY);
    ctx.stroke();

    // 1. Symmetric vertical VOICE bars (right-aligned flowing left like broadcast audio monitor)
    const bars = voiceBars.length ? voiceBars : Array(44).fill(8);
    const barCount = bars.length;
    const barAreaStart = W * 0.22;
    const barStep = (W - barAreaStart - 8 * dpr) / Math.max(1, barCount);

    ctx.fillStyle = "rgba(125, 211, 252, 0.58)";
    for (let i = 0; i < barCount; i++) {
      const amp = Math.max(2, (bars[i] / 100) * (H * 0.34));
      const x = barAreaStart + i * barStep;
      const bw = Math.max(1.5 * dpr, barStep * 0.45);
      ctx.fillRect(x, midY - amp, bw, amp * 2);
    }

    // 2. Smooth P(LIE) probability curve overlay
    if (lieTrace.length > 1) {
      ctx.beginPath();
      lieTrace.forEach((val, idx) => {
        const x = barAreaStart + (idx / Math.max(1, lieTrace.length - 1)) * (W - barAreaStart - 8 * dpr);
        const y = H - 6 * dpr - (Math.max(4, Math.min(96, val)) / 100) * (H - 18 * dpr);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = isDeceptive ? "rgba(248, 113, 113, 0.95)" : "rgba(103, 232, 249, 0.95)";
      ctx.lineWidth = 2 * dpr;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  }, [voiceBars, lieTrace, isDeceptive]);

  return (
    <div className="rounded-xl border border-border/80 bg-background/85 p-2.5 space-y-1">
      <div className="flex items-center justify-between font-mono text-[10px] tracking-wider">
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground">VOICE</span>
          <span className={isDeceptive ? "text-deception font-semibold" : "text-primary font-semibold"}>
            P(LIE)
          </span>
        </div>
        <span className="text-[9px] text-muted-foreground uppercase">REAL-TIME STREAM</span>
      </div>
      <canvas ref={canvasRef} className="h-14 w-full block" />
    </div>
  );
}

export default function BroadcastForensicConsole({
  videoRef,
  mocapCanvasRef,
  head3DCanvasRef,
  videoSrc,
  videoMuted = true,
  videoControls = false,
  onVideoPlay,
  onVideoPause,
  onVideoEnded,
  liveBadge = "LIVE",
  subjectLabel = "Live Camera Subject",
  statusLabel = "ANALYSING LIVE...",
  aiPulsing = false,
  deceptionProbability = 29,
  certaintyScore = 76,
  activeClaim = "",
  subtitleText = "",
  signals = {
    voice: 32,
    gaze: 28,
    microExpression: 40,
    lipTension: 36,
  },
  voiceBars = [],
  lieTrace = [],
  fps = 30,
  footerLeft = "MEASURING VOICE, GAZE & MICRO-EXPRESSION",
}) {
  const lie = Math.max(1, Math.min(99, Math.round(deceptionProbability || 0)));
  const certainty = Math.max(0, Math.min(100, Math.round(certaintyScore || 0)));
  const isDeceptive = lie >= 60;
  const isTruthful = lie <= 40;

  const accentBar = isDeceptive ? "bg-deception" : isTruthful ? "bg-primary" : "bg-caution";
  const accentText = isDeceptive ? "text-deception" : isTruthful ? "text-primary" : "text-caution";

  return (
    <div className="overflow-hidden rounded-2xl border border-primary/35 bg-background shadow-2xl">
      {/* Top Broadcast Console Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-card px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-foreground">
            <Radio className={cn("h-3.5 w-3.5", isDeceptive ? "text-deception animate-ping" : "text-primary animate-pulse")} />
            {liveBadge}
          </span>
          <span className="truncate text-muted-foreground font-medium">{subjectLabel}</span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Are You A Liar?
          </span>
          <span className="hidden sm:inline text-caution/90">video + voice &gt; deception analysis</span>
        </div>
      </div>

      {/* Split-Screen Forensic Stage (50/50 Desktop, Stacked Mobile) */}
      <div className="grid lg:grid-cols-2">
        {/* LEFT: Live Video + 75-Landmark Face Mesh + Broadcast Subtitles */}
        <div className="relative bg-black flex items-center justify-center border-b lg:border-b-0 lg:border-r border-border/60 overflow-hidden">
          <video
            ref={videoRef}
            src={videoSrc || undefined}
            muted={videoMuted}
            controls={videoControls}
            playsInline
            onPlay={onVideoPlay}
            onPause={onVideoPause}
            onEnded={onVideoEnded}
            className="aspect-[4/3] sm:aspect-video lg:aspect-auto lg:h-full lg:min-h-[380px] w-full object-cover"
          />

          {/* 75-Landmark Real-Time Face Overlay Canvas */}
          <canvas
            ref={mocapCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Broadcast Subtitle Caption Bar */}
          {(subtitleText || activeClaim) && (
            <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
              <div className="max-w-[92%] rounded-md bg-black/80 px-3 py-1.5 text-center text-xs sm:text-sm font-medium text-white shadow-lg backdrop-blur-sm line-clamp-2">
                {subtitleText || activeClaim}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Deep Telemetry Console (Deception %, 3D Wireframe Face, Claim, Signals, Voice/P(LIE) Oscilloscope) */}
        <div className="bg-gradient-to-br from-background via-card/90 to-background p-4 sm:p-5 flex flex-col justify-between gap-4">
          {/* Upper Grid: Deception Box + Claim + Signals on Left | 3D Wireframe Head on Right */}
          <div className="grid gap-4 sm:grid-cols-[1.15fr_0.95fr] items-start">
            <div className="space-y-4">
              {/* Deception Probability Card */}
              <div
                className={cn(
                  "rounded-xl border bg-card/90 p-3.5 space-y-2 shadow-inner",
                  isDeceptive ? "border-deception/60" : "border-primary/45",
                )}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                  <span className={cn("font-semibold", accentText)}>
                    {aiPulsing ? "AI CALIBRATING..." : statusLabel}
                  </span>
                  <span className="text-muted-foreground">CERT {certainty}%</span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                    {lie}%
                  </span>
                  <span className="text-xs text-muted-foreground">deception probability</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("h-full rounded-full transition-all duration-300", accentBar)}
                    style={{ width: `${lie}%` }}
                  />
                </div>
              </div>

              {/* Active Claim Readout */}
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  CLAIM
                </div>
                <p className="text-xs sm:text-sm font-semibold leading-snug text-foreground">
                  “{activeClaim || "Speak live or enter a claim to evaluate truth vs. deception in real time."}”
                </p>
              </div>

              {/* Live Signal Bars */}
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  SIGNALS
                </div>
                <SignalRow label="Voice" value={signals.voice} accentClass={accentBar} />
                <SignalRow label="Gaze" value={signals.gaze} accentClass={accentBar} />
                <SignalRow label="Micro-expression" value={signals.microExpression} accentClass={accentBar} />
                <SignalRow label="Lip tension" value={signals.lipTension} accentClass={accentBar} />
              </div>
            </div>

            {/* Real-Time 3D Rotating Wireframe Head Hologram */}
            <div className="flex flex-col items-center justify-center">
              <div className="relative h-48 w-48 sm:h-56 sm:w-56">
                <canvas ref={head3DCanvasRef} className="h-full w-full block" />
                <div className="pointer-events-none absolute bottom-1 inset-x-0 text-center font-mono text-[9px] uppercase tracking-widest text-primary/70">
                  3D FACIAL MESH SYNC
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Dual-Track VOICE + P(LIE) Oscilloscope */}
          <VoiceAndLieOscilloscope
            voiceBars={voiceBars}
            lieTrace={lieTrace}
            isDeceptive={isDeceptive}
          />

          {/* Broadcast Telemetry Footer */}
          <div className="flex items-center justify-between border-t border-border/50 pt-2.5 font-mono text-[10px] text-muted-foreground">
            <span className="truncate">{footerLeft}</span>
            <span className="shrink-0 text-primary/90">75 landmarks · {fps} fps</span>
          </div>
        </div>
      </div>
    </div>
  );
}
