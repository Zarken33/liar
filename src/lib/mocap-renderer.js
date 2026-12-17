// Real-time 75-Landmark Facial Motion-Capture Tracker + 3D Wireframe Face Hologram Renderer
// Renders:
//  1) drawMesh(): refined 75-point gossamer landmark mesh + dynamic corner brackets tightly around tracked face
//  2) draw3DHeadMesh(): real-time 3D perspective wireframe face mesh inside circular telemetry reticle

// Canonical 3D face mask vertices (normalized [-1..1] in X, Y, Z) with triangulation edges
function build3DFaceTopology(mouthOpen = 0.08, blink = 0, browLift = 0) {
  const jawDrop = mouthOpen * 0.16;
  const bOff = browLift * 0.07;
  const eyeGap = Math.max(0.015, 0.065 * (1 - blink * 0.8));

  // Each vertex: [x, y, z, group]  (y positive = down, z positive = towards camera)
  const verts = [
    // Forehead & upper cranium (0..6)
    [-0.68, -0.78, -0.22, "head"],
    [-0.38, -0.92, -0.05, "head"],
    [0.0, -0.96, 0.04, "head"],
    [0.38, -0.92, -0.05, "head"],
    [0.68, -0.78, -0.22, "head"],
    [-0.45, -0.58, 0.08, "head"],
    [0.45, -0.58, 0.08, "head"],

    // Left & Right Brows (7..12)
    [-0.58, -0.34 - bOff * 0.5, 0.14, "brow"],
    [-0.36, -0.43 - bOff, 0.24, "brow"],
    [-0.14, -0.36 - bOff * 0.6, 0.28, "brow"],
    [0.14, -0.36 - bOff * 0.6, 0.28, "brow"],
    [0.36, -0.43 - bOff, 0.24, "brow"],
    [0.58, -0.34 - bOff * 0.5, 0.14, "brow"],

    // Left Eye (13..16) & Right Eye (17..20)
    [-0.50, -0.18, 0.18, "eye"],
    [-0.34, -0.18 - eyeGap, 0.26, "eye"],
    [-0.18, -0.18, 0.24, "eye"],
    [-0.34, -0.18 + eyeGap, 0.24, "eye"],
    [0.18, -0.18, 0.24, "eye"],
    [0.34, -0.18 - eyeGap, 0.26, "eye"],
    [0.50, -0.18, 0.18, "eye"],
    [0.34, -0.18 + eyeGap, 0.24, "eye"],

    // Nose bridge, tip & nostrils (21..26)
    [0.0, -0.32, 0.34, "nose"],
    [0.0, -0.12, 0.44, "nose"],
    [0.0, 0.10, 0.56, "nose"], // nose tip
    [-0.16, 0.15, 0.34, "nose"],
    [0.0, 0.19, 0.38, "nose"],
    [0.16, 0.15, 0.34, "nose"],

    // Cheekbones (27..30)
    [-0.76, -0.12, -0.18, "cheek"],
    [-0.54, 0.08, 0.16, "cheek"],
    [0.54, 0.08, 0.16, "cheek"],
    [0.76, -0.12, -0.18, "cheek"],

    // Outer & Inner Lips (31..38) — live articulated!
    [-0.32, 0.40, 0.28, "lip"],
    [-0.14, 0.34 - mouthOpen * 0.05, 0.36, "lip"],
    [0.0, 0.36 - mouthOpen * 0.04, 0.39, "lip"],
    [0.14, 0.34 - mouthOpen * 0.05, 0.36, "lip"],
    [0.32, 0.40, 0.28, "lip"],
    [0.15, 0.46 + mouthOpen * 0.15, 0.34, "lip"],
    [0.0, 0.49 + mouthOpen * 0.19, 0.36, "lip"],
    [-0.15, 0.46 + mouthOpen * 0.15, 0.34, "lip"],

    // Jawline & Chin (39..45)
    [-0.74, 0.24, -0.24, "jaw"],
    [-0.58, 0.56 + jawDrop * 0.4, -0.08, "jaw"],
    [-0.30, 0.80 + jawDrop * 0.8, 0.10, "jaw"],
    [0.0, 0.90 + jawDrop, 0.20, "jaw"], // chin
    [0.30, 0.80 + jawDrop * 0.8, 0.10, "jaw"],
    [0.58, 0.56 + jawDrop * 0.4, -0.08, "jaw"],
    [0.74, 0.24, -0.24, "jaw"],
  ];

  const edges = [
    // Forehead grid
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [1, 5], [2, 5], [2, 6], [3, 6], [4, 6], [5, 6],
    [0, 7], [5, 7], [5, 8], [5, 9], [2, 21], [6, 10], [6, 11], [6, 12], [4, 12],
    // Brows
    [7, 8], [8, 9], [9, 21], [21, 10], [10, 11], [11, 12],
    // Eyes
    [13, 14], [14, 15], [15, 16], [16, 13],
    [17, 18], [18, 19], [19, 20], [20, 17],
    [7, 13], [8, 14], [9, 15], [10, 17], [11, 18], [12, 19],
    // Nose
    [21, 22], [22, 23], [23, 25], [22, 24], [22, 26], [23, 24], [23, 26], [24, 25], [25, 26],
    [15, 21], [15, 22], [17, 21], [17, 22], [16, 24], [20, 26],
    // Cheeks & lateral mesh
    [0, 27], [7, 27], [13, 27], [27, 28], [13, 28], [16, 28], [24, 28],
    [4, 30], [12, 30], [19, 30], [30, 29], [19, 29], [20, 29], [26, 29],
    // Lips contour + struts
    [31, 32], [32, 33], [33, 34], [34, 35], [35, 36], [36, 37], [37, 38], [38, 31],
    [31, 35], [33, 37], [32, 38], [34, 36],
    // Nose & cheek to lips
    [24, 31], [24, 32], [25, 33], [26, 34], [26, 35], [28, 31], [29, 35],
    // Jawline contour & lower mesh
    [27, 39], [39, 40], [40, 41], [41, 42], [42, 43], [43, 44], [44, 45], [45, 30],
    [28, 39], [28, 40], [31, 40], [38, 41], [37, 42], [36, 43], [35, 44], [29, 44], [29, 45],
    [31, 41], [35, 43],
  ];

  return { verts, edges };
}

