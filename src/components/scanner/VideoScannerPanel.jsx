import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Eye, Film, Pause, Play, Plus, RefreshCw, Sparkles, Square, Trash2, Upload, Video } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { livePulseAnalyze } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { captureVideoFrameAsFile, extractKeyFramesFromVideo } from "@/lib/frame-extractor";
import { createMocapTracker } from "@/lib/mocap-renderer";
import LiveBiometricHud from "@/components/scanner/LiveBiometricHud";
import LiveInfographicsPanel from "@/components/scanner/LiveInfographicsPanel";

export default function VideoScannerPanel({
  frames,
  onFramesChange,
  onAudioBlobChange,
  subjectClaim,
  disabled,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [elapsed, setElapsed] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [aiCalibrating, setAiCalibrating] = useState(false);

  const [liveMetrics, setLiveMetrics] = useState({
    lieProbability: 34,
    certaintyScore: 74,
    lipMotion: 18,
    ocularMotion: 14,
    lipAsymmetry: 16,
    microTension: 24,
    situationLabel: "CALM BASELINE",
    lipCue: "Press Play to watch live 68-point motion-capture lip tracking & odds.",
    liveNote: "Play the video to watch real-time motion-capture wireframe tracking and Truth vs. Lie odds.",
  });
  const [traceHistory, setTraceHistory] = useState([]);
  const [liveEvents, setLiveEvents] = useState([]);

  const liveVideoRef = useRef(null);
  const playbackVideoRef = useRef(null);
  const mocapCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const fileInputRef = useRef(null);
  const trackerRef = useRef(null);
  const rafRef = useRef(null);
  const aiBaseRef = useRef({ lie: 34, certainty: 74 });
  const latestLieRef = useRef(34);

  const runLivePulse = useServerFn(livePulseAnalyze);

  const stopCamera = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Real-time 68-point Motion-Capture mesh + lip tracking while video plays
  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!isPlaying || !playbackVideoRef.current) return;

    if (!trackerRef.current) trackerRef.current = createMocapTracker();

    let lastUi = 0;
    const loop = (now) => {
      const vid = playbackVideoRef.current;
      const tracker = trackerRef.current;
      if (!vid || vid.paused || vid.ended || !tracker) return;

      const sample = tracker.updateFromVideo(vid);
      if (showHud) {
        tracker.drawMesh(mocapCanvasRef.current, latestLieRef.current, true);
      }

      if (sample && now - lastUi > 130) {
        lastUi = now;
        const t = Number((vid.currentTime || 0).toFixed(1));
        const liveLie = Math.max(
          5,
          Math.min(95, Math.round(aiBaseRef.current.lie * 0.6 + sample.microTension * 0.4)),
        );
        latestLieRef.current = liveLie;
        const liveCert = Math.max(48, Math.min(94, Math.round(aiBaseRef.current.certainty * sample.lightingQuality)));
        const situation =
          liveLie >= 62
            ? "DECEPTION ALERT"
            : liveLie <= 38
              ? "TRUTH SIGNAL"
              : sample.lipMotion > 52
                ? "STRESS SPIKE"
                : "CALM BASELINE";

        setLiveMetrics((prev) => ({
          ...prev,
          lieProbability: liveLie,
          certaintyScore: liveCert,
          lipMotion: sample.lipMotion,
          ocularMotion: sample.ocularMotion,
          lipAsymmetry: sample.lipAsymmetry,
          microTension: sample.microTension,
          situationLabel: situation,
          lipCue:
            sample.lipMotion > 55
              ? `Active lip motion (${sample.lipMotion}%) · Asymmetry ${sample.lipAsymmetry}%`
              : sample.lipAsymmetry > 40
                ? "Unilateral mouth corner tension detected"
                : "Tracking 68-point facial & lip motion-capture mesh",
        }));

        if (sample.sampleCount % 8 === 0) {
          setTraceHistory((prev) =>
            [...prev, { t: `${t}s`, lie: liveLie, lip: sample.lipMotion }].slice(-30),
          );
        }
        if (sample.lipMotion > 65 && sample.sampleCount % 26 === 0) {
          setLiveEvents((prev) =>
            [
              {
                time: `${t}s`,
                message: `Lip motion surge (${sample.lipMotion}%) · Lie odds ${liveLie}%`,
              },
              ...prev,
            ].slice(0, 10),
          );
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, showHud]);

  const startCamera = async (mode = facingMode) => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      toast.error("Camera or microphone access denied. You can still upload a video file.");
    }
  };

  const toggleFacing = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (cameraActive && !isRecording) startCamera(next);
  };

  const processVideoFile = async (file) => {
    setExtracting(true);
    try {
      const url = URL.createObjectURL(file);
      setVideoPreviewUrl(url);
      setTraceHistory([]);
      setLiveEvents([{ time: "0.0s", message: "Video loaded — press Play for real-time motion-capture HUD" }]);
      trackerRef.current = createMocapTracker();
      const { frames: extracted } = await extractKeyFramesFromVideo(file, 5);
      onFramesChange(extracted);
      onAudioBlobChange(file);
      toast.success(`Extracted ${extracted.length} frames. Press Play to watch live mocap lip tracking!`);
    } catch {
      toast.error("Could not extract frames from this video. Try MP4 or WebM.");
    } finally {
      setExtracting(false);
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const recordedFile = new File([blob], `live-interrogation-${Date.now()}.webm`, { type: mimeType });
      stopCamera();
      await processVideoFile(recordedFile);
    };
    recorderRef.current = recorder;
    recorder.start(250);
    setElapsed(0);
    setIsRecording(true);
    timerRef.current = setInterval(() => {
      setElapsed((prev) => {
        if (prev >= 14) {
          recorder.stop();
          return 15;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleCaptureScrubbedFrame = async () => {
    if (!playbackVideoRef.current) return;
    if (frames.length >= 6) {
      toast.error("Maximum 6 frames per scan. Remove one to add another.");
      return;
    }
    const ts = Number((playbackVideoRef.current.currentTime || 0).toFixed(2));
    const captured = await captureVideoFrameAsFile(playbackVideoRef.current, 768, 0.84, `manual-${frames.length + 1}`);
    const next = [...frames, { id: `m-${Date.now()}`, timestamp_sec: ts, ...captured }].sort(
      (a, b) => a.timestamp_sec - b.timestamp_sec,
    );
    onFramesChange(next);
    toast.success(`Captured custom frame at ${ts}s`);
  };

  const handleCalibrateCurrentFrame = async () => {
    if (!playbackVideoRef.current || aiCalibrating) return;
    setAiCalibrating(true);
    try {
      const ts = Number((playbackVideoRef.current.currentTime || 0).toFixed(1));
      const captured = await captureVideoFrameAsFile(playbackVideoRef.current, 640, 0.8, "vid-pulse");
      const uploaded = await base44.integrations.Core.UploadPublicFile({ file: captured.file });
      if (!uploaded?.file_url) return;
      const ai = await runLivePulse({
        data: {
          frame_url: uploaded.file_url,
          subject_claim: subjectClaim || "",
          lip_motion_avg: liveMetrics.lipMotion,
        },
      });
      aiBaseRef.current = { lie: ai.lie_probability, certainty: ai.certainty_score };
      latestLieRef.current = ai.lie_probability;
      setLiveMetrics((prev) => ({
        ...prev,
        lieProbability: ai.lie_probability,
        certaintyScore: ai.certainty_score,
        situationLabel: ai.situation_label,
        lipCue: ai.lip_cue,
        liveNote: ai.live_note,
      }));
      setLiveEvents((prev) =>
        [
          {
            time: `${ts}s`,
            message: `AI Calibrated: ${ai.situation_label} (${ai.lie_probability}% lie · ${ai.certainty_score}% certainty)`,
          },
          ...prev,
        ].slice(0, 10),
      );
      toast.success(`AI calibrated frame at ${ts}s`);
    } catch {
      toast.error("Could not calibrate frame.");
    } finally {
      setAiCalibrating(false);
    }
  };

  const togglePlay = () => {
    const vid = playbackVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    await processVideoFile(file);
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFilePick}
      />

      {!cameraActive && !videoPreviewUrl && (
        <div className="forensic-grid rounded-2xl border border-dashed border-primary/40 bg-background/60 p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
            <Video className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-heading text-base font-semibold">
              Video Playback with Live Motion-Capture Mesh &amp; Fact Breakdown
            </h3>
            <p className="mx-auto max-w-md text-xs text-muted-foreground">
              Upload any video clip or record up to 15s. Watch real-time 68-point facial &amp; lip wireframe tracking,
              live Truth vs. Lie odds, and run statement-by-statement voice fact-checking.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={disabled || extracting}>
              <Upload className="mr-2 h-4 w-4" />
              Upload Video Clip
            </Button>
            <Button type="button" variant="secondary" onClick={() => startCamera()} disabled={disabled || extracting}>
              <Camera className="mr-2 h-4 w-4" />
              Record 15s Clip
            </Button>
          </div>
        </div>
      )}

      {cameraActive && (
        <div className="relative overflow-hidden rounded-2xl border border-primary/40 bg-black">
          <video ref={liveVideoRef} muted playsInline className="aspect-video w-full object-cover" />
          <div className="flex flex-wrap items-center justify-between gap-2 bg-card/95 p-3 border-t border-border">
            <Button type="button" variant="ghost" size="sm" onClick={toggleFacing} disabled={isRecording}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Flip Camera
            </Button>
            <div className="flex items-center gap-2">
              {!isRecording ? (
                <Button type="button" variant="destructive" size="sm" onClick={startRecording}>
                  <Video className="mr-1.5 h-4 w-4" />
                  Start Recording
                </Button>
              ) : (
                <Button type="button" variant="destructive" size="sm" onClick={stopRecording}>
                  <Square className="mr-1.5 h-4 w-4" />
                  Stop ({elapsed}s) &amp; Extract
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={stopCamera} disabled={isRecording}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {videoPreviewUrl && !cameraActive && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-primary/35 bg-background/80 p-3 sm:p-4">
            <div className="relative overflow-hidden rounded-xl border border-border bg-black">
              <video
                ref={playbackVideoRef}
                src={videoPreviewUrl}
                controls
                playsInline
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                className="aspect-video max-h-[420px] w-full object-contain"
              />
              {showHud && (
                <LiveBiometricHud
                  mocapCanvasRef={mocapCanvasRef}
                  active={isPlaying}
                  isLiveCamera={false}
                  lieProbability={liveMetrics.lieProbability}
                  certaintyScore={liveMetrics.certaintyScore}
                  lipMotion={liveMetrics.lipMotion}
                  ocularMotion={liveMetrics.ocularMotion}
                  lipAsymmetry={liveMetrics.lipAsymmetry}
                  situationLabel={liveMetrics.situationLabel}
                  lipCue={liveMetrics.lipCue}
                  aiPulsing={aiCalibrating}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" onClick={togglePlay}>
                  {isPlaying ? <Pause className="mr-1.5 h-4 w-4" /> : <Play className="mr-1.5 h-4 w-4" />}
                  {isPlaying ? "Pause" : "Play with Mocap HUD"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCalibrateCurrentFrame}
                  disabled={aiCalibrating}
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" />
                  {aiCalibrating ? "AI Scanning..." : "AI Scan This Frame"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCaptureScrubbedFrame}
                  disabled={disabled || frames.length >= 6}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Lock Frame
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowHud((s) => !s)}>
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                  {showHud ? "Hide Mocap" : "Show Mocap"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  Replace Clip
                </Button>
              </div>
            </div>
          </div>

          <LiveInfographicsPanel
            lieProbability={liveMetrics.lieProbability}
            certaintyScore={liveMetrics.certaintyScore}
            lipMotion={liveMetrics.lipMotion}
            ocularMotion={liveMetrics.ocularMotion}
            lipAsymmetry={liveMetrics.lipAsymmetry}
            microTension={liveMetrics.microTension}
            lipCue={liveMetrics.lipCue}
            liveNote={liveMetrics.liveNote}
            history={traceHistory}
            events={liveEvents}
          />
        </div>
      )}

      {extracting && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-center font-mono text-xs text-primary">
          EXTRACTING CHRONOLOGICAL VIDEO FRAMES FOR LIP &amp; MICRO-EXPRESSION SCAN...
        </div>
      )}

      {frames.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-xs uppercase text-muted-foreground">
              <Film className="h-3.5 w-3.5 text-primary" />
              Captured Filmstrip for Deep Dossier ({frames.length}/6 frames)
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {frames.map((frame) => (
              <div key={frame.id} className="group relative overflow-hidden rounded-lg border border-border bg-card">
                <img
                  src={frame.previewUrl}
                  alt={`Frame at ${frame.timestamp_sec}s`}
                  className="aspect-video w-full object-cover"
                />
                <div className="px-1.5 py-1 font-mono text-[10px] text-muted-foreground flex items-center justify-between">
                  <span>{frame.timestamp_sec}s</span>
                  <button
                    type="button"
                    onClick={() => onFramesChange(frames.filter((f) => f.id !== frame.id))}
                    className="text-muted-foreground hover:text-deception"
                    aria-label="Remove frame"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
