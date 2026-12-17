import { useEffect, useRef, useState } from "react";
import { Camera, Film, Plus, RefreshCw, Square, Trash2, Upload, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { captureVideoFrameAsFile, extractKeyFramesFromVideo } from "@/lib/frame-extractor";

export default function VideoScannerPanel({ frames, onFramesChange, onAudioBlobChange, disabled }) {
  const [isRecording, setIsRecording] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [elapsed, setElapsed] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");

  const liveVideoRef = useRef(null);
  const playbackVideoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const fileInputRef = useRef(null);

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
    };
  }, []);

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
      const { frames: extracted } = await extractKeyFramesFromVideo(file, 5);
      onFramesChange(extracted);
      onAudioBlobChange(file);
      toast.success(`Extracted ${extracted.length} chronological frames for lip & micro-expression scan`);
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
            <h3 className="font-heading text-base font-semibold">Frame-by-Frame Video & Lip Scanner</h3>
            <p className="mx-auto max-w-md text-xs text-muted-foreground">
              Record up to 15s live with camera + mic or upload a clip. We extract chronological frames to analyze
              lip tension, micro-expressions, and speech alignment.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" onClick={() => startCamera()} disabled={disabled || extracting}>
              <Camera className="mr-2 h-4 w-4" />
              Open Live Camera
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || extracting}
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload Video Clip
            </Button>
          </div>
        </div>
      )}

      {cameraActive && (
        <div className="relative overflow-hidden rounded-2xl border border-primary/40 bg-black">
          <video
            ref={liveVideoRef}
            muted
            playsInline
            className="aspect-video w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-44 w-36 sm:h-52 sm:w-44 rounded-[45%] border-2 border-dashed border-primary/70 relative">
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 h-8 w-20 rounded-md border border-caution/90 bg-caution/10 flex items-center justify-center">
                <span className="font-mono text-[9px] uppercase text-caution">LIP ZONE</span>
              </div>
            </div>
          </div>
          {isRecording && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-deception px-3 py-1 font-mono text-xs font-semibold text-destructive-foreground">
              <span className="h-2 w-2 rounded-full bg-destructive-foreground animate-pulse" />
              REC 00:{String(elapsed).padStart(2, "0")} / 00:15
            </div>
          )}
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
                  Stop & Extract Frames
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
        <div className="space-y-3 rounded-2xl border border-border bg-background/70 p-4">
          <div className="overflow-hidden rounded-xl border border-border bg-black">
            <video
              ref={playbackVideoRef}
              src={videoPreviewUrl}
              controls
              playsInline
              className="max-h-72 w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCaptureScrubbedFrame}
              disabled={disabled || frames.length >= 6}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Capture Frame at Current Time
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                Replace Clip
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => startCamera()}>
                Record New
              </Button>
            </div>
          </div>
        </div>
      )}

      {extracting && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-center font-mono text-xs text-primary">
          EXTRACTING CHRONOLOGICAL VIDEO FRAMES FOR LIP & MICRO-EXPRESSION SCAN...
        </div>
      )}

      {frames.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-xs uppercase text-muted-foreground">
              <Film className="h-3.5 w-3.5 text-primary" />
              Captured Filmstrip ({frames.length}/6 frames)
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {frames.map((frame) => (
              <div
                key={frame.id}
                className="group relative overflow-hidden rounded-lg border border-border bg-card"
              >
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
