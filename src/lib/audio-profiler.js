// Client-side Web Audio API acoustic profiler + per-window timeline slicer
// Computes overall F0 pitch (Hz), vocal register, jitter, pause ratio, AND
// chronological window-by-window pitch/energy deltas against a personal baseline.

function detectPitchAutocorrelation(buf, sampleRate) {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return -1;

  const minLag = Math.floor(sampleRate / 340);
  const maxLag = Math.floor(sampleRate / 70);
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag && lag < buf.length / 2; lag++) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < buf.length - lag; i += 2) {
      const a = buf[i];
      const b = buf[i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    const score = denom > 0 ? corr / denom : 0;
    if (score > bestCorr) {
      bestCorr = score;
      bestLag = lag;
    }
  }

  if (bestCorr > 0.52 && bestLag > 0) {
    return sampleRate / bestLag;
  }
  return -1;
}

function classifyRegister(avgHz) {
  if (avgHz < 120) return "Deep Adult Male Voice";
  if (avgHz < 158) return "Adult Male Voice";
  if (avgHz < 182) return "Mid / Ambiguous Register";
  if (avgHz < 245) return "Adult Female Voice";
  return "High Female / Youth Voice";
}

function profileChannelSlice(channel, sampleRate) {
  const frameSize = 2048;
  const hop = Math.max(512, Math.floor(channel.length / 28));
  const pitches = [];
  let silentFrames = 0;
  let totalFrames = 0;
  let rmsSum = 0;

  for (let offset = 0; offset + frameSize <= channel.length; offset += hop) {
    const slice = channel.subarray(offset, offset + frameSize);
    totalFrames++;
    let rms = 0;
    for (let i = 0; i < slice.length; i += 4) rms += slice[i] * slice[i];
    rms = Math.sqrt(rms / (slice.length / 4));
    rmsSum += rms;
    if (rms < 0.015) {
      silentFrames++;
      continue;
    }
    const f0 = detectPitchAutocorrelation(slice, sampleRate);
    if (f0 >= 72 && f0 <= 330) pitches.push(f0);
  }

  if (pitches.length < 2) {
    return {
      avg_pitch_hz: 0,
      pitch_jitter_pct: 0,
      pause_ratio_pct: Math.round((silentFrames / Math.max(1, totalFrames)) * 100),
      energy_pct: Math.min(100, Math.round((rmsSum / Math.max(1, totalFrames)) * 320)),
    };
  }

  const sorted = [...pitches].sort((a, b) => a - b);
  const trimStart = Math.floor(sorted.length * 0.15);
  const trimEnd = Math.max(trimStart + 1, Math.ceil(sorted.length * 0.85));
  const trimmed = sorted.slice(trimStart, trimEnd);
  const avgHz = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
  const variance = trimmed.reduce((acc, p) => acc + Math.pow(p - avgHz, 2), 0) / trimmed.length;
  const stdDev = Math.sqrt(variance);

  return {
    avg_pitch_hz: Math.round(avgHz),
    pitch_jitter_pct: Math.min(100, Math.round((stdDev / Math.max(1, avgHz)) * 180)),
    pause_ratio_pct: Math.round((silentFrames / Math.max(1, totalFrames)) * 100),
    energy_pct: Math.min(100, Math.round((rmsSum / Math.max(1, totalFrames)) * 320)),
  };
}

export async function analyzeAudioAcoustics(file, baselinePitchHz = 0) {
  if (!file) return null;
  let audioCtx = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const channel = decoded.getChannelData(0);
    const sampleRate = decoded.sampleRate;
    const duration = Number(decoded.duration.toFixed(1));

    const overall = profileChannelSlice(channel, sampleRate);
    const refHz = baselinePitchHz > 0 ? baselinePitchHz : overall.avg_pitch_hz;

    // Slice into up to 6 chronological windows for per-statement acoustic delta sync
    const numWindows = Math.min(6, Math.max(2, Math.round(duration / 2.5)));
    const winLen = Math.floor(channel.length / numWindows);
    const segments = [];
    for (let i = 0; i < numWindows; i++) {
      const start = i * winLen;
      const end = i === numWindows - 1 ? channel.length : (i + 1) * winLen;
      if (end - start < 2048) continue;
      const stats = profileChannelSlice(channel.subarray(start, end), sampleRate);
      const startSec = Number(((start / channel.length) * duration).toFixed(1));
      const endSec = Number(((end / channel.length) * duration).toFixed(1));
      const deltaHz = stats.avg_pitch_hz > 0 && refHz > 0 ? stats.avg_pitch_hz - refHz : 0;
      segments.push({
        window_index: i + 1,
        start_sec: startSec,
        end_sec: endSec,
        avg_pitch_hz: stats.avg_pitch_hz,
        pitch_delta_hz: Math.round(deltaHz),
        pitch_jitter_pct: stats.pitch_jitter_pct,
        pause_ratio_pct: stats.pause_ratio_pct,
        energy_pct: stats.energy_pct,
      });
    }

    return {
      avg_pitch_hz: overall.avg_pitch_hz,
      vocal_register: overall.avg_pitch_hz > 0 ? classifyRegister(overall.avg_pitch_hz) : "Unclear / Quiet Audio",
      pitch_jitter_pct: overall.pitch_jitter_pct,
      pause_ratio_pct: overall.pause_ratio_pct,
      duration_sec: duration,
      segments,
    };
  } catch {
    return null;
  } finally {
    if (audioCtx) audioCtx.close().catch(() => {});
  }
}

// Optional subtle polygraph audio pulse using Web Audio API (no external audio assets)
export function playPolygraphBeep(isAlert = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isAlert ? "sawtooth" : "sine";
    osc.frequency.setValueAtTime(isAlert ? 680 : 440, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isAlert ? 0.16 : 0.08));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isAlert ? 0.17 : 0.09));
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // ignore audio autoplay restrictions
  }
}