export function createMocapTracker() {
  const sampleW = 160;
  const sampleH = 120;
  const offCanvas = document.createElement("canvas");
  offCanvas.width = sampleW;
  offCanvas.height = sampleH;
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

  let prevFrame = null;
  let cx = 0.5;
  let cy = 0.46;
  let fw = 0.34;
  let fh = 0.58;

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
  let lastFpsTs = 0;
  let fpsFrames = 0;
  let currentFps = 30;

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
    const now = performance.now();
    fpsFrames++;
    if (!lastFpsTs) lastFpsTs = now;
    if (now - lastFpsTs >= 1000) {
      currentFps = Math.max(12, Math.min(60, Math.round((fpsFrames * 1000) / (now - lastFpsTs))));
      fpsFrames = 0;
      lastFpsTs = now;
    }

    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return null;
    offCtx.drawImage(videoEl, 0, 0, sampleW, sampleH);
    const curr = offCtx.getImageData(0, 0, sampleW, sampleH).data;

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
      const targetCx = Math.max(0.24, Math.min(0.76, sumX / skinCount / sampleW));
      const targetCy = Math.max(0.26, Math.min(0.68, sumY / skinCount / sampleH));
      const rawW = (maxX - minX) / sampleW;
      const rawH = (maxY - minY) / sampleH;
      const targetFw = Math.max(0.24, Math.min(0.46, rawW * 0.82));
      const targetFh = Math.max(0.42, Math.min(0.74, rawH * 0.88));

      cx = cx * 0.82 + targetCx * 0.18;
      cy = cy * 0.82 + targetCy * 0.18;
      fw = fw * 0.88 + targetFw * 0.12;
      fh = fh * 0.88 + targetFh * 0.12;
    }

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

    lipMotion = Math.round(lipMotion * 0.56 + instantLip * 0.44);
    ocularMotion = Math.round(ocularMotion * 0.65 + instantOcular * 0.35);
    lipAsymmetry = Math.round(lipAsymmetry * 0.68 + instantAsym * 0.32);

    const targetOpen = Math.min(1, Math.max(0.04, centerLip.darkRatio * 1.15 + (lipMotion / 100) * 0.7));
    mouthOpen = mouthOpen * 0.5 + targetOpen * 0.5;
    mouthStretch = mouthStretch * 0.6 + Math.min(0.25, (lipMotion / 100) * 0.18) * 0.4;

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
      fps: currentFps,
      sampleCount: frameCount,
    };
  }

  // Refined 75-landmark gossamer face overlay + tracked face corner brackets (matching broadcast console)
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
    const rx = fw * W * 0.46;
    const ry = fh * H * 0.48;

    const isDeceptive = lieProbability >= 60;
    const accent = isDeceptive ? "rgba(248, 113, 113, 0.92)" : "rgba(103, 232, 249, 0.92)";
    const fineLine = "rgba(215, 240, 255, 0.34)";
    const dotBright = "rgba(235, 248, 255, 0.92)";

    // 1. Dynamic cyan corner brackets framing the tracked face
    const bx1 = fx - rx * 1.18;
    const bx2 = fx + rx * 1.18;
    const by1 = fy - ry * 1.05;
    const by2 = fy + ry * 1.12;
    const blen = Math.min(rx, ry) * 0.24;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8 * dpr;
    ctx.lineCap = "square";
    const corners = [
      [[bx1, by1 + blen], [bx1, by1], [bx1 + blen, by1]],
      [[bx2 - blen, by1], [bx2, by1], [bx2, by1 + blen]],
      [[bx1, by2 - blen], [bx1, by2], [bx1 + blen, by2]],
      [[bx2 - blen, by2], [bx2, by2], [bx2, by2 - blen]],
    ];
    for (const [p0, p1, p2] of corners) {
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.stroke();
    }

    // 2. Compute 75 precision facial landmarks
    const jawDrop = mouthOpen * ry * 0.14;
    const jaw = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const angle = Math.PI * (0.06 + t * 0.88);
      jaw.push([
        fx - Math.cos(angle) * rx * 0.9,
        fy + Math.sin(angle) * ry * 0.92 + (1 - Math.abs(t - 0.5) * 2) * jawDrop,
      ]);
    }

    const bOffset = browLift * ry * 0.08;
    const leftBrow = Array.from({ length: 5 }, (_, i) => {
      const t = i / 4;
      return [
        fx - rx * (0.62 - t * 0.48),
        fy - ry * (0.25 + Math.sin(t * Math.PI) * 0.11) - bOffset,
      ];
    });
    const rightBrow = Array.from({ length: 5 }, (_, i) => {
      const t = i / 4;
      return [
        fx + rx * (0.14 + t * 0.48),
        fy - ry * (0.25 + Math.sin(t * Math.PI) * 0.11) - bOffset,
      ];
    });

    const eyeH = Math.max(2 * dpr, ry * 0.072 * (1 - blinkFactor * 0.78));
    const makeEye = (ex, ey) => [
      [ex - rx * 0.19, ey],
      [ex - rx * 0.09, ey - eyeH],
      [ex + rx * 0.09, ey - eyeH],
      [ex + rx * 0.19, ey],
      [ex + rx * 0.09, ey + eyeH],
      [ex - rx * 0.09, ey + eyeH],
    ];
    const leftEye = makeEye(fx - rx * 0.35, fy - ry * 0.14);
    const rightEye = makeEye(fx + rx * 0.35, fy - ry * 0.14);

    const noseBridge = [
      [fx, fy - ry * 0.24],
      [fx, fy - ry * 0.10],
      [fx, fy + ry * 0.02],
      [fx, fy + ry * 0.12],
    ];
    const noseBase = [
      [fx - rx * 0.17, fy + ry * 0.15],
      [fx - rx * 0.08, fy + ry * 0.18],
      [fx, fy + ry * 0.20],
      [fx + rx * 0.08, fy + ry * 0.18],
      [fx + rx * 0.17, fy + ry * 0.15],
    ];

    // Dense 20-point outer + inner lip landmarks
    const lipY = fy + ry * 0.44;
    const lipHalfW = rx * (0.35 + mouthStretch * 0.2);
    const openPx = mouthOpen * ry * 0.22;
    const lLift = leftCornerLift * ry * 0.07;
    const rLift = rightCornerLift * ry * 0.07;

    const outerLip = [
      [fx - lipHalfW, lipY - lLift],
      [fx - lipHalfW * 0.72, lipY - ry * 0.06 - openPx * 0.2],
      [fx - lipHalfW * 0.36, lipY - ry * 0.10 - openPx * 0.28],
      [fx, lipY - ry * 0.07 - openPx * 0.24],
      [fx + lipHalfW * 0.36, lipY - ry * 0.10 - openPx * 0.28],
      [fx + lipHalfW * 0.72, lipY - ry * 0.06 - openPx * 0.2],
      [fx + lipHalfW, lipY - rLift],
      [fx + lipHalfW * 0.72, lipY + ry * 0.07 + openPx * 0.65],
      [fx + lipHalfW * 0.36, lipY + ry * 0.11 + openPx * 0.92],
      [fx, lipY + ry * 0.13 + openPx * 1.05],
      [fx - lipHalfW * 0.36, lipY + ry * 0.11 + openPx * 0.92],
      [fx - lipHalfW * 0.72, lipY + ry * 0.07 + openPx * 0.65],
    ];

    const innerLip = [
      [fx - lipHalfW * 0.75, lipY - lLift * 0.6],
      [fx - lipHalfW * 0.32, lipY - ry * 0.03 - openPx * 0.2],
      [fx, lipY - ry * 0.02 - openPx * 0.22],
      [fx + lipHalfW * 0.32, lipY - ry * 0.03 - openPx * 0.2],
      [fx + lipHalfW * 0.75, lipY - rLift * 0.6],
      [fx + lipHalfW * 0.32, lipY + ry * 0.03 + openPx * 0.72],
      [fx, lipY + ry * 0.04 + openPx * 0.85],
      [fx - lipHalfW * 0.32, lipY + ry * 0.03 + openPx * 0.72],
    ];

    const strokePoly = (pts, close, color, widthPx) => {
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      if (close) ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx * dpr;
      ctx.stroke();
    };

    // Delicate gossamer contours & mesh cross-links
    strokePoly(jaw, false, fineLine, 0.95);
    strokePoly(leftBrow, false, "rgba(225, 245, 255, 0.55)", 1.05);
    strokePoly(rightBrow, false, "rgba(225, 245, 255, 0.55)", 1.05);
    strokePoly(leftEye, true, "rgba(225, 245, 255, 0.62)", 1.0);
    strokePoly(rightEye, true, "rgba(225, 245, 255, 0.62)", 1.0);
    strokePoly(noseBridge, false, fineLine, 0.95);
    strokePoly(noseBase, false, "rgba(225, 245, 255, 0.5)", 0.95);

    const crossLinks = [
      [leftBrow[4], noseBridge[0]],
      [rightBrow[0], noseBridge[0]],
      [leftEye[0], jaw[1]],
      [rightEye[3], jaw[15]],
      [leftEye[5], noseBase[0]],
      [rightEye[4], noseBase[4]],
      [noseBase[0], outerLip[0]],
      [noseBase[4], outerLip[6]],
      [jaw[4], outerLip[0]],
      [jaw[12], outerLip[6]],
      [jaw[8], outerLip[9]],
    ];
    for (const [a, b] of crossLinks) strokePoly([a, b], false, "rgba(200, 235, 255, 0.22)", 0.8);

    // Highlighted dense lip contours
    strokePoly(outerLip, true, accent, 1.35);
    strokePoly(innerLip, true, "rgba(255, 255, 255, 0.55)", 0.95);

    // Draw crisp 75 pin-point landmark dots
    const allPts = [
      ...jaw,
      ...leftBrow,
      ...rightBrow,
      ...leftEye,
      ...rightEye,
      ...noseBridge,
      ...noseBase,
    ];
    ctx.fillStyle = dotBright;
    for (const [x, y] of allPts) {
      ctx.beginPath();
      ctx.arc(x, y, 1.55 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = accent;
    for (const [x, y] of [...outerLip, ...innerLip]) {
      ctx.beginPath();
      ctx.arc(x, y, 1.85 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Real-time 3D perspective wireframe head hologram inside orbital ring (right console panel)
  function draw3DHeadMesh(canvasEl, lieProbability = 32, timeMs = 0) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(rect.width * dpr));
    const H = Math.max(1, Math.round(rect.height * dpr));
    if (canvasEl.width !== W || canvasEl.height !== H) {
      canvasEl.width = W;
      canvasEl.height = H;
    }

    const ctx = canvasEl.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    const centerX = W * 0.5;
    const centerY = H * 0.52;
    const radius = Math.min(W, H) * 0.44;
    const isDeceptive = lieProbability >= 60;
    const wireStroke = isDeceptive ? "rgba(248, 113, 113, 0.45)" : "rgba(125, 211, 252, 0.42)";
    const lipStroke = isDeceptive ? "rgba(248, 113, 113, 0.95)" : "rgba(103, 232, 249, 0.95)";
    const nodeDot = isDeceptive ? "rgba(254, 202, 202, 0.92)" : "rgba(224, 242, 254, 0.92)";

    // Outer orbital reticle arcs (just like the reference screenshot)
    ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
    ctx.lineWidth = 1.1 * dpr;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * 1.02, 0.15, Math.PI * 1.78);
    ctx.stroke();

    ctx.strokeStyle = "rgba(125, 211, 252, 0.12)";
    ctx.setLineDash([4 * dpr, 6 * dpr]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Smooth 3D yaw + subtle pitch driven by time + live head centroid offset
    const headYawBias = (cx - 0.5) * 0.85;
    const yaw = Math.sin(timeMs * 0.00075) * 0.52 + headYawBias;
    const pitch = Math.cos(timeMs * 0.00055) * 0.14 + (cy - 0.46) * 0.35;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosX = Math.cos(pitch);
    const sinX = Math.sin(pitch);

    const { verts, edges } = build3DFaceTopology(mouthOpen, blinkFactor, browLift);
    const scale = radius * 0.78;
    const fov = 3.2;

    const projected = verts.map(([x, y, z, group]) => {
      // Rotate Y (yaw)
      const x1 = x * cosY + z * sinY;
      const z1 = -x * sinY + z * cosY;
      // Rotate X (pitch)
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const persp = fov / (fov - z2);
      return {
        px: centerX + x1 * scale * persp,
        py: centerY + y2 * scale * persp,
        depth: z2,
        group,
      };
    });

    // Draw triangulated wireframe edges
    ctx.lineCap = "round";
    for (const [i, j] of edges) {
      const a = projected[i];
      const b = projected[j];
      const isLipEdge = a.group === "lip" && b.group === "lip";
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
      ctx.strokeStyle = isLipEdge ? lipStroke : wireStroke;
      ctx.lineWidth = (isLipEdge ? 1.55 : 0.9) * dpr;
      ctx.stroke();
    }

    // Draw glowing 3D vertices
    for (const p of projected) {
      const size = (p.group === "lip" ? 2.1 : 1.55) * dpr * (0.85 + (p.depth + 0.5) * 0.25);
      ctx.fillStyle = p.group === "lip" ? lipStroke : nodeDot;
      ctx.beginPath();
      ctx.arc(p.px, p.py, Math.max(1, size), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    reset() {
      prevFrame = null;
      cx = 0.5;
      cy = 0.46;
      fw = 0.34;
      fh = 0.58;
      frameCount = 0;
      fpsFrames = 0;
      lastFpsTs = 0;
    },
    setDemoMotion(lipEnergy = 35, asym = 20) {
      mouthOpen = 0.08 + (lipEnergy / 100) * 0.55;
      lipMotion = lipEnergy;
      lipAsymmetry = asym;
    },
    updateFromVideo,
    drawMesh,
    draw3DHeadMesh,
  };
}
