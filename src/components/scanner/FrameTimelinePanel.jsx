import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Film, ScanEye } from "lucide-react";
import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";

export default function FrameTimelinePanel({ frames = [] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (!frames.length) return null;

  const activeFrame = frames[selectedIdx] || frames[0];
  const chartData = frames.map((f) => ({
    label: `${Number(f.timestamp_sec || 0).toFixed(1)}s`,
    tension: Math.round(f.tension_score || 0),
    frame: `F${f.frame_index}`,
  }));

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="h-5 w-5 text-primary" />
          <h3 className="font-heading text-base font-semibold">Frame-by-Frame Tension Timeline</h3>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{frames.length} FRAMES ANALYZED</span>
      </div>

      {frames.length > 1 && (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id="tensionFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(187, 92%, 48%)" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="hsl(187, 92%, 48%)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 22%, 18%)" />
              <XAxis dataKey="label" stroke="hsl(215, 18%, 62%)" fontSize={11} />
              <YAxis domain={[0, 100]} stroke="hsl(215, 18%, 62%)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(222, 30%, 9%)",
                  borderColor: "hsl(220, 22%, 18%)",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="tension"
                stroke="hsl(187, 92%, 48%)"
                strokeWidth={2.5}
                fill="url(#tensionFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
        {frames.map((frame, idx) => {
          const isSelected = idx === selectedIdx;
          const score = Math.round(frame.tension_score || 0);
          const pillColor =
            score >= 62
              ? "bg-deception/90 text-destructive-foreground"
              : score <= 38
                ? "bg-truth/90 text-primary-foreground"
                : "bg-caution/90 text-primary-foreground";

          return (
            <button
              key={`${frame.frame_index}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={cn(
                "group relative overflow-hidden rounded-xl border text-left transition-all",
                isSelected
                  ? "border-primary ring-2 ring-primary/40"
                  : "border-border hover:border-primary/50",
              )}
            >
              <div className="aspect-video w-full bg-secondary relative overflow-hidden">
                {frame.thumbnail_url ? (
                  <Image
                    src={frame.thumbnail_url}
                    alt={`Frame ${frame.frame_index}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <ScanEye className="h-5 w-5" />
                  </div>
                )}
                <span className={cn("absolute right-1.5 top-1.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold", pillColor)}>
                  {score}%
                </span>
              </div>
              <div className="bg-background/90 px-2 py-1.5 font-mono text-[10px] text-muted-foreground flex justify-between">
                <span>F{frame.frame_index}</span>
                <span>{Number(frame.timestamp_sec || 0).toFixed(1)}s</span>
              </div>
            </button>
          );
        })}
      </div>

      {activeFrame && (
        <div className="rounded-xl border border-primary/25 bg-background/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-primary">
              INSPECTING FRAME #{activeFrame.frame_index} @ {Number(activeFrame.timestamp_sec || 0).toFixed(2)}s
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              TENSION INDEX: {Math.round(activeFrame.tension_score || 0)}%
            </span>
          </div>
          <p className="text-sm text-foreground">
            <span className="font-semibold text-primary">Lip Cue:</span> {activeFrame.lip_cue}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground/80">Micro-Expression:</span>{" "}
            {activeFrame.expression_note}
          </p>
        </div>
      )}
    </div>
  );
}
