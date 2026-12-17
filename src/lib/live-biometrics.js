// Real-time client-side frame-delta computer vision tracker for Lip ROI & Ocular ROI
// Works on both live webcam streams and uploaded/recorded <video> playback.

export function createBiometricFrameAnalyzer() {
  const width = 160;
  const height = 120;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  let prevData = null;
  let smoothLip = 12;
  let smoothOcular = 10;
  let smoothAsymmetry = 18;
  let sampleCount = 0;

  // Compute mean absolute pixel delta inside normalized box [x1, y1, x2, y2]
  function regionDelta(curr, prev, x1, y1, x2, y2) {
    const sx = Math.floor(x1 * width);
    const ex = Math.floor(x2 * width);
    const sy = Math.floor(y1 * height);
    const ey = Math.floor(y2 * height);
    let diffSum = 0;
    let count = 0;
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        const i = (y * width + x) * 4;
        const lumA = curr[i] * 0.299 + curr[i + 1] * 0.587 + curr[i + 2] * 0.114;
        const lumB = prev[i] * 0.299 + prev[i + 1] * 0.587 + prev[i + 2] * 0.114;
        diffSum += Math.abs(lumA - lumB);
        count++;
      }
    }
    return count > 0 ? diffSum / count : 0;
  }

  function regionBrightness(curr, x1, y1, x2, y2) {
    const sx = Math.floor(x1 * width);
    const ex = Math.floor(x2 * width);
    const sy = Math.floor(y1 * height);
    const ey = Math.floor(y2 * height);
    let sum = 0;
    let count = 0;
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        const i = (y * width + x) * 4;
        sum += curr[i] * 0.299 + curr[i + 1] * 0.587 + curr[i + 2] * 0.114;
        count++;
      }
    }
    return count > 0 ? sum / count : 0;
  }

  return {
    reset() {
      prevData = null;
      smoothLip = 12;
      smoothOcular = 10;
      smoothAsymmetry = 18;
      sampleCount = 0;
    },
    sample(videoEl) {
      if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) {
        return null;
      }
      ctx.drawImage(videoEl, 0, 0, width, height);
      const curr = ctx.getImageData(0, 0, width, height).data;

      if (!prevData) {
        prevData = new Uint8ClampedArray(curr);
        return null;
      }

      // Lip ROI (lower-center face area)
      const lipLeftDelta = regionDelta(curr, prevData, 0.36, 0.58, 0.5, 0.78);
      const lipRightDelta = regionDelta(curr, prevData, 0.5, 0.58, 0.64, 0.78);
      const rawLipDelta = (lipLeftDelta + lipRightDelta) / 2;

      // Ocular / brow ROI (upper-center face area)
      const rawOcularDelta = regionDelta(curr, prevData, 0.32, 0.26, 0.68, 0.48);

      // Left-right lip motion asymmetry
      const rawAsym = Math.abs(lipLeftDelta - lipRightDelta) * 14;

      // Brightness quality for certainty estimation
      const brightness = regionBrightness(curr, 0.25, 0.2, 0.75, 0.8);
      const lightingQuality = brightness > 45 && brightness < 225 ? 1 : 0.65;

      prevData = new Uint8ClampedArray(curr);
      sampleCount++;

      const instantLip = Math.min(100, Math.round(rawLipDelta * 5.2));
      const instantOcular = Math.min(100, Math.round(rawOcularDelta * 5.0));
      const instantAsym = Math.min(100, Math.round(rawAsym));

      smoothLip = Math.round(smoothLip * 0.62 + instantLip * 0.38);
      smoothOcular = Math.round(smoothOcular * 0.68 + instantOcular * 0.32);
      smoothAsymmetry = Math.round(smoothAsymmetry * 0.7 + instantAsym * 0.3);

      // Micro-tension blends asymmetric lip motion + rapid ocular shifts
      const microTension = Math.min(
        96,
        Math.max(8, Math.round(smoothAsymmetry * 0.45 + smoothOcular * 0.35 + smoothLip * 0.2)),
      );

      return {
        lipMotion: smoothLip,
        ocularMotion: smoothOcular,
        lipAsymmetry: smoothAsymmetry,
        microTension,
        lightingQuality,
        sampleCount,
      };
    },
  };
}

export function formatOddsRatio(lieProbability) {
  const lie = Math.max(1, Math.min(99, Math.round(lieProbability)));
  const truth = 100 - lie;
  if (lie >= 55) {
    return {
      favored: "LIE",
      ratioText: `${(lie / truth).toFixed(1)} : 1`,
      label: "Deception Favored",
    };
  }
  if (truth >= 55) {
    return {
      favored: "TRUTH",
      ratioText: `${(truth / lie).toFixed(1)} : 1`,
      label: "Truth Favored",
    };
  }
  return {
    favored: "EVEN",
    ratioText: "1.0 : 1",
    label: "Even / Contested",
  };
}
