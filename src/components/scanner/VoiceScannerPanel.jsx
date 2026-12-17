import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function VoiceScannerPanel({
  audioFile,
  onAudioFileChange,
  manualTranscript,
  onManualTranscriptChange,
  disabled,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState("");
  const [levels, setLevels] = useState(Array(20).fill(12));

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const rafRef = useRef(null);
  const audioCtxRef = useRef(null);
  const fileInputRef = useRef(null);

  const cleanupAudio = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setLevels(Array(20).fill(12));
  };

  useEffect(() => {
    return () => cleanupAudio();
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 20 }, (_, i) => {
          const val = dataArray[i % dataArray.length] || 0;
          return Math.max(10, Math.min(100, Math.round((val / 255) * 100)));
        });
        setLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const ext = mimeType.includes("mp4") ? "m4a" : "webm";
        const file = new File([blob], `voice-sample-${Date.now()}.${ext}`, { type: mimeType });
        setAudioPreviewUrl(URL.createObjectURL(blob));
        onAudioFileChange(file);
        cleanupAudio();
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setElapsed(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((prev) => {
          if (prev >= 59) {
            recorder.stop();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      toast.error("Microphone permission denied. Upload an audio clip or type the statement below.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioPreviewUrl(URL.createObjectURL(file));
    onAudioFileChange(file);
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleFilePick}
      />

      <div className="forensic-grid rounded-2xl border border-dashed border-primary/40 bg-background/60 p-6 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <AudioLines className="h-7 w-7" />
        </div>

        <div className="flex h-16 items-end justify-center gap-1.5 px-4">
          {levels.map((lvl, idx) => (
            <div
              key={idx}
              className="w-1.5 rounded-full bg-primary transition-all duration-75"
              style={{ height: `${lvl}%`, opacity: isRecording ? 0.95 : 0.35 }}
            />
          ))}
        </div>

        <div className="space-y-1">
          <h3 className="font-heading text-base font-semibold">
            {isRecording ? `Recording Voice Sample · 00:${String(elapsed).padStart(2, "0")}` : "Voice Stress & Linguistic Scanner"}
          </h3>
          <p className="mx-auto max-w-md text-xs text-muted-foreground">
            Record live speech or upload an audio clip (MP3, WAV, M4A, WebM). Audio is automatically transcribed
            and scanned for hedging, distancing, and deception markers.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isRecording ? (
            <Button type="button" onClick={startRecording} disabled={disabled}>
              <Mic className="mr-2 h-4 w-4" />
              Record Voice
            </Button>
          ) : (
            <Button type="button" variant="destructive" onClick={stopRecording}>
              <Square className="mr-2 h-4 w-4" />
              Stop Recording
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isRecording}
          >
            <Upload className="mr-2 h-4 w-4" />
            Upload Audio File
          </Button>
        </div>

        {audioFile && audioPreviewUrl && (
          <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-3 space-y-2">
            <audio src={audioPreviewUrl} controls className="w-full h-9" />
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-mono text-primary">{audioFile.name}</span>
              <button
                type="button"
                onClick={() => {
                  onAudioFileChange(null);
                  setAudioPreviewUrl("");
                }}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-deception"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          Optional: Paste or Type Spoken Statement Directly
        </label>
        <Textarea
          value={manualTranscript}
          onChange={(e) => onManualTranscriptChange(e.target.value)}
          placeholder='e.g. "Honestly, to tell you the truth, I never even went near that room last night..."'
          rows={3}
          disabled={disabled}
          className="bg-background/70"
        />
      </div>
    </div>
  );
}
