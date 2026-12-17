import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Mic, RotateCcw, ShieldCheck, Square } from "lucide-react";
import { toast } from "sonner";
import { analyzeAudioAcoustics } from "@/lib/audio-profiler";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "are_you_a_liar_baseline_v1";

export default function BaselineCalibrationCard({ baseline, onBaselineChange }) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.avg_pitch_hz > 0) onBaselineChange(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopTracks = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
  };

  const startCalibration = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stopTracks();
        setAnalyzing(true);
        try {
          const blob = new Blob(chunksRef.current, { type: mimeType });
          const file = new File([blob], "truth-baseline.webm", { type: mimeType });
          const stats = await analyzeAudioAcoustics(file);
          if (!stats || stats.avg_pitch_hz <= 0) {
            toast.error("Voice was too quiet. Speak clearly for 6–10 seconds to lock your baseline.");
            return;
          }
          const profile = {
            avg_pitch_hz: stats.avg_pitch_hz,
            vocal_register: stats.vocal_register,
            pitch_jitter_pct: stats.pitch_jitter_pct,
            pause_ratio_pct: stats.pause_ratio_pct,
            calibrated_at: new Date().toISOString(),
          };
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
          onBaselineChange(profile);
          toast.success(`Personal Truth Baseline locked: ${profile.avg_pitch_hz} Hz (${profile.vocal_register})`);
        } finally {
          setAnalyzing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start(200);
      setElapsed(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((prev) => {
          if (prev >= 9) {
            recorder.stop();
            return 10;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      toast.error("Microphone permission required for Truth Baseline calibration.");
    }
  };

  const stopCalibration = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const clearBaseline = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    onBaselineChange(null);
    toast.success("Baseline cleared");
  };

  if (baseline?.avg_pitch_hz > 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-truth/40 bg-truth/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-truth shrink-0" />
          <div className="text-xs">
            <div className="font-mono font-bold text-truth uppercase">
              Truth Baseline Locked · {baseline.avg_pitch_hz} Hz ({baseline.vocal_register})
            </div>
            <div className="text-muted-foreground">
              Resting Jitter {baseline.pitch_jitter_pct}% · Pauses {baseline.pause_ratio_pct}% · Boosts Certainty &amp; catches subtle lies
            </div>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={clearBaseline}>
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Recalibrate
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-primary/35 bg-primary/5 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 font-heading text-sm font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Step 1 (Recommended): 10-Second Personal Truth Baseline</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Say 3 true facts aloud: <em>&ldquo;My real name is ___, today is ___, and I am wearing ___.&rdquo;</em>{" "}
            We lock your resting pitch (Hz) &amp; cadence so subtle lies stand out.
          </p>
        </div>

        {!recording ? (
          <Button type="button" size="sm" onClick={startCalibration} disabled={analyzing}>
            <Mic className="mr-1.5 h-4 w-4" />
            {analyzing ? "Computing Baseline..." : "Calibrate Truth (10s)"}
          </Button>
        ) : (
          <Button type="button" variant="destructive" size="sm" onClick={stopCalibration}>
            <Square className="mr-1.5 h-4 w-4" />
            Stop &amp; Lock ({elapsed}s / 10s)
          </Button>
        )}
      </div>
    </div>
  );
}
