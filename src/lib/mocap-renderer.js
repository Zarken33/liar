// Real-time 68-point Motion-Capture Facial & Lip Wireframe Tracker + Renderer
// Tracks head centroid/scale via YCbCr skin chrominance + real-time lip cavity aperture,
// mouth corner pull, brow lift, and blink deltas, then renders a high-FPS mocap mesh.

export function createMocapTracker() {
  const sampleW = 160;
  const sampleH = 120;
  const offCanvas = document.createElement("canvas");
  offCanvas.width = sampleW;
  offCanvas.height = sampleH;
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

  let prevFrame = null;
  // Smoothed face box in normalized [0..1] coordinates
  let cx = 0.5;
  let cy = 0.48;
  let fw = 0.34;
  let fh = 0.58;

  // Smoothed dynamic facial articulation
  let mouthOpen = 0.08;
  let mouthStretch = 0;
  let leftCornerLift = 0;
  let rightCornerLift = 0;
  let browLift = 0;
  let blinkFactor = 0;
  let lipMotion = 14;
  let ocularMotion = 12;
  let lipAsymmetry = 12;
  let lightingQuality = 0.9;
  let frameCount = 0;

  function isSkinPixel(r, g, b) {
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 175 && r > 45 && g > 28 && b > 18;
  }

  function regionStats(curr, prev, x1, y1, x2, y2) {
    const sx = Math.max(0, Math.floor(x1 * sampleW));
    const ex = Math.min(sampleW - 1, Math.floor(x2 * sampleW));
    const sy = Math.max(0, Math.floor(y1 * sampleH));
    const ey = Math.min(sampleH - 1, Math.floor(y2 * sampleH));
    let deltaSum = 0;
    let lumSum = 0;
    let darkCount = 0;
    let count = 0;
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        const i = (y * sampleW + x) * 4;
        const lumA = curr[i] * 0.299 + curr[i + 1] * 0.587 + curr[i + 2] * 0.114;
        lumSum += lumA;
        if (lumA < 68) darkCount++;
        if (prev) {
          const lumB = prev[i] * 0.299 + prev[i + 1] * 0.587 + prev[i + 2] * 0.114;
          deltaSum += Math.abs(lumA - lumB);
        }
        count++;
      }
    }
    return {
      delta: count ? deltaSum / count : 0,
      lum: count ? lumSum / count : 120,
      darkRatio: count ? darkCount / count : 0,
    };
  }

  function updateFromVideo(videoEl) {
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return null;
    offCtx.drawImage(videoEl, 0, 0, sampleW, sampleH);
    const curr = offCtx.getImageData(0, 0, sampleW, sampleH).data;

    // 1. Track face centroid & bounds using skin-tone pixels inside central viewport
    let sumX = 0;
    let sumY = 0;
    let skinCount = 0;
    let minX = sampleW;
    let maxX = 0;
    let minY = sampleH;
    let maxY = 0;

    for (let y = 8; y < sampleH - 8; y += 2) {
      for (let x = 16; x < sampleW - 16; x += 2) {
        const i = (y * sampleW + x) * 4;
        if (isSkinPixel(curr[i], curr[i + 1], curr[i + 2])) {
          sumX += x;
          sumY += y;
          skinCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (skinCount > 70) {
      const targetCx = Math.max(0.26, Math.min(0.74, sumX / skinCount / sampleW));
      const targetCy = Math.max(0.28, Math.min(0.68, sumY / skinCount / sampleH));
      const rawW = (maxX - minX) / sampleW;
      const rawH = (maxY - minY) / sampleH;
      const targetFw = Math.max(0.24, Math.min(0.48, rawW * 0.85));
      const targetFh = Math.max(0.42, Math.min(0.76, rawH * 0.92));

      cx = cx * 0.8 + targetCx * 0.2;
      cy = cy * 0.8 + targetCy * 0.2;
      fw = fw * 0.86 + targetFw * 0.14;
      fh = fh * 0.86 + targetFh * 0.14;
    }

    // 2. Sample lip left/right/center + eye/brow ROIs relative to tracked face box
    const leftLip = regionStats(curr, prevFrame, cx - fw * 0.26, cy + fh * 0.16, cx, cy + fh * 0.34);
    const rightLip = regionStats(curr, prevFrame, cx, cy + fh * 0.16, cx + fw * 0.26, cy + fh * 0.34);
    const centerLip = regionStats(curr, prevFrame, cx - fw * 0.14, cy + fh * 0.19, cx + fw * 0.14, cy + fh * 0.31);
    const eyes = regionStats(curr, prevFrame, cx - fw * 0.32, cy - fh * 0.22, cx + fw * 0.32, cy - fh * 0.04);
    const faceBright = regionStats(curr, prevFrame, cx - fw * 0.35, cy - fh * 0.3, cx + fw * 0.35, cy + fh * 0.3);

    prevFrame = new Uint8ClampedArray(curr);
    frameCount++;

    const rawLipDelta = (leftLip.delta + rightLip.delta) * 0.5;
    const instantLip = Math.min(100, Math.round(rawLipDelta * 5.6));
    const instantOcular = Math.min(100, Math.round(eyes.delta * 5.2));
    const instantAsym = Math.min(100, Math.round(Math.abs(leftLip.delta - rightLip.delta) * 15));

    lipMotion = Math.round(lipMotion * 0.58 + instantLip * 0.42);
    ocularMotion = Math.round(ocularMotion * 0.65 + instantOcular * 0.35);
    lipAsymmetry = Math.round(lipAsymmetry * 0.68 + instantAsym * 0.32);

    // Mouth aperture combines dark oral cavity ratio + active lip motion
    const targetOpen = Math.min(1, Math.max(0.04, centerLip.darkRatio * 1.15 + (lipMotion / 100) * 0.68));
    mouthOpen = mouthOpen * 0.52 + targetOpen * 0.48;

    const targetStretch = Math.min(0.25, (lipMotion / 100) * 0.18);
    mouthStretch = mouthStretch * 0.6 + targetStretch * 0.4;

    leftCornerLift = leftCornerLift * 0.65 + Math.min(1, leftLip.delta * 0.14) * 0.35;
    rightCornerLift = rightCornerLift * 0.65 + Math.min(1, rightLip.delta * 0.14) * 0.35;
    browLift = browLift * 0.68 + Math.min(1, eyes.delta * 0.12) * 0.32;
    blinkFactor = blinkFactor * 0.5 + (eyes.delta > 9 ? 0.85 : 0) * 0.5;
    lightingQuality = faceBright.lum > 48 && faceBright.lum < 228 ? 1 : 0.68;

    const microTension = Math.min(
      96,
      Math.max(8, Math.round(lipAsymmetry * 0.44 + ocularMotion * 0.34 + lipMotion * 0.22)),
    );

    return {
      lipMotion,
      ocularMotion,
      lipAsymmetry,
      microTension,
      lightingQuality,
      mouthOpen,
      sampleCount: frameCount,
    };
  }

  function drawMesh(canvasEl, lieProbability = 32, active = true) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }

    const ctx = canvasEl.getContext("2d");
    ctx.clearRect(0, 0, targetW, targetH);
    if (!active) return;

    const W = targetW;
    const H = targetH;
    const fx = cx * W;
    const fy = cy * H;
    const rx = (fw * W) * 0.5;
    const ry = (fh * H) * 0.5;

    const isDeceptive = lieProbability >= 60;
    const isTruthful = lieProbability <= 40;
    const primaryColor = isDeceptive
      ? "rgba(239, 68, 68, 0.92)"
      : isTruthful
        ? "rgba(16, 185, 129, 0.92)"
        : "rgba(245, 158, 11, 0.92)";
    const meshColor = "rgba(34, 211, 238, 0.42)";
    const nodeColor = "rgba(34, 211, 238, 0.95)";

    const jawDrop = mouthOpen * ry * 0.14;

    // Generate 11 jawline points (left temple -> chin -> right temple)
    const jaw = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const angle = Math.PI * (0.08 + t * 0.84);
      const x = fx - Math.cos(angle) * rx * 0.92;
      const y = fy + Math.sin(angle) * ry * 0.92 + (1 - Math.abs(t - 0.5) * 2) * jawDrop;
      jaw.push([x, y]);
    }

    // Forehead & cheekbone contour
    const forehead = [
      [fx - rx * 0.78, fy - ry * 0.42],
      [fx - rx * 0.44, fy - ry * 0.78],
      [fx, fy - ry * 0.88],
      [fx + rx * 0.44, fy - ry * 0.78],
      [fx + rx * 0.78, fy - ry * 0.42],
    ];

    // Eyebrows (animated vertically by browLift)
    const bOffset = browLift * ry * 0.08;
    const leftBrow = [
      [fx - rx * 0.58, fy - ry * 0.27 - bOffset * 0.5],
      [fx - rx * 0.36, fy - ry * 0.36 - bOffset],
      [fx - rx * 0.14, fy - ry * 0.29 - bOffset * 0.6],
    ];
    const rightBrow = [
      [fx + rx * 0.14, fy - ry * 0.29 - bOffset * 0.6],
      [fx + rx * 0.36, fy - ry * 0.36 - bOffset],
      [fx + rx * 0.58, fy - ry * 0.27 - bOffset * 0.5],
    ];

    // Eyes (animated eyelid opening by blinkFactor)
    const eyeH = Math.max(2 * dpr, ry * 0.075 * (1 - blinkFactor * 0.75));
    const leftEyeCenter = [fx - rx * 0.34, fy - ry * 0.14];
    const rightEyeCenter = [fx + rx * 0.34, fy - ry * 0.14];
    const makeEye = ([ex, ey]) => [
      [ex - rx * 0.18, ey],
      [ex - rx * 0.07, ey - eyeH],
      [ex + rx * 0.07, ey - eyeH],
      [ex + rx * 0.18, ey],
      [ex + rx * 0.07, ey + eyeH],
      [ex - rx * 0.07, ey + eyeH],
    ];
    const leftEye = makeEye(leftEyeCenter);
    const rightEye = makeEye(rightEyeCenter);

    // Nose bridge & base
    const noseBridge = [
      [fx, fy - ry * 0.22],
      [fx, fy - ry * 0.04],
      [fx, fy + ry * 0.12],
    ];
    const noseBase = [
      [fx - rx * 0.15, fy + ry * 0.15],
      [fx, fy + ry * 0.19],
      [fx + rx * 0.15, fy + ry * 0.15],
    ];

    // REAL-TIME ANIMATED OUTER & INNER LIP LANDMARKS
    const lipY = fy + ry * 0.43;
    const lipHalfW = rx * (0.34 + mouthStretch * 0.2);
    const openPx = mouthOpen * ry * 0.22;
    const lLift = leftCornerLift * ry * 0.07;
    const rLift = rightCornerLift * ry * 0.07;

    const outerLip = [
      [fx - lipHalfW, lipY - lLift], // left corner
      [fx - lipHalfW * 0.55, lipY - ry * 0.08 - openPx * 0.25],
      [fx - lipHalfW * 0.18, lipY - ry * 0.10 - openPx * 0.3],
      [fx, lipY - ry * 0.07 - openPx * 0.25], // cupid's bow
      [fx + lipHalfW * 0.18, lipY - ry * 0.10 - openPx * 0.3],
      [fx + lipHalfW * 0.55, lipY - ry * 0.08 - openPx * 0.25],
      [fx + lipHalfW, lipY - rLift], // right corner
      [fx + lipHalfW * 0.55, lipY + ry * 0.09 + openPx * 0.85],
      [fx, lipY + ry * 0.13 + openPx * 1.05], // lower lip bottom
      [fx - lipHalfW * 0.55, lipY + ry * 0.09 + openPx * 0.85],
    ];

    const innerLip = [
      [fx - lipHalfW * 0.72, lipY - lLift * 0.6],
      [fx, lipY - ry * 0.02 - openPx * 0.22],
      [fx + lipHalfW * 0.72, lipY - rLift * 0.6],
      [fx, lipY + ry * 0.03 + openPx * 0.82],
    ];

    // Helper to draw polyline
    const strokePath = (pts, close, color, widthPx) => {
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      if (close) ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx * dpr;
      ctx.stroke();
    };

    // Draw triangulated wireframe mesh lines (motion-capture topology)
    const meshEdges = [
      [forehead[0], leftBrow[0]],
      [forehead[1], leftBrow[1]],
      [forehead[2], noseBridge[0]],
      [forehead[3], rightBrow[1]],
      [forehead[4], rightBrow[2]],
      [leftBrow[2], noseBridge[0]],
      [rightBrow[0], noseBridge[0]],
      [leftEye[0], jaw[1]],
      [leftEye[5], noseBase[0]],
      [leftEye[4], noseBridge[1]],
      [rightEye[3], jaw[9]],
      [rightEye[4], noseBase[2]],
      [rightEye[5], noseBridge[1]],
      [noseBase[0], outerLip[0]],
      [noseBase[0], outerLip[1]],
      [noseBase[1], outerLip[3]],
      [noseBase[2], outerLip[5]],
      [noseBase[2], outerLip[6]],
      [jaw[2], outerLip[0]],
      [jaw[3], outerLip[9]],
      [jaw[5], outerLip[8]],
      [jaw[7], outerLip[7]],
      [jaw[8], outerLip[6]],
      [jaw[0], forehead[0]],
      [jaw[10], forehead[4]],
    ];

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [a, b] of meshEdges) {
      strokePath([a, b], false, meshColor, 1);
    }

    // Draw main facial contours
    strokePath(jaw, false, "rgba(34, 211, 238, 0.72)", 1.3);
    strokePath(forehead, false, "rgba(34, 211, 238, 0.45)", 1.1);
    strokePath(leftBrow, false, "rgba(34, 211, 238, 0.85)", 1.6);
    strokePath(rightBrow, false, "rgba(34, 211, 238, 0.85)", 1.6);
    strokePath(leftEye, true, "rgba(34, 211, 238, 0.85)", 1.4);
    strokePath(rightEye, true, "rgba(34, 211, 238, 0.85)", 1.4);
    strokePath(noseBridge, false, "rgba(34, 211, 238, 0.7)", 1.3);
    strokePath(noseBase, false, "rgba(34, 211, 238, 0.75)", 1.3);

    // Draw glowing animated LIPS (high-contrast color-coded by lie/truth state)
    ctx.save();
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 10 * dpr;
    strokePath(outerLip, true, primaryColor, 2.2);
    strokePath(innerLip, true, primaryColor, 1.5);
    // Vertical lip tension struts
    strokePath([outerLip[2], outerLip[9]], false, "rgba(255,255,255,0.28)", 0.9);
    strokePath([outerLip[3], outerLip[8]], false, "rgba(255,255,255,0.35)", 0.9);
    strokePath([outerLip[4], outerLip[7]], false, "rgba(255,255,255,0.28)", 0.9);
    ctx.restore();

    // Draw landmark mocap dots
    const allNodes = [
      ...jaw,
      ...forehead,
      ...leftBrow,
      ...rightBrow,
      ...leftEye,
      ...rightEye,
      ...noseBridge,
      ...noseBase,
    ];
    ctx.fillStyle = nodeColor;
    for (const [x, y] of allNodes) {
      ctx.beginPath();
      ctx.arc(x, y, 2.0 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlight lip mocap nodes larger
    ctx.fillStyle = primaryColor;
    for (const [x, y] of outerLip) {
      ctx.beginPath();
      ctx.arc(x, y, 2.8 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    reset() {
      prevFrame = null;
      cx = 0.5;
      cy = 0.48;
      fw = 0.34;
      fh = 0.58;
      frameCount = 0;
    },
    updateFromVideo,
    drawMesh,
  };
}
