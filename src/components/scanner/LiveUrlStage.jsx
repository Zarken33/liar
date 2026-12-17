import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Pause,
  Play,
  Radio,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { createMocapTracker } from "@/lib/mocap-renderer";
import { formatOddsRatio } from "@/lib/live-biometrics";
import { Button } from "@/components/ui/button";
import LiveBiometricHud from "@/components/scanner/LiveBiometricHud";
import { cn } from "@/lib/utils";

export default function LiveUrlStage({ meta, scan, analyzing, stageText, onOpenFullReport }) {
  const [activeClaimIdx, setActiveClaimIdx] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [mocapMetrics, setMocapMetrics] = useState({ lipMotion: 22, ocularMotion: 14, lipAsymmetry: 18 });

  const directVideoRef = useRef(null);
  const mocapCanvasRef = useRef(null);
  const trackerRef = useRef(null);
  const rafRef = useRef(null);

  const statements = scan?.statement_breakdown || [];
  const activeClaim = statements[activeClaimIdx] || null;

  // Step through claims live on screen alongside the playing embed/video
  useEffect(() => {
    if (!scan || statements.length === 0 || !autoAdvance) return;
    const timer = setInterval(() => {
      setActiveClaimIdx((prev) => (prev + 1) % statements.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [scan, statements.length, autoAdvance]);

  // Real-time 68-point mocap overlay when URL is a direct MP4/WebM stream
  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!meta?.direct_video_url || !isVideoPlaying || !directVideoRef.current) return;
    if (!trackerRef.current) trackerRef.current = createMocapTracker();

    let lastUi = 0;
    const loop = (now) => {
      const vid = directVideoRef.current;
      const tracker = trackerRef.current;
      if (!vid || vid.paused || vid.ended || !tracker) return;
      const sample = tracker.updateFromVideo(vid);
      tracker.drawMesh(mocapCanvasRef.current, scan?.deception_probability ?? 45, true);
      if (sample && now - lastUi > 150) {
        lastUi = now;
        setMocapMetrics({
          lipMotion: sample.lipMotion,
          ocularMotion: sample.ocularMotion,
          lipAsymmetry: sample.lipAsymmetry,
        });
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [meta?.direct_video_url, isVideoPlaying, scan?.deception_probability]);

  // Compute live dynamic odds based on the currently highlighted claim (or overall scan)
  const liveLie = activeClaim
    ? Math.max(4, Math.min(96, 100 - Math.round(activeClaim.truth_score ?? 50)))
    : Math.round(scan?.deception_probability ?? 48);
  const liveTruth = 100 - liveLie;
  const liveCertainty = Math.round(activeClaim?.certainty ?? scan?.certainty_score ?? 0);
  const odds = formatOddsRatio(liveLie);

  const chartData = statements.map((s, idx) => ({
    label: `#${s.index || idx + 1}`,
    lie: Math.max(0, Math.min(100, 100 - Math.round(s.truth_score ?? 50))),
    truth: Math.round(s.truth_score ?? 50),
  }));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.05fr_1.15fr] items-start">
        {/* Left: Live Video / Embed Player */}
        <div className="rounded-2xl border border-primary/40 bg-black overflow-hidden shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-card/95 px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 border border-primary/40 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary shrink-0">
                <Radio className="h-3 w-3 animate-pulse" />
                {meta?.platform || "WEB"}
              </span>
              <span className="truncate text-xs font-medium text-foreground">
                {meta?.author || "Web Video"}
              </span>
            </div>
            {meta?.source_url && (
              <a
                href={meta.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-primary shrink-0"
              >
                Source <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {meta?.direct_video_url ? (
            <div className="relative bg-black">
              <video
                ref={directVideoRef}
                src={meta.direct_video_url}
                controls
                playsInline
                crossOrigin="anonymous"
                onPlay={() => setIsVideoPlaying(true)}
                onPause={() => setIsVideoPlaying(false)}
                onEnded={() => setIsVideoPlaying(false)}
                className="aspect-video w-full object-contain"
              />
              <LiveBiometricHud
                mocapCanvasRef={mocapCanvasRef}
                active={isVideoPlaying}
                isLiveCamera={false}
                lieProbability={liveLie}
                certaintyScore={liveCertainty || 76}
                lipMotion={mocapMetrics.lipMotion}
                ocularMotion={mocapMetrics.ocularMotion}
                lipAsymmetry={mocapMetrics.lipAsymmetry}
                situationLabel={liveLie >= 60 ? "DECEPTION ALERT" : liveLie <= 40 ? "TRUTH SIGNAL" : "STRESS SPIKE"}
                lipCue={activeClaim ? `#${activeClaim.index}: ${activeClaim.statement}` : "Monitoring live video stream..."}
              />
            </div>
          ) : meta?.embed_url ? (
            <div className="relative w-full bg-black">
              <iframe
                src={meta.embed_url}
                title={meta.title || "Embedded Video"}
                className={cn(
                  "w-full border-0 bg-black",
                  meta.platform === "instagram" || meta.platform === "tiktok" ? "h-[520px]" : "aspect-video",
                )}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="p-8 text-center space-y-2 bg-card/60">
              <p className="text-sm font-medium text-foreground">{meta?.title}</p>
              <p className="text-xs text-muted-foreground">
                This host does not provide an inline embed. Live forensic analysis is running from extracted metadata &amp; claims.
              </p>
            </div>
          )}
        </div>

        {/* Right: Live Synchronized Forensic HUD & Real-Time Claim Breakdown */}
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <h3 className="font-heading text-sm sm:text-base font-bold">Live On-Screen Analysis</h3>
            </div>
            {scan ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAutoAdvance((v) => !v)}
                  className="h-7 px-2 font-mono text-[10px]"
                >
                  {autoAdvance ? <Pause className="mr-1 h-3 w-3" /> : <Play className="mr-1 h-3 w-3" />}
                  {autoAdvance ? "Auto-Step" : "Paused"}
                </Button>
                <Button type="button" size="sm" onClick={onOpenFullReport} className="h-7 px-2.5 text-xs">
                  <FileText className="mr-1 h-3.5 w-3.5" />
                  Full Report
                </Button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-primary">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                LIVE SCANNING
              </span>
            )}
          </div>

          {analyzing && !scan ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/10 text-primary">
                <Loader2 className="h-7 w-7 animate-spin" />
              </div>
              <div className="space-y-1">
                <div className="font-mono text-xs font-bold uppercase text-primary">
                  FACT-CHECKING CLAIMS LIVE
                </div>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">{stageText}</p>
              </div>
              {meta?.caption && (
                <div className="rounded-xl border border-border/70 bg-background/70 p-3 text-left max-h-36 overflow-y-auto">
                  <div className="font-mono text-[10px] uppercase text-primary mb-1">
                    EXTRACTED VIDEO CLAIMS ({meta.caption.length} chars)
                  </div>
                  <p className="text-xs text-muted-foreground whitespace-pre-line">{meta.caption}</p>
                </div>
              )}
            </div>
          ) : scan ? (
            <>
              {/* Live Truth vs Lie Split Bar + Certainty */}
              <div className="rounded-xl border border-border/80 bg-background/75 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold">
                  <span className="text-truth">TRUTH {liveTruth}%</span>
                  <span className="text-muted-foreground">
                    ODDS {odds.ratioText} ({odds.favored})
                  </span>
                  <span className="text-deception">LIE {liveLie}%</span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div className="h-full bg-truth transition-all duration-500" style={{ width: `${liveTruth}%` }} />
                  <div className="h-full bg-deception transition-all duration-500" style={{ width: `${liveLie}%` }} />
                </div>
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-muted-foreground">
                    GLOBAL TRUTH: <strong className="text-foreground">{Math.round(scan.global_truth_score ?? 50)}%</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-primary font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    CERTAINTY {liveCertainty}%
                  </span>
                </div>
              </div>

              {/* Active Highlighted Live Claim Banner */}
              {activeClaim && (
                <div
                  className={cn(
                    "rounded-xl border p-4 space-y-2 transition-all duration-300",
                    activeClaim.verdict === "true"
                      ? "border-truth/50 bg-truth/10"
                      : "border-deception/50 bg-deception/10",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase font-bold text-muted-foreground">
                      LIVE CLAIM #{activeClaim.index || activeClaimIdx + 1} OF {statements.length}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold",
                        activeClaim.verdict === "true"
                          ? "border-truth/50 bg-truth/20 text-truth"
                          : "border-deception/50 bg-deception/20 text-deception",
                      )}
                    >
                      {activeClaim.verdict === "true" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {activeClaim.verdict === "true" ? "TRUE" : "FALSE"} · {Math.round(activeClaim.certainty ?? 80)}%
                    </span>
                  </div>
                  <p className="font-heading text-sm font-bold text-foreground">“{activeClaim.statement}”</p>
                  <p className="text-xs leading-relaxed text-foreground/85">{activeClaim.reason}</p>
                </div>
              )}

              {/* Clickable Claim Pills */}
              {statements.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {statements.map((st, idx) => {
                    const isTrue = st.verdict === "true";
                    const selected = idx === activeClaimIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setAutoAdvance(false);
                          setActiveClaimIdx(idx);
                        }}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition-all",
                          selected ? "ring-2 ring-primary/50" : "opacity-80 hover:opacity-100",
                          isTrue
                            ? "border-truth/40 bg-truth/15 text-truth"
                            : "border-deception/40 bg-deception/15 text-deception",
                        )}
                      >
                        #{st.index || idx + 1} {isTrue ? "TRUE" : "FALSE"}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Live Claim-by-Claim Deception Risk Curve */}
              {chartData.length > 1 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                    <span>CLAIM-BY-CLAIM LIE RISK CURVE</span>
                    <span className="text-deception">● LIE RISK %</span>
                  </div>
                  <div className="h-32 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                        <defs>
                          <linearGradient id="urlLieFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="hsl(0, 84%, 60%)" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="hsl(0, 84%, 60%)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 22%, 18%)" />
                        <XAxis dataKey="label" stroke="hsl(215, 18%, 62%)" fontSize={10} />
                        <YAxis domain={[0, 100]} stroke="hsl(215, 18%, 62%)" fontSize={10} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "hsl(222, 30%, 9%)",
                            borderColor: "hsl(220, 22%, 18%)",
                            borderRadius: "0.75rem",
                            fontSize: "11px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="lie"
                          name="Lie Risk %"
                          stroke="hsl(0, 84%, 60%)"
                          strokeWidth={2}
                          fill="url(#urlLieFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Top Red Flag / Manipulation Signal */}
              {scan.key_indicators?.length > 0 && (
                <div className="rounded-xl border border-caution/30 bg-caution/5 p-3 flex items-start gap-2 text-xs">
                  <AlertTriangle className="h-4 w-4 text-caution shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-foreground">{scan.key_indicators[0].signal}: </span>
                    <span className="text-muted-foreground">{scan.key_indicators[0].explanation}</span>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
