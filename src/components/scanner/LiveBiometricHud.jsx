import { Activity, AlertTriangle, CheckCircle2, Radio, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatOddsRatio } from "@/lib/live-biometrics";

export default function LiveBiometricHud({
  active = true,
  isLiveCamera = false,
  lieProbability = 32,
  certaintyScore = 72,
  lipMotion = 20,
  ocularMotion = 15,
  lipAsymmetry = 18,
  situationLabel = "CALM BASELINE",
  lipCue = "Tracking lip contour & oral micro-tension...",
  aiPulsing = false,
}) {
  const lie = Math.max(1, Math.min(99, Math.round(lieProbability)));
  const truth = 100 - lie;
  const certainty = Math.max(0, Math.min(100, Math.round(certaintyScore)));
  const odds = formatOddsRatio(lie);

  const isDeceptive = lie >= 60;
  const isTruthful = lie <= 40;

  const statusTone = isDeceptive
    ? "border-deception/60 bg-deception/20 text-deception"
    : isTruthful
      ? "border-truth/60 bg-truth/20 text-truth"
      : "border-caution/60 bg-caution/20 text-caution";

  const reticleStroke = isDeceptive
    ? "stroke-deception"
    : isTruthful
      ? "stroke-truth"
      : "stroke-caution";

  // Reactive mouth opening height driven by live lipMotion (0-100)
  const mouthOpen = 2 + Math.min(16, (lipMotion / 100) * 16);
  const pulseScale = 1 + (lipMotion / 100) * 0.14;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Subtle laser scanline */}
      {active && (
        <div className="animate-scanline absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-primary/0 via-primary/20 to-primary/0" />
      )}

      {/* Corner HUD brackets */}
      <div className="absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-primary/80" />
      <div className="absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-primary/80" />
      <div className="absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-primary/80" />
      <div className="absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-primary/80" />

      {/* Top HUD Bar */}
      <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 backdrop-blur-md font-mono text-[10px] sm:text-xs font-bold tracking-wide",
            statusTone,
          )}
        >
          {isDeceptive ? (
            <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
          ) : isTruthful ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Activity className="h-3.5 w-3.5 animate-pulse" />
          )}
          <span>{situationLabel}</span>
          {isLiveCamera && (
            <span className="ml-1 inline-flex items-center gap-1 text-[9px] opacity-90">
              <Radio className="h-3 w-3 animate-ping" />
              LIVE
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {aiPulsing && (
            <div className="inline-flex items-center gap-1 rounded-full border border-primary/60 bg-background/80 px-2.5 py-1 backdrop-blur-md font-mono text-[10px] text-primary">
              <Sparkles className="h-3 w-3 animate-spin" />
              <span>AI CALIBRATING</span>
            </div>
          )}
          <div className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-background/80 px-2.5 py-1 backdrop-blur-md font-mono text-[10px] sm:text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>CERTAINTY {certainty}%</span>
          </div>
        </div>
      </div>

      {/* Center Face & Animated Lip-Tracking Reticle */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative h-44 w-36 sm:h-56 sm:w-44">
          {/* Face mesh oval */}
          <svg className="h-full w-full" viewBox="0 0 180 220" fill="none">
            <ellipse
              cx="90"
              cy="102"
              rx="66"
              ry="84"
              className="stroke-primary/45"
              strokeWidth="1.5"
              strokeDasharray="6 5"
            />
            {/* Ocular tracking points */}
            <circle cx="64" cy="82" r={4 + (ocularMotion / 100) * 3} className="stroke-primary/80" strokeWidth="1.2" />
            <circle cx="116" cy="82" r={4 + (ocularMotion / 100) * 3} className="stroke-primary/80" strokeWidth="1.2" />
            <line x1="70" y1="82" x2="110" y2="82" className="stroke-primary/35" strokeWidth="1" strokeDasharray="3 3" />

            {/* Animated Lip-Zone Box & Live Lip Contour */}
            <g
              style={{
                transformOrigin: "90px 146px",
                transform: `scale(${pulseScale.toFixed(3)})`,
                transition: "transform 110ms ease-out",
              }}
            >
              <rect
                x="46"
                y="128"
                width="88"
                height="36"
                rx="8"
                className={cn(reticleStroke, "fill-background/25")}
                strokeWidth="1.8"
              />
              {/* Upper lip path */}
              <path
                d={`M 58 146 Q 74 ${138 - mouthOpen * 0.35}, 90 ${141 - mouthOpen * 0.25} Q 106 ${138 - mouthOpen * 0.35}, 122 146`}
                className={reticleStroke}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Lower lip path */}
              <path
                d={`M 58 146 Q 90 ${150 + mouthOpen}, 122 146`}
                className={reticleStroke}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Lip landmark dots */}
              <circle cx="58" cy="146" r="2.3" className="fill-primary" />
              <circle cx="90" cy={141 - mouthOpen * 0.25} r="2.3" className="fill-primary" />
              <circle cx="122" cy="146" r="2.3" className="fill-primary" />
              <circle cx="90" cy={148 + mouthOpen * 0.7} r="2.3" className="fill-primary" />
            </g>
          </svg>

          {/* Floating side telemetry callouts */}
          <div className="hidden sm:flex flex-col gap-1.5 absolute -right-32 top-1/2 -translate-y-1/2">
            <div className="rounded-md border border-primary/40 bg-background/85 px-2 py-1 backdrop-blur-md font-mono text-[10px]">
              <span className="text-muted-foreground">LIPS </span>
              <span className="font-bold text-primary">{Math.round(lipMotion)}%</span>
            </div>
            <div className="rounded-md border border-border bg-background/85 px-2 py-1 backdrop-blur-md font-mono text-[10px]">
              <span className="text-muted-foreground">ASYM </span>
              <span className="font-bold text-foreground">{Math.round(lipAsymmetry)}%</span>
            </div>
            <div className="rounded-md border border-border bg-background/85 px-2 py-1 backdrop-blur-md font-mono text-[10px]">
              <span className="text-muted-foreground">EYES </span>
              <span className="font-bold text-foreground">{Math.round(ocularMotion)}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Live Truth vs Lie Odds Split Bar & Ticker */}
      <div className="absolute inset-x-3 bottom-3 space-y-1.5">
        <div className="rounded-xl border border-border/80 bg-background/85 p-2.5 backdrop-blur-md space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[10px] sm:text-xs font-bold">
            <span className="text-truth">TRUTH {truth}%</span>
            <span className="text-muted-foreground">
              ODDS {odds.ratioText} ({odds.favored})
            </span>
            <span className="text-deception">LIE {lie}%</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-truth transition-all duration-300"
              style={{ width: `${truth}%` }}
            />
            <div
              className="h-full bg-deception transition-all duration-300"
              style={{ width: `${lie}%` }}
            />
          </div>
          <div className="truncate font-mono text-[10px] text-foreground/90">
            <span className="text-primary font-semibold">LIP CUE: </span>
            {lipCue}
          </div>
        </div>
      </div>
    </div>
  );
}
