// Client-side Web Audio API acoustic profiler
// Estimates fundamental vocal pitch (F0 in Hz via autocorrelation), vocal register,
// pitch jitter/instability, and hesitation pause ratio directly from an audio/video file.

function detectPitchAutocorrelation(buf, sampleRate) {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return -1; // silence / unvoiced

  const minLag = Math.floor(sampleRate / 340); // ~340 Hz upper human F0
  const maxLag = Math.floor(sampleRate / 70);  // ~70 Hz lower human F0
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

export async function analyzeAudioAcoustics(file) {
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

    const frameSize = 2048;
    const hop = Math.max(frameSize, Math.floor(channel.length / 90));
    const pitches = [];
    let silentFrames = 0;
    let totalFrames = 0;

    for (let offset = 0; offset + frameSize < channel.length; offset += hop) {
      const slice = channel.subarray(offset, offset + frameSize);
      totalFrames++;
      let rms = 0;
      for (let i = 0; i < slice.length; i += 4) rms += slice[i] * slice[i];
      rms = Math.sqrt(rms / (slice.length / 4));
      if (rms < 0.015) {
        silentFrames++;
        continue;
      }
      const f0 = detectPitchAutocorrelation(slice, sampleRate);
      if (f0 >= 72 && f0 <= 330) {
        pitches.push(f0);
      }
    }

    if (pitches.length < 3) {
      return {
        avg_pitch_hz: 0,
        vocal_register: "Unclear / Quiet Audio",
        pitch_jitter_pct: 0,
        pause_ratio_pct: Math.round((silentFrames / Math.max(1, totalFrames)) * 100),
        duration_sec: Number(decoded.duration.toFixed(1)),
      };
    }

    // Use trimmed median-centered average to ignore octave spikes
    const sorted = [...pitches].sort((a, b) => a - b);
    const trimStart = Math.floor(sorted.length * 0.15);
    const trimEnd = Math.max(trimStart + 1, Math.ceil(sorted.length * 0.85));
    const trimmed = sorted.slice(trimStart, trimEnd);
    const avgHz = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;

    const variance = trimmed.reduce((acc, p) => acc + Math.pow(p - avgHz, 2), 0) / trimmed.length;
    const stdDev = Math.sqrt(variance);
    const jitterPct = Math.min(100, Math.round((stdDev / Math.max(1, avgHz)) * 180));
    const pausePct = Math.round((silentFrames / Math.max(1, totalFrames)) * 100);

    let vocalRegister = "Androgynous / Mid Register";
    if (avgHz < 120) vocalRegister = "Deep Adult Male Voice";
    else if (avgHz < 158) vocalRegister = "Adult Male Voice";
    else if (avgHz < 182) vocalRegister = "Mid / Ambiguous Register";
    else if (avgHz < 245) vocalRegister = "Adult Female Voice";
    else vocalRegister = "High Female / Youth Voice";

    return {
      avg_pitch_hz: Math.round(avgHz),
      vocal_register: vocalRegister,
      pitch_jitter_pct: jitterPct,
      pause_ratio_pct: pausePct,
      duration_sec: Number(decoded.duration.toFixed(1)),
    };
  } catch {
    return null;
  } finally {
    if (audioCtx) audioCtx.close().catch(() => {});
  }
}
