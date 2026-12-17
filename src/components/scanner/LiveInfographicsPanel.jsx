import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, Eye, Gauge, ShieldCheck, Sparkles, Waves } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatOddsRatio } from "@/lib/live-biometrics";

export default function LiveInfographicsPanel({
  lieProbability = 32,
  certaintyScore = 72,
  lipMotion = 20,
  ocularMotion = 15,
  lipAsymmetry = 18,
  microTension = 24,
  lipCue = "Awaiting active speech or lip movement...",
  liveNote = "Start live camera or press play on a video to see real-time probabilities.",
  history = [],
  events = [],
}) {
  const lie = Math.max(1, Math.min(99, Math.round(lieProbability)));
  const truth = 100 - lie;
  const certainty = Math.max(0, Math.min(100, Math.round(certaintyScore)));
  const odds = formatOddsRatio(lie);

  const isDeceptive = lie >= 60;
  const isTruthful = lie <= 40;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const certOffset = circumference - (certainty / 100) * circumference;

  // 14 animated equalizer bars driven by live lipMotion + microTension
  const waveBars = Array.from({ length: 14 }, (_, idx) => {
    const centerBias = 1 - Math.abs(idx - 6.5) / 7.5;
    const wave = Math.sin((idx + 1) * 0.9 + lipMotion * 0.15) * 18;
    const h = Math.max(12, Math.min(100, Math.round((lipMotion * 0.85 + 14) * centerBias + wave)));
    return h;
  });

  const mouthGap = 2 + Math.min(20, (lipMotion / 100) * 20);

  return (
    <div className="space-y-4">
      {/* Top Row: Live Truth vs Lie Odds + Certainty Ring */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-primary" />
              <h3 className="font-heading text-sm font-semibold">Live Truth vs. Lie Odds</h3>
            </div>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase",
                isDeceptive
                  ? "border-deception/40 bg-deception/15 text-deception"
                  : isTruthful
                    ? "border-truth/40 bg-truth/15 text-truth"
                    : "border-caution/40 bg-caution/15 text-caution",
              )}
            >
              {odds.ratioText} · {odds.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-truth/30 bg-truth/10 p-3">
              <div className="font-mono text-[10px] uppercase text-truth/90">Truth Probability</div>
              <div className="mt-0.5 font-mono text-3xl font-bold text-truth">{truth}%</div>
            </div>
            <div className="rounded-xl border border-deception/30 bg-deception/10 p-3">
              <div className="font-mono text-[10px] uppercase text-deception/90">Lie Probability</div>
              <div className="mt-0.5 font-mono text-3xl font-bold text-deception">{lie}%</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-truth transition-all duration-300"
                style={{ width: `${truth}%` }}
              />
              <div
                className="h-full bg-deception transition-all duration-300"
                style={{ width: `${lie}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{liveNote}</p>
          </div>
        </div>

        {/* Certainty + Animated Lip Visualizer */}
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-heading text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Odds Certainty</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Confidence based on frame clarity, lip visibility & AI calibration.
              </p>
            </div>
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 84 84">
                <circle cx="42" cy="42" r={radius} fill="none" className="stroke-secondary" strokeWidth="7" />
                <circle
                  cx="42"
                  cy="42"
                  r={radius}
                  fill="none"
                  className="stroke-primary transition-all duration-500"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={certOffset}
                />
              </svg>
              <span className="absolute font-mono text-base font-bold text-primary">{certainty}%</span>
            </div>
          </div>

          {/* Animated Lip Motion & Equalizer */}
          <div className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-mono uppercase text-primary font-semibold">
                <Waves className="h-3.5 w-3.5" />
                Live Lip Animation
              </span>
              <span className="font-mono font-bold text-foreground">{Math.round(lipMotion)}% ACTIVE</span>
            </div>
            <div className="flex items-center gap-3">
              <svg className="h-12 w-24 shrink-0" viewBox="0 0 120 60" fill="none">
                <path
                  d={`M 14 30 Q 42 ${16 - mouthGap * 0.3}, 60 ${22 - mouthGap * 0.2} Q 78 ${16 - mouthGap * 0.3}, 106 30`}
                  className={cn(
                    "transition-all duration-100",
                    isDeceptive ? "stroke-deception" : isTruthful ? "stroke-truth" : "stroke-primary",
                  )}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d={`M 14 30 Q 60 ${35 + mouthGap}, 106 30`}
                  className={cn(
                    "transition-all duration-100",
                    isDeceptive ? "stroke-deception" : isTruthful ? "stroke-truth" : "stroke-primary",
                  )}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <circle cx="14" cy="30" r="2.8" className="fill-primary" />
                <circle cx="106" cy="30" r="2.8" className="fill-primary" />
              </svg>
              <div className="flex h-10 flex-1 items-end gap-1">
                {waveBars.map((h, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex-1 rounded-full transition-all duration-100",
                      isDeceptive ? "bg-deception/80" : isTruthful ? "bg-truth/80" : "bg-primary/80",
                    )}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">
              {lipCue}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Live Polygraph Chart + Biometric Micro-Bars & Situation Log */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <h3 className="font-heading text-sm font-semibold">Live Polygraph & Lip-Motion Trace</h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px]">
              <span className="text-deception">● LIE RISK</span>
              <span className="text-primary">● LIP MOTION</span>
            </div>
          </div>

          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={
                  history.length > 1
                    ? history
                    : [
                        { t: "0s", lie: 32, lip: 15 },
                        { t: "1s", lie: 34, lip: 20 },
                      ]
                }
                margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="liveLieGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(0, 84%, 60%)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="hsl(0, 84%, 60%)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="liveLipGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(187, 92%, 48%)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="hsl(187, 92%, 48%)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 22%, 18%)" />
                <XAxis dataKey="t" stroke="hsl(215, 18%, 62%)" fontSize={10} />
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
                  fill="url(#liveLieGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="lip"
                  name="Lip Motion %"
                  stroke="hsl(187, 92%, 48%)"
                  strokeWidth={2}
                  fill="url(#liveLipGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Biometric Breakdown + Situation Log */}
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-primary" />
            <h3 className="font-heading text-sm font-semibold">Live Biometric Channels</h3>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Lip Asym", lipAsymmetry],
              ["Micro-Stress", microTension],
              ["Ocular", ocularMotion],
            ].map(([label, val]) => (
              <div key={label} className="rounded-xl border border-border/70 bg-background/60 p-2">
                <div className="font-mono text-[9px] uppercase text-muted-foreground">{label}</div>
                <div className="mt-0.5 font-mono text-base font-bold text-foreground">{Math.round(val)}%</div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-muted-foreground">
              <Sparkles className="h-3 w-3 text-primary" />
              Live Situation Feed
            </div>
            <div className="max-h-24 overflow-y-auto space-y-1.5 pr-1">
              {events.length === 0 ? (
                <div className="rounded-lg border border-border/60 bg-background/50 px-2.5 py-2 text-[11px] text-muted-foreground">
                  Waiting for live camera or video playback...
                </div>
              ) : (
                events.slice(0, 5).map((ev, idx) => (
                  <div
                    key={`${ev.time}-${idx}`}
                    className="rounded-lg border border-border/60 bg-background/50 px-2.5 py-1.5 text-[11px] flex items-start gap-2"
                  >
                    <span className="font-mono text-[10px] text-primary shrink-0">{ev.time}</span>
                    <span className="text-foreground/90 leading-snug">{ev.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
