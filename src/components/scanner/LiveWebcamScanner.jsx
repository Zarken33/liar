import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ListChecks, Mic, MicOff, Radio, RefreshCw, Sparkles, Square, Volume2, VolumeX, Zap } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { analyzeDeception, livePulseAnalyze } from "@/lib/server-fns";
import { captureVideoFrameAsFile } from "@/lib/frame-extractor";
import { createMocapTracker } from "@/lib/mocap-renderer";
import { playPolygraphBeep } from "@/lib/audio-profiler";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import LiveBiometricHud from "@/components/scanner/LiveBiometricHud";
import LiveInfographicsPanel from "@/components/scanner/LiveInfographicsPanel";

export default function LiveWebcamScanner({ subjectClaim, knownFacts, baseline, title, onSavedDossier }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [autoAiPulse, setAutoAiPulse] = useState(true);
  const [soundAlerts, setSoundAlerts] = useState(false);
  const [aiPulsing, setAiPulsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [listeningSpeech, setListeningSpeech] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");

  const [metrics, setMetrics] = useState({
    lieProbability: 28,
    certaintyScore: 68,
    lipMotion: 14,
    ocularMotion: 12,
    lipAsymmetry: 14,
    microTension: 22,
    situationLabel: "CALM BASELINE",
    lipCue: "Open live webcam to engage 68-point facial & lip motion capture.",
    liveNote: "Speak into your mic or click Fact-Check Statements for a statement-by-statement TRUE/FALSE breakdown.",
  });
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);

  const videoRef = useRef(null);
  const mocapCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const trackerRef = useRef(null);
  const rafRef = useRef(null);
  const aiTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const startMsRef = useRef(0);
  const aiBaselineRef = useRef({ lie: 30, certainty: 72 });
  const latestLieRef = useRef(28);
  const latestLipRef = useRef(20);
  const aiBusyRef = useRef(false);
  const lastAlertMsRef = useRef(0);
  const soundAlertsRef = useRef(false);

  useEffect(() => {
    soundAlertsRef.current = soundAlerts;
  }, [soundAlerts]);

  const runLivePulse = useServerFn(livePulseAnalyze);
  const runFullSave = useServerFn(analyzeDeception);

  const pushEvent = (message) => {
    const sec = Math.max(0, (Date.now() - startMsRef.current) / 1000);
    const time = `${sec.toFixed(1)}s`;
    setEvents((prev) => [{ time, message }, ...prev].slice(0, 12));
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListeningSpeech(false);
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (aiTimerRef.current) clearInterval(aiTimerRef.current);
    stopSpeechRecognition();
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

  const toggleSpeechRecognition = () => {
    if (listeningSpeech) {
      stopSpeechRecognition();
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error("Live browser speech recognition isn't supported in this browser. Type your spoken statements below.");
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (event) => {
        let full = "";
        for (let i = 0; i < event.results.length; i++) {
          full += event.results[i][0].transcript + " ";
        }
        setLiveTranscript(full.trim());
      };
      rec.onerror = () => setListeningSpeech(false);
      rec.onend = () => setListeningSpeech(false);
      recognitionRef.current = rec;
      rec.start();
      setListeningSpeech(true);
      pushEvent("Live voice speech-to-statement capture active");
    } catch {
      toast.error("Could not start live microphone speech recognition.");
    }
  };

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
          subject_claim: liveTranscript || subjectClaim || "",
          lip_motion_avg: latestLipRef.current,
        },
      });

      aiBaselineRef.current = { lie: ai.lie_probability, certainty: ai.certainty_score };
      latestLieRef.current = ai.lie_probability;

      if (ai.lie_probability >= 65) {
        if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
        if (soundAlertsRef.current) playPolygraphBeep(true);
      }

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
      pushEvent(
        `AI Pulse: ${ai.situation_label} (${ai.lie_probability}% lie · ${ai.certainty_score}% certainty) — ${ai.lip_cue}`,
      );
    } catch {
      // keep live mocap tracking smooth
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
      trackerRef.current = createMocapTracker();
      startMsRef.current = Date.now();
      setHistory([]);
      setEvents([{ time: "0.0s", message: "Real-time 68-point facial & lip motion capture engaged" }]);
      setCameraActive(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      let lastUiUpdate = 0;
      const loop = (now) => {
        if (!streamRef.current) return;
        const vid = videoRef.current;
        const tracker = trackerRef.current;
        if (vid && tracker) {
          const sample = tracker.updateFromVideo(vid);
          tracker.drawMesh(mocapCanvasRef.current, latestLieRef.current, true);

          if (sample && now - lastUiUpdate > 140) {
            lastUiUpdate = now;
            latestLipRef.current = sample.lipMotion;
            const baseLie = aiBaselineRef.current.lie;
            const liveLie = Math.max(
              5,
              Math.min(95, Math.round(baseLie * 0.65 + sample.microTension * 0.35)),
            );
            latestLieRef.current = liveLie;

            if (liveLie >= 68 && now - lastAlertMsRef.current > 3500) {
              lastAlertMsRef.current = now;
              if (navigator.vibrate) navigator.vibrate(60);
              if (soundAlertsRef.current) playPolygraphBeep(true);
            }

            const liveCertainty = Math.max(
              44,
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

            if (sample.sampleCount % 10 === 0) {
              setHistory((prev) =>
                [...prev, { t: `${sec.toFixed(0)}s`, lie: liveLie, lip: sample.lipMotion }].slice(-28),
              );
            }
            if (sample.lipMotion > 68 && sample.sampleCount % 32 === 0) {
              pushEvent(`Lip motion burst (${sample.lipMotion}%) · Asymmetry ${sample.lipAsymmetry}%`);
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      toast.error("Camera permission denied. Allow webcam access to run live motion-capture lie detection.");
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

  const handleFactCheckAndSave = async () => {
    if (!videoRef.current || saving) return;
    setSaving(true);
    try {
      const captured = await captureVideoFrameAsFile(videoRef.current, 900, 0.86, "live-dossier");
      const uploaded = await base44.integrations.Core.UploadPublicFile({ file: captured.file });
      const scan = await runFullSave({
        data: {
          title:
            title?.trim() ||
            `Live Fact-Check Session — ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`,
          subject_claim: subjectClaim || "",
          known_facts: knownFacts || "",
          baseline: baseline || null,
          modality: "video",
          frame_urls: uploaded?.file_url ? [uploaded.file_url] : [],
          frame_timestamps: [0],
          manual_transcript: liveTranscript.trim(),
        },
      });
      stopCamera();
      toast.success("Statement-by-statement fact breakdown & dossier ready!");
      onSavedDossier?.(scan);
    } catch (err) {
      toast.error(err?.message || "Could not complete statement fact-check.");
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
            <h3 className="font-heading text-lg font-bold">
              Live Webcam Motion-Capture &amp; Fact-Check Polygraph
            </h3>
            <p className="mx-auto max-w-lg text-xs sm:text-sm text-muted-foreground">
              Real-time 68-point facial &amp; lip wireframe motion capture that moves with your face and lips,
              live Truth vs. Lie odds, haptic/audio spike alerts, and live speech statement-by-statement verification.
            </p>
          </div>
          <Button type="button" size="lg" className="w-full sm:w-auto" onClick={() => startCamera()}>
            <Camera className="mr-2 h-5 w-5" />
            Launch Live Motion-Capture Webcam
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-primary/45 bg-black shadow-xl">
            <video
              ref={videoRef}
              muted
              playsInline
              className="aspect-[3/4] sm:aspect-video w-full object-cover"
            />
            <LiveBiometricHud
              mocapCanvasRef={mocapCanvasRef}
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

          <div className="rounded-xl border border-primary/30 bg-background/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase text-primary flex items-center gap-1.5">
                <ListChecks className="h-4 w-4" />
                Live Spoken Statements
              </span>
              <Button
                type="button"
                size="sm"
                variant={listeningSpeech ? "destructive" : "secondary"}
                onClick={toggleSpeechRecognition}
              >
                {listeningSpeech ? (
                  <>
                    <MicOff className="mr-1.5 h-3.5 w-3.5" />
                    Stop Mic
                  </>
                ) : (
                  <>
                    <Mic className="mr-1.5 h-3.5 w-3.5" />
                    Capture Speech
                  </>
                )}
              </Button>
            </div>
            <Textarea
              value={liveTranscript}
              onChange={(e) => setLiveTranscript(e.target.value)}
              rows={2}
              placeholder='Speak live or type claims — e.g. "My name is Marie, I am a girl, I play StarCraft..."'
              className="bg-card/80 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/80 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Switch checked={autoAiPulse} onCheckedChange={setAutoAiPulse} id="auto-ai-pulse" />
                <label htmlFor="auto-ai-pulse" className="text-xs font-medium cursor-pointer flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Auto AI (6s)
                </label>
              </div>
              <Button
                type="button"
                variant={soundAlerts ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setSoundAlerts((s) => !s)}
              >
                {soundAlerts ? <Volume2 className="mr-1.5 h-3.5 w-3.5 text-primary" /> : <VolumeX className="mr-1.5 h-3.5 w-3.5" />}
                Beep
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={triggerAiPulse} disabled={aiPulsing}>
                <Zap className="mr-1.5 h-3.5 w-3.5 text-primary" />
                {aiPulsing ? "Scanning..." : "Scan Now"}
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
              <Button type="button" size="sm" onClick={handleFactCheckAndSave} disabled={saving}>
                <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                {saving ? "Fact-Checking..." : "Fact-Check & Save"}
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={stopCamera}>
                <Square className="mr-1.5 h-3.5 w-3.5" />
                Stop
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
