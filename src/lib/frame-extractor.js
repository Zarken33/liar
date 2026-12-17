// Client-side frame-by-frame video extractor and image resizer (HTML5 Canvas)

function waitForEvent(target, eventName, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);
    const onSuccess = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not decode media stream"));
    };
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(eventName, onSuccess);
      target.removeEventListener("error", onError);
    };
    target.addEventListener(eventName, onSuccess, { once: true });
    target.addEventListener("error", onError, { once: true });
  });
}

export async function captureVideoFrameAsFile(videoEl, maxWidth = 800, quality = 0.84, namePrefix = "frame") {
  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 480;
  const scale = Math.min(1, maxWidth / vw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vw * scale);
  canvas.height = Math.round(vh * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  const previewUrl = URL.createObjectURL(blob);
  const file = new File([blob], `${namePrefix}-${Date.now()}.jpg`, { type: "image/jpeg" });
  return { file, previewUrl, width: canvas.width, height: canvas.height };
}

export async function extractKeyFramesFromVideo(videoFile, count = 5) {
  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  try {
    await waitForEvent(video, "loadedmetadata");
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
    const frameCount = Math.min(6, Math.max(2, count));
    const frames = [];

    for (let i = 0; i < frameCount; i++) {
      const ratio = frameCount === 1 ? 0.5 : (i + 0.5) / frameCount;
      const timestamp = Math.min(Math.max(0.05, ratio * duration), Math.max(0.05, duration - 0.05));
      video.currentTime = timestamp;
      await waitForEvent(video, "seeked", 5000);
      const captured = await captureVideoFrameAsFile(video, 768, 0.82, `frame-${i + 1}`);
      frames.push({
        id: `f-${i}-${Math.round(timestamp * 100)}`,
        timestamp_sec: Number(timestamp.toFixed(2)),
        file: captured.file,
        previewUrl: captured.previewUrl,
      });
    }

    return { frames, duration: Number(duration.toFixed(2)) };
  } finally {
    video.src = "";
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageFile(file, maxWidth = 1024, quality = 0.86) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Invalid image file"));
    });
    const scale = Math.min(1, maxWidth / (img.naturalWidth || 1024));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((img.naturalWidth || 1024) * scale);
    canvas.height = Math.round((img.naturalHeight || 768) * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    const previewUrl = URL.createObjectURL(blob);
    const compressedFile = new File([blob], `scan-image-${Date.now()}.jpg`, { type: "image/jpeg" });
    return { file: compressedFile, previewUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
