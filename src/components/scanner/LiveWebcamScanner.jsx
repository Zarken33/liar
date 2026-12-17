import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Radio, RefreshCw, Save, Sparkles, Square, Zap } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { analyzeDeception, livePulseAnalyze } from "@/lib/server-fns";
import { captureVideoFrameAsFile } from "@/lib/frame-extractor";
import { createBiometricFrameAnalyzer } from "@/lib/live-biometrics";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import LiveBiometricHud from "@/components/scanner/LiveBiometricHud";
import LiveInfographicsPanel from "@/components/scanner/LiveInfographicsPanel";

export default function LiveWebcamScanner({ subjectClaim, title, onSavedDossier }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [autoAiPulse, setAutoAiPulse] = useState(true);
  const [aiPulsing, setAiPulsing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [metrics, setMetrics] = useState({
    lieProbability: 28,
    certaintyScore: 66,
    lipMotion: 14,
    ocularMotion: 12,
    lipAsymmetry: 14,
    microTension: 22,
    situationLabel: "CALM BASELINE",
    lipCue: "Open live webcam to begin real-time lip & deception tracking.",
    liveNote: "Position the face inside the oval so lips and eyes stay clearly lit.",
  });
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const analyzerRef = useRef(null);
  const sampleTimerRef = useRef(null);
  const aiTimerRef = useRef(null);
  const startMsRef = useRef(0);
  const aiBaselineRef = useRef({ lie: 30, certainty: 70 });
  const latestLipRef = useRef(20);
  const aiBusyRef = useRef(false);

  const runLivePulse = useServerFn(livePulseAnalyze);
  const runFullSave = useServerFn(analyzeDeception);

  const pushEvent = (message) => {
    const sec = Math.max(0, (Date.now() - startMsRef.current) / 1000);
    const time = `${sec.toFixed(1)}s`;
    setEvents((prev) => [{ time, message }, ...prev].slice(0, 12));
  };

  const stopCamera = () => {
    if (sampleTimerRef.current) clearInterval(sampleTimerRef.current);
    if (aiTimerRef.current) clearInterval(aiTimerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setAiPulsing(false);
    aiBusyRef.current = false;
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const triggerAiPulse = async () => {
    if (!videoRef.current || !streamRef.current || aiBusyRef.current) return;
    aiBusyRef.current = true;
    setAiPulsing(true);
    try {
      const captured = await captureVideoFrameAsFile(videoRef.current, 640, 0.78, "live-pulse");
      const uploaded = await base44.integrations.Core.UploadPublicFile({ file: captured.file });
      if (!uploaded?.file_url) return;

      const ai = await runLivePulse({
        data: {
          frame_url: uploaded.file_url,
          subject_claim: subjectClaim || "",
          lip_motion_avg: latestLipRef.current,
        },
      });

      aiBaselineRef.current = {
        lie: ai.lie_probability,
        certainty: ai.certainty_score,
      };

      setMetrics((prev) => ({
        ...prev,
        lieProbability: ai.lie_probability,
        certaintyScore: ai.certainty_score,
        microTension: ai.micro_tension,
        ocularMotion: ai.ocular_tension,
        situationLabel: ai.situation_label,
        lipCue: ai.lip_cue,
        liveNote: ai.live_note,
      }));
      pushEvent(`AI Pulse: ${ai.situation_label} (${ai.lie_probability}% lie · ${ai.certainty_score}% certainty) — ${ai.lip_cue}`);
    } catch {
      // Non-fatal in live stream; keep real-time local tracking running
    } finally {
      aiBusyRef.current = false;
      setAiPulsing(false);
    }
  };

  const startCamera = async (mode = facingMode) => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      analyzerRef.current = createBiometricFrameAnalyzer();
      startMsRef.current = Date.now();
      setHistory([]);
      setEvents([{ time: "0.0s", message: "Live webcam polygraph engaged — calibrating baseline..." }]);
      setCameraActive(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      sampleTimerRef.current = setInterval(() => {
        if (!videoRef.current || !analyzerRef.current) return;
        const sample = analyzerRef.current.sample(videoRef.current);
        if (!sample) return;

        latestLipRef.current = sample.lipMotion;
        const baseLie = aiBaselineRef.current.lie;
        // Blend AI calibrated baseline with live micro-tension fluctuations
        const liveLie = Math.max(
          5,
          Math.min(95, Math.round(baseLie * 0.65 + sample.microTension * 0.35)),
        );
        const liveCertainty = Math.max(
          42,
          Math.min(95, Math.round(aiBaselineRef.current.certainty * sample.lightingQuality)),
        );
        const sec = Math.max(0, (Date.now() - startMsRef.current) / 1000);
        const situation =
          liveLie >= 62
            ? "DECEPTION ALERT"
            : liveLie <= 38
              ? "TRUTH SIGNAL"
              : sample.lipMotion > 55
                ? "STRESS SPIKE"
                : "CALM BASELINE";

        setMetrics((prev) => ({
          ...prev,
          lieProbability: liveLie,
          certaintyScore: liveCertainty,
          lipMotion: sample.lipMotion,
          ocularMotion: sample.ocularMotion,
          lipAsymmetry: sample.lipAsymmetry,
          microTension: sample.microTension,
          situationLabel: situation,
        }));

        if (sample.sampleCount % 4 === 0) {
          setHistory((prev) =>
            [...prev, { t: `${sec.toFixed(0)}s`, lie: liveLie, lip: sample.lipMotion }].slice(-28),
          );
        }
        if (sample.lipMotion > 68 && sample.sampleCount % 12 === 0) {
          pushEvent(`Rapid lip movement burst (${sample.lipMotion}%) · Asymmetry ${sample.lipAsymmetry}%`);
        }
      }, 140);
    } catch {
      toast.error("Camera permission denied. Allow webcam access to run live lie detection.");
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    if (aiTimerRef.current) clearInterval(aiTimerRef.current);
    if (autoAiPulse) {
      const initial = setTimeout(() => triggerAiPulse(), 1800);
      aiTimerRef.current = setInterval(() => triggerAiPulse(), 6500);
      return () => {
        clearTimeout(initial);
        if (aiTimerRef.current) clearInterval(aiTimerRef.current);
      };
    }
  }, [cameraActive, autoAiPulse, subjectClaim]);

  const handleSaveSnapshot = async () => {
    if (!videoRef.current || saving) return;
    setSaving(true);
    try {
      const captured = await captureVideoFrameAsFile(videoRef.current, 900, 0.86, "live-dossier");
      const uploaded = await base44.integrations.Core.UploadPublicFile({ file: captured.file });
      const scan = await runFullSave({
        data: {
          title:
            title?.trim() ||
            `Live Webcam Session — ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`,
          subject_claim: subjectClaim || "",
          modality: "video",
          frame_urls: uploaded?.file_url ? [uploaded.file_url] : [],
          frame_timestamps: [0],
          manual_transcript: "",
        },
      });
      stopCamera();
      toast.success("Live webcam dossier saved to Case History!");
      onSavedDossier?.(scan);
    } catch (err) {
      toast.error(err?.message || "Could not save live session.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!cameraActive ? (
        <div className="forensic-grid rounded-2xl border border-dashed border-primary/45 bg-background/60 p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-primary shadow-md">
            <Radio className="h-8 w-8 animate-pulse" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-heading text-lg font-bold">Live Webcam Lie Detector</h3>
            <p className="mx-auto max-w-lg text-xs sm:text-sm text-muted-foreground">
              See live in real time if someone is telling the truth or lying. Watch animated lip tracking,
              real-time Truth vs. Lie odds, certainty percentage, and automatic AI lip-reading pulses.
            </p>
          </div>
          <Button type="button" size="lg" onClick={() => startCamera()}>
            <Camera className="mr-2 h-5 w-5" />
            Launch Live Webcam Polygraph
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-primary/45 bg-black shadow-xl">
            <video
              ref={videoRef}
              muted
              playsInline
              className="aspect-video w-full object-cover"
            />
            <LiveBiometricHud
              active={cameraActive}
              isLiveCamera
              lieProbability={metrics.lieProbability}
              certaintyScore={metrics.certaintyScore}
              lipMotion={metrics.lipMotion}
              ocularMotion={metrics.ocularMotion}
              lipAsymmetry={metrics.lipAsymmetry}
              situationLabel={metrics.situationLabel}
              lipCue={metrics.lipCue}
              aiPulsing={aiPulsing}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/80 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Switch checked={autoAiPulse} onCheckedChange={setAutoAiPulse} id="auto-ai-pulse" />
                <label htmlFor="auto-ai-pulse" className="text-xs font-medium cursor-pointer flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Auto AI Pulse (6s)
                </label>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={triggerAiPulse}
                disabled={aiPulsing}
              >
                <Zap className="mr-1.5 h-3.5 w-3.5 text-primary" />
                {aiPulsing ? "Calibrating..." : "Scan Frame Now"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const next = facingMode === "user" ? "environment" : "user";
                  setFacingMode(next);
                  startCamera(next);
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Flip
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={handleSaveSnapshot} disabled={saving}>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Dossier"}
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={stopCamera}>
                <Square className="mr-1.5 h-3.5 w-3.5" />
                Stop Live
              </Button>
            </div>
          </div>

          <LiveInfographicsPanel
            lieProbability={metrics.lieProbability}
            certaintyScore={metrics.certaintyScore}
            lipMotion={metrics.lipMotion}
            ocularMotion={metrics.ocularMotion}
            lipAsymmetry={metrics.lipAsymmetry}
            microTension={metrics.microTension}
            lipCue={metrics.lipCue}
            liveNote={metrics.liveNote}
            history={history}
            events={events}
          />
        </div>
      )}
    </div>
  );
}
