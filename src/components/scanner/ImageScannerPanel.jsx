import { useEffect, useRef, useState } from "react";
import { Camera, ImageIcon, RefreshCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { captureVideoFrameAsFile, compressImageFile } from "@/lib/frame-extractor";

export default function ImageScannerPanel({ frame, onFrameChange, disabled }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode = facingMode) => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      toast.error("Camera permission denied. Upload a photo instead.");
    }
  };

  const handleSnap = async () => {
    if (!videoRef.current) return;
    const captured = await captureVideoFrameAsFile(videoRef.current, 1024, 0.88, "snapshot");
    onFrameChange({ id: `img-${Date.now()}`, timestamp_sec: 0, ...captured });
    stopCamera();
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      onFrameChange({ id: `img-${Date.now()}`, timestamp_sec: 0, ...compressed });
    } catch {
      toast.error("Could not load that image file.");
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFilePick}
      />

      {!cameraActive && !frame && (
        <div className="forensic-grid rounded-2xl border border-dashed border-primary/40 bg-background/60 p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
            <ImageIcon className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-heading text-base font-semibold">Single-Frame Face & Lip Micro-Scan</h3>
            <p className="mx-auto max-w-md text-xs text-muted-foreground">
              Capture a live portrait or upload a clear photo to inspect lip compression, facial asymmetry,
              eyelid tension, and gaze markers.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" onClick={() => startCamera()} disabled={disabled}>
              <Camera className="mr-2 h-4 w-4" />
              Take Live Photo
            </Button>
            <Button type="button" variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={disabled}>
              <Upload className="mr-2 h-4 w-4" />
              Upload Image
            </Button>
          </div>
        </div>
      )}

      {cameraActive && (
        <div className="relative overflow-hidden rounded-2xl border border-primary/40 bg-black">
          <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
          <div className="flex flex-wrap items-center justify-between gap-2 bg-card/95 p-3 border-t border-border">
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
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Flip
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={handleSnap}>
                <Camera className="mr-1.5 h-4 w-4" />
                Capture Frame
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {frame && !cameraActive && (
        <div className="relative overflow-hidden rounded-2xl border border-primary/35 bg-black">
          <img src={frame.previewUrl} alt="Selected face frame" className="max-h-80 w-full object-contain" />
          <div className="flex items-center justify-between bg-card/95 px-4 py-2.5 border-t border-border">
            <span className="font-mono text-xs text-primary">FRAME LOCKED · READY FOR ANALYSIS</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onFrameChange(null)} disabled={disabled}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
