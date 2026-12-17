import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Eye, Film, Mic, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/guide")({
  head: () => ({
    meta: [{ title: "How It Works — Are You A Liar?" }],
  }),
  component: GuidePage,
});

const PILLARS = [
  {
    icon: Sparkles,
    title: "1. Lip-Reading & Oral Micro-Cues",
    body: "Deceptive stress often leaks around the mouth before anywhere else: lip compression (disappearing lips), pursed lips, unilateral corner pulls (duping delight or contempt), dry-lip licking, and lip-to-speech mismatches.",
  },
  {
    icon: Film,
    title: "2. Frame-by-Frame Micro-Expressions",
    body: "True micro-expressions last 1/25 to 1/5 of a second. By extracting chronological frames across the clip (and letting you scrub to capture custom frames), the engine compares expression deltas over time rather than guessing from one static moment.",
  },
  {
    icon: Eye,
    title: "3. Ocular & Gaze Telemetry",
    body: "Evaluates eyelid tightening, sudden blink-rate changes, gaze aversion during critical claims, and unnatural stare rigidity when over-compensating.",
  },
  {
    icon: Mic,
    title: "4. Vocal & Linguistic Markers",
    body: "Spoken audio is automatically transcribed and analyzed for distancing pronouns, non-contracted denials, hedging qualifiers ('honestly', 'to tell you the truth'), and narrative evasion.",
  },
];

function GuidePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-xs text-primary">
          <BookOpen className="h-3.5 w-3.5" />
          METHODOLOGY & CERTAINTY CALIBRATION
        </div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight">
          How Are You A Liar? Works
        </h1>
        <p className="text-sm text-muted-foreground">
          Our engine fuses visual frame-by-frame analysis, lip-reading cues, and vocal linguistics into two distinct
          numbers: <strong className="text-foreground">Deception Probability</strong> and{" "}
          <strong className="text-foreground">Certainty Percentage</strong>.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {PILLARS.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-2xl border border-border bg-card p-5 space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <Icon className="h-5 w-5" />
              <h2 className="font-heading text-base font-semibold text-foreground">{title}</h2>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">{body}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-primary/30 bg-card p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-primary">
          <ShieldCheck className="h-5 w-5" />
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Tips for Maximum Certainty Percentage
          </h2>
        </div>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-muted-foreground">
          <li>Use even front lighting so the subject&apos;s lips, eyebrows, and eyes are clearly visible.</li>
          <li>Always fill in the &ldquo;Question or Claim Being Tested&rdquo; field so the AI can check emotional congruence.</li>
          <li>Video with audio provides the highest certainty (75%–94%) because visual and linguistic signals cross-validate each other.</li>
          <li>Use the &ldquo;Capture Frame at Current Time&rdquo; button to lock onto exact moments when the subject answers a tough question.</li>
        </ul>
        <div className="pt-2">
          <Button asChild>
            <Link to="/">Launch Scanner</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
