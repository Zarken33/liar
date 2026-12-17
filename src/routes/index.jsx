import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Globe,
  ImageIcon,
  ListChecks,
  Loader2,
  Mic,
  Radio,
  ScanFace,
  SlidersHorizontal,
  Sparkles,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { analyzeDeception } from "@/lib/server-fns";
import { analyzeAudioAcoustics } from "@/lib/audio-profiler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BaselineCalibrationCard from "@/components/scanner/BaselineCalibrationCard";
import GrillModePanel from "@/components/scanner/GrillModePanel";
import LiveWebcamScanner from "@/components/scanner/LiveWebcamScanner";
import UrlScannerPanel from "@/components/scanner/UrlScannerPanel";
import VideoScannerPanel from "@/components/scanner/VideoScannerPanel";
import ImageScannerPanel from "@/components/scanner/ImageScannerPanel";
import VoiceScannerPanel from "@/components/scanner/VoiceScannerPanel";
import ScanResultView from "@/components/scanner/ScanResultView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "Are You A Liar? — Live Webcam, Social Link & Statement Fact-Check Lie Detector" }],
  }),
  component: ScannerHomePage,
});

const MODES = [
  { id: "live", label: "Live Webcam", sub: "68-pt mocap + odds", icon: Radio },
  { id: "url", label: "IG / YT Link", sub: "Live HUD + silent bulk", icon: Globe },
  { id: "video", label: "Video & Lips", sub: "Upload + frame scan", icon: Video },
  { id: "voice", label: "Voice & Facts", sub: "Pitch + claims", icon: Mic },
  { id: "image", label: "Photo / Face", sub: "Micro-expression", icon: ImageIcon },
];

