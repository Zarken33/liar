import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Activity, ImageIcon, Loader2, Mic, Radio, ScanFace, Sparkles, Video } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { analyzeDeception } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LiveWebcamScanner from "@/components/scanner/LiveWebcamScanner";
import VideoScannerPanel from "@/components/scanner/VideoScannerPanel";
import ImageScannerPanel from "@/components/scanner/ImageScannerPanel";
import VoiceScannerPanel from "@/components/scanner/VoiceScannerPanel";
import ScanResultView from "@/components/scanner/ScanResultView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "Are You A Liar? — Live Webcam & Multi-Modal Lie Detector" }],
  }),
  component: ScannerHomePage,
});

const MODES = [
  { id: "live", label: "Live Webcam", sub: "Real-time polygraph HUD", icon: Radio },
  { id: "video", label: "Video & Lips", sub: "Animated HUD + frames", icon: Video },
  { id: "image", label: "Photo / Face", sub: "Single-frame micro-cues", icon: ImageIcon },
  { id: "voice", label: "Voice & Speech", sub: "Audio stress + transcript", icon: Mic },
];

function ScannerHomePage() {
  const [modality, setModality] = useState("live");
  const [title, setTitle] = useState("");
  const [subjectClaim, setSubjectClaim] = useState("");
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

  const handleReset = () => {
    setResult(null);
    setVideoFrames([]);
    setVideoAudioFile(null);
    setImageFrame(null);
    setVoiceAudioFile(null);
    setManualTranscript("");
    setTitle("");
    setSubjectClaim("");
  };

  const handleAnalyze = async () => {
    if (!canAnalyze || isAnalyzing || modality === "live") return;
    setIsAnalyzing(true);
    setResult(null);

    try {
      const frameUrls = [];
      const frameTimestamps = [];
      let audioUrl;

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
          setStageText("Uploading audio track for speech-lip alignment...");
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
        setStageText("Uploading voice sample for transcription & stress scan...");
        const uploadedAudio = await base44.integrations.Core.UploadPublicFile({ file: voiceAudioFile });
        if (uploadedAudio?.file_url) audioUrl = uploadedAudio.file_url;
      }

      setStageText("Analyzing lip movements, micro-expressions, and certainty score...");
      const defaultTitle =
        title.trim() ||
        `${modality === "video" ? "Video Lip Scan" : modality === "image" ? "Face Micro-Scan" : "Voice Stress Scan"} — ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

      const scan = await runAnalysis({
        data: {
          title: defaultTitle,
          subject_claim: subjectClaim.trim(),
          modality,
          frame_urls: frameUrls,
          frame_timestamps: frameTimestamps,
          audio_url: audioUrl,
          manual_transcript: manualTranscript.trim(),
        },
      });

      setResult(scan);
      toast.success("Deception analysis complete and saved to Case History");
    } catch (err) {
      toast.error(err?.message || "Analysis failed. Please check your media and try again.");
    } finally {
      setIsAnalyzing(false);
      setStageText("");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      <section className="rounded-2xl border border-border/80 bg-card/85 p-5 sm:p-6 relative overflow-hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary">
              <Sparkles className="h-3 w-3" />
              Live Webcam Polygraph · Animated Lip Tracking · Real-Time Odds
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight">
              Are You A Liar?
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm text-muted-foreground">
              Watch live webcam feeds or uploaded videos with animated lip-tracking HUDs, live Truth vs. Lie
              probabilities, odds ratios, and calibrated{" "}
              <span className="text-foreground font-medium">Certainty Percentages</span>.
            </p>
          </div>
        </div>
      </section>

      {result ? (
        <ScanResultView scan={result} onReset={handleReset} showDossierLink />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {MODES.map(({ id, label, sub, icon: Icon }) => {
              const active = modality === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => setModality(id)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-xl border p-3 sm:p-4 text-left transition-all",
                    active
                      ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary/40"
                      : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40",
                  )}
                >
                  <Icon className={cn("h-5 w-5", active ? "text-primary" : "text-muted-foreground")} />
                  <span className="font-heading text-xs sm:text-sm font-semibold leading-tight">{label}</span>
                  <span className="text-[11px] text-muted-foreground">{sub}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-6 space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Question or Claim Being Tested (Boosts Certainty %)
                </label>
                <Input
                  value={subjectClaim}
                  onChange={(e) => setSubjectClaim(e.target.value)}
                  placeholder='e.g. "Did you send that message last night?"'
                  disabled={isAnalyzing}
                  className="bg-background/70"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Case Label (Optional)
                </label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Live Interview #1"
                  disabled={isAnalyzing}
                  className="bg-background/70"
                />
              </div>
            </div>

            {modality === "live" && (
              <LiveWebcamScanner
                subjectClaim={subjectClaim}
                title={title}
                onSavedDossier={(scan) => setResult(scan)}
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
              <ImageScannerPanel
                frame={imageFrame}
                onFrameChange={setImageFrame}
                disabled={isAnalyzing}
              />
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

            {isAnalyzing && (
              <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-mono text-xs font-semibold uppercase text-primary">
                    FORENSIC SCAN IN PROGRESS
                  </div>
                  <div className="text-xs text-muted-foreground">{stageText}</div>
                </div>
              </div>
            )}

            {modality !== "live" && (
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
                    Analyzing Behavioral Signals...
                  </>
                ) : (
                  <>
                    <ScanFace className="mr-2 h-5 w-5" />
                    {modality === "video" ? "Run Full Multi-Frame Forensic Dossier" : "Run Deception Analysis"}
                  </>
                )}
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            {[
              ["Live Animated Lip HUD", "Real-time lip contour & velocity bars animate as the subject speaks on live webcam or uploaded video."],
              ["Truth vs. Lie Odds Ratio", "Instant split-bar probabilities (e.g. 74% Truth vs 26% Lie · 2.8:1) with scrolling polygraph trace."],
              ["Calibrated Certainty %", "Reports exact reliability based on lighting, lip visibility, audio clarity, and AI pulse convergence."],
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