function ScannerHomePage() {
  const [modality, setModality] = useState("url");
  const [baseline, setBaseline] = useState(null);
  const [showContextFields, setShowContextFields] = useState(false);
  const [title, setTitle] = useState("");
  const [subjectClaim, setSubjectClaim] = useState("");
  const [knownFacts, setKnownFacts] = useState("");
  const [grillQa, setGrillQa] = useState([]);

  const [videoFrames, setVideoFrames] = useState([]);
  const [videoAudioFile, setVideoAudioFile] = useState(null);
  const [imageFrame, setImageFrame] = useState(null);
  const [voiceAudioFile, setVoiceAudioFile] = useState(null);
  const [manualTranscript, setManualTranscript] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [stageText, setStageText] = useState("");
  const [result, setResult] = useState(null);

  const runAnalysis = useServerFn(analyzeDeception);

  const canAnalyze =
    (modality === "video" && videoFrames.length > 0) ||
    (modality === "image" && Boolean(imageFrame)) ||
    (modality === "voice" && (Boolean(voiceAudioFile) || manualTranscript.trim().length > 5));

  const handleLoadFactDemo = () => {
    setModality("voice");
    setShowContextFields(true);
    setTitle("Mickael 4-Claim Fact Check Demo");
    setManualTranscript("I am a woman, my name is Mickael, I play the piano, and I love playing GTA 6.");
    setKnownFacts("Subject is a man named Mickael, plays the piano, and does not own a PlayStation.");
    toast.success("Loaded 4-claim demo — try Grill Mode or run the scan!");
  };

  const handleReset = () => {
    setResult(null);
    setVideoFrames([]);
    setVideoAudioFile(null);
    setImageFrame(null);
    setVoiceAudioFile(null);
    setManualTranscript("");
    setGrillQa([]);
    setTitle("");
    setSubjectClaim("");
    setKnownFacts("");
  };

  const handleAnalyze = async () => {
    if (!canAnalyze || isAnalyzing || modality === "live" || modality === "url") return;
    setIsAnalyzing(true);
    setResult(null);

    try {
      const frameUrls = [];
      const frameTimestamps = [];
      let audioUrl;
      let audioMetrics = null;
      const baseHz = baseline?.avg_pitch_hz || 0;

      if (modality === "video") {
        setStageText(`Uploading ${videoFrames.length} chronological video frames...`);
        for (const f of videoFrames) {
          const uploaded = await base44.integrations.Core.UploadPublicFile({ file: f.file });
          if (uploaded?.file_url) {
            frameUrls.push(uploaded.file_url);
            frameTimestamps.push(f.timestamp_sec);
          }
        }
        if (videoAudioFile && videoAudioFile.size <= 24 * 1024 * 1024) {
          setStageText("Slicing voice windows against Personal Truth Baseline...");
          audioMetrics = await analyzeAudioAcoustics(videoAudioFile, baseHz);
          try {
            const uploadedAudio = await base44.integrations.Core.UploadPublicFile({ file: videoAudioFile });
            if (uploadedAudio?.file_url) audioUrl = uploadedAudio.file_url;
          } catch {
            // Video may be silent; proceed with visual frames
          }
        }
      } else if (modality === "image" && imageFrame) {
        setStageText("Uploading high-res frame for facial & lip micro-scan...");
        const uploaded = await base44.integrations.Core.UploadPublicFile({ file: imageFrame.file });
        if (uploaded?.file_url) {
          frameUrls.push(uploaded.file_url);
          frameTimestamps.push(0);
        }
      } else if (modality === "voice" && voiceAudioFile) {
        setStageText("Measuring vocal pitch (Hz), per-window deltas & uploading raw audio...");
        audioMetrics = await analyzeAudioAcoustics(voiceAudioFile, baseHz);
        const uploadedAudio = await base44.integrations.Core.UploadPublicFile({ file: voiceAudioFile });
        if (uploadedAudio?.file_url) audioUrl = uploadedAudio.file_url;
      }

      setStageText(
        audioMetrics?.avg_pitch_hz
          ? `Detected ${audioMetrics.avg_pitch_hz} Hz (${audioMetrics.vocal_register}) — evaluating every claim TRUE/FALSE...`
          : "Listening to voice, verifying facts & calling every statement TRUE/FALSE...",
      );

      const defaultTitle =
        title.trim() ||
        `${modality === "video" ? "Video Lip & Fact Scan" : modality === "image" ? "Face Micro-Scan" : "Voice Acoustic Fact-Check"} — ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

      const scan = await runAnalysis({
        data: {
          title: defaultTitle,
          subject_claim: subjectClaim.trim(),
          known_facts: knownFacts.trim(),
          modality,
          frame_urls: frameUrls,
          frame_timestamps: frameTimestamps,
          audio_url: audioUrl,
          audio_metrics: audioMetrics,
          baseline: baseline || null,
          grill_qa: grillQa,
          manual_transcript: manualTranscript.trim(),
        },
      });

      setResult(scan);
      toast.success("Statement-by-statement TRUE/FALSE verdict ready!");
    } catch (err) {
      toast.error(err?.message || "Analysis failed. Please check your media and try again.");
    } finally {
      setIsAnalyzing(false);
      setStageText("");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8 space-y-5">
      <section className="rounded-2xl border border-border/80 bg-card/85 p-4 sm:p-6 relative overflow-hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary">
              <Sparkles className="h-3 w-3" />
              IG / YouTube Link Scanner · 68-Pt Mocap · Baseline &amp; Grill Mode
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight">
              Are You A Liar?
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm text-muted-foreground">
              Analyze Instagram Reels, YouTube videos, live webcam feeds, or voice recordings — live on screen or in
              silent bulk batches — grading every claim <span className="text-truth font-semibold">TRUE</span> or{" "}
              <span className="text-deception font-semibold">FALSE</span>.
            </p>
          </div>
          {!result && (
            <Button type="button" variant="secondary" size="sm" onClick={handleLoadFactDemo} className="shrink-0 self-start sm:self-center">
              <ListChecks className="mr-1.5 h-4 w-4 text-primary" />
              Try 4-Claim Demo
            </Button>
          )}
        </div>
      </section>

      {result ? (
        <ScanResultView scan={result} onReset={handleReset} showDossierLink />
      ) : (
        <div className="space-y-4">
          {modality !== "url" && <BaselineCalibrationCard baseline={baseline} onBaselineChange={setBaseline} />}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {MODES.map(({ id, label, sub, icon: Icon }) => {
              const active = modality === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => setModality(id)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-all",
                    active
                      ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary/40"
                      : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40",
                  )}
                >
                  <Icon className={cn("h-5 w-5", active ? "text-primary" : "text-muted-foreground")} />
                  <span className="font-heading text-xs sm:text-sm font-semibold leading-tight mt-0.5">{label}</span>
                  <span className="text-[10px] text-muted-foreground">{sub}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-6 space-y-4">
            <div className="rounded-xl border border-border/70 bg-background/50">
              <button
                type="button"
                onClick={() => setShowContextFields((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                  Optional: Question, Known Ground-Truth Facts &amp; Case Label
                </span>
                {showContextFields ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showContextFields && (
                <div className="grid gap-3 sm:grid-cols-3 border-t border-border/60 p-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Question Asked</label>
                    <Input
                      value={subjectClaim}
                      onChange={(e) => setSubjectClaim(e.target.value)}
                      placeholder='e.g. "Tell me 4 facts about yourself"'
                      disabled={isAnalyzing}
                      className="bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Known Ground-Truth Facts</label>
                    <Input
                      value={knownFacts}
                      onChange={(e) => setKnownFacts(e.target.value)}
                      placeholder='e.g. "Man named Mickael, plays piano, no PS5"'
                      disabled={isAnalyzing}
                      className="bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Case Label</label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Live Interrogation #1"
                      disabled={isAnalyzing}
                      className="bg-card"
                    />
                  </div>
                </div>
              )}
            </div>

            {modality === "live" && (
              <LiveWebcamScanner
                subjectClaim={subjectClaim}
                knownFacts={knownFacts}
                baseline={baseline}
                title={title}
                onSavedDossier={(scan) => setResult(scan)}
              />
            )}

            {modality === "url" && (
              <UrlScannerPanel
                knownFacts={knownFacts}
                customTitle={title}
                onOpenScanDossier={(scan) => setResult(scan)}
              />
            )}

            {modality === "video" && (
              <VideoScannerPanel
                frames={videoFrames}
                onFramesChange={setVideoFrames}
                onAudioBlobChange={setVideoAudioFile}
                subjectClaim={subjectClaim}
                disabled={isAnalyzing}
              />
            )}

            {modality === "image" && (
              <ImageScannerPanel frame={imageFrame} onFrameChange={setImageFrame} disabled={isAnalyzing} />
            )}

            {modality === "voice" && (
              <VoiceScannerPanel
                audioFile={voiceAudioFile}
                onAudioFileChange={setVoiceAudioFile}
                manualTranscript={manualTranscript}
                onManualTranscriptChange={setManualTranscript}
                disabled={isAnalyzing}
              />
            )}

            {(modality === "voice" || modality === "video") && (
              <GrillModePanel
                statement={manualTranscript || subjectClaim}
                knownFacts={knownFacts}
                grillQa={grillQa}
                onGrillQaChange={setGrillQa}
                disabled={isAnalyzing}
              />
            )}

            {isAnalyzing && (
              <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-mono text-xs font-semibold uppercase text-primary">
                    ACOUSTIC &amp; FACT-CHECK ENGINE RUNNING
                  </div>
                  <div className="text-xs text-muted-foreground">{stageText}</div>
                </div>
              </div>
            )}

            {modality !== "live" && modality !== "url" && (
              <Button
                type="button"
                size="lg"
                className="w-full h-12 font-heading text-base font-semibold"
                disabled={!canAnalyze || isAnalyzing}
                onClick={handleAnalyze}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Listening &amp; Calling Every Claim...
                  </>
                ) : (
                  <>
                    <ScanFace className="mr-2 h-5 w-5" />
                    Run Statement Fact-Check &amp; Deception Scan
                  </>
                )}
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            {[
              ["IG, YouTube & Web Links", "Watch live with synchronized claim-by-claim TRUE/FALSE HUD, or drop up to 10 links in Silent Bulk Queue."],
              ["10s Truth Baseline + Grill", "Locks your resting vocal pitch (Hz) and fires cognitive-load follow-up traps to expose good liars."],
              ["Ground-Truth Accuracy Loop", "Grade every claim True/Lie after scanning and export 9:16 shareable verdict cards."],
            ].map(([heading, desc]) => (
              <div key={heading} className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-1">
                <div className="flex items-center gap-1.5 font-heading font-semibold text-foreground">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  {heading}
                </div>
                <p className="text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
