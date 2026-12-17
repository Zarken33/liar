import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AnalyzeInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subject_claim: z.string().trim().max(500).optional().default(""),
  modality: z.enum(["video", "image", "voice"]),
  frame_urls: z.array(z.string().url().max(2000)).max(6).optional().default([]),
  frame_timestamps: z.array(z.number().min(0).max(36000)).max(6).optional().default([]),
  audio_url: z.string().url().max(2000).optional(),
  manual_transcript: z.string().trim().max(3000).optional().default(""),
});

const LivePulseInputSchema = z.object({
  frame_url: z.string().url().max(2000),
  subject_claim: z.string().trim().max(400).optional().default(""),
  lip_motion_avg: z.number().min(0).max(100).optional().default(40),
});

const LIVE_PULSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    lie_probability: { type: "number" },
    certainty_score: { type: "number" },
    lip_tension: { type: "number" },
    micro_tension: { type: "number" },
    ocular_tension: { type: "number" },
    situation_label: {
      type: "string",
      enum: ["TRUTH SIGNAL", "CALM BASELINE", "STRESS SPIKE", "DECEPTION ALERT"],
    },
    lip_cue: { type: "string" },
    live_note: { type: "string" },
  },
  required: [
    "lie_probability",
    "certainty_score",
    "lip_tension",
    "micro_tension",
    "ocular_tension",
    "situation_label",
    "lip_cue",
    "live_note",
  ],
};

const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["truthful", "inconclusive", "deceptive"],
    },
    deception_probability: {
      type: "number",
      description: "0 to 100 probability that the subject is being deceptive",
    },
    certainty_score: {
      type: "number",
      description: "0 to 100 reliability/certainty percentage based on media clarity, visibility, and signal convergence",
    },
    lip_reading_score: {
      type: "number",
      description: "0 to 100 oral/lip deception stress score (0 if no face/lips visible)",
    },
    micro_expression_score: {
      type: "number",
      description: "0 to 100 facial micro-expression stress score",
    },
    gaze_score: {
      type: "number",
      description: "0 to 100 eye/gaze tension score",
    },
    vocal_score: {
      type: "number",
      description: "0 to 100 vocal and linguistic deception stress score",
    },
    summary: {
      type: "string",
      description: "Clear 2-3 sentence executive verdict explaining the main behavioral evidence",
    },
    lip_reading_notes: {
      type: "string",
      description: "Detailed observations of lip compression, pursed lips, asymmetric smirk, lip-speech mismatch, jaw tension, or mouth micro-movements across frames",
    },
    key_indicators: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: { type: "string" },
          signal: { type: "string" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          timestamp: { type: "string" },
          explanation: { type: "string" },
        },
        required: ["category", "signal", "severity", "timestamp", "explanation"],
      },
    },
    frame_analysis: {
      type: "array",
      items: {
        type: "object",
        properties: {
          frame_index: { type: "number" },
          tension_score: { type: "number" },
          lip_cue: { type: "string" },
          expression_note: { type: "string" },
        },
        required: ["frame_index", "tension_score", "lip_cue", "expression_note"],
      },
    },
    quality_factors: {
      type: "object",
      properties: {
        lighting: { type: "string" },
        face_visibility: { type: "string" },
        lip_clarity: { type: "string" },
        audio_clarity: { type: "string" },
      },
      required: ["lighting", "face_visibility", "lip_clarity", "audio_clarity"],
    },
  },
  required: [
    "verdict",
    "deception_probability",
    "certainty_score",
    "lip_reading_score",
    "micro_expression_score",
    "gaze_score",
    "vocal_score",
    "summary",
    "lip_reading_notes",
    "key_indicators",
    "frame_analysis",
    "quality_factors",
  ],
};

function clampScore(val, fallback = 50) {
  const num = Number(val);
  if (Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export const livePulseAnalyze = createServerFn({ method: "POST" })
  .validator(LivePulseInputSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const prompt = [
      "You are a real-time forensic lip-reading and micro-expression analyzer.",
      "Inspect this single live camera frame rapidly and accurately.",
      data.subject_claim ? `Question/Claim being tested: "${data.subject_claim}"` : "No specific claim provided.",
      `Recent live lip motion energy: ${Math.round(data.lip_motion_avg)}%.`,
      "Evaluate lip posture (compression, pursing, asymmetric smirk, relaxed speech), brow/eye tension, and overall deception vs truthfulness odds.",
      "Be calibrated on certainty_score (lower if face is blurry/dark/not visible, higher if crisp frontal face with clear lips).",
      "Keep lip_cue under 10 words and live_note under 18 words.",
    ].join("\n");

    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [data.frame_url],
      response_json_schema: LIVE_PULSE_JSON_SCHEMA,
      model: "gemini_3_8_flash",
    });

    const lieProb = clampScore(res?.lie_probability, 42);
    return {
      lie_probability: lieProb,
      truth_probability: 100 - lieProb,
      certainty_score: clampScore(res?.certainty_score, 68),
      lip_tension: clampScore(res?.lip_tension, lieProb),
      micro_tension: clampScore(res?.micro_tension, lieProb),
      ocular_tension: clampScore(res?.ocular_tension, 40),
      situation_label: res?.situation_label || (lieProb >= 62 ? "DECEPTION ALERT" : lieProb <= 38 ? "TRUTH SIGNAL" : "STRESS SPIKE"),
      lip_cue: String(res?.lip_cue || "Active oral baseline"),
      live_note: String(res?.live_note || "Monitoring facial micro-expressions and lip alignment."),
    };
  });

export const analyzeDeception = createServerFn({ method: "POST" })
  .validator(AnalyzeInputSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    let transcript = data.manual_transcript || "";

    if (data.audio_url) {
      try {
        const transcribed = await base44.asServiceRole.integrations.Core.TranscribeAudio({
          audio_url: data.audio_url,
        });
        const text = typeof transcribed === "string" ? transcribed : transcribed?.text || "";
        if (text.trim()) {
          transcript = transcript ? `${transcript}\n${text.trim()}` : text.trim();
        }
      } catch {
        // Continue with visual or manual transcript if audio has no speech track
      }
    }

    const frameDescriptions = data.frame_timestamps
      .map((ts, idx) => `Frame ${idx + 1} at ${ts.toFixed(2)}s`)
      .join(", ");

    const prompt = [
      "You are an expert forensic behavioral analyst specializing in FACS micro-expression analysis, lip-reading & oral micro-cues, ocular/gaze tension, and forensic statement/vocal-linguistic analysis.",
      `Analysis Modality: ${data.modality.toUpperCase()}.`,
      data.subject_claim ? `Subject's Claim / Question Being Tested: "${data.subject_claim}"` : "No explicit claim provided; evaluate general stress, incongruence, and concealment cues.",
      data.frame_urls.length > 0
        ? `Attached visual frames (${data.frame_urls.length} chronological frames): ${frameDescriptions || "Sequential frames"}. Examine EACH frame carefully in chronological order for frame-by-frame deltas.`
        : "No visual frames attached (voice/text-only analysis).",
      transcript
        ? `Spoken Transcript: "${transcript}"`
        : "No spoken audio transcript available.",
      "",
      "INSTRUCTIONS:",
      "1. LIP READING & ORAL CUES: Analyze lip compression (disappearing lips), pursed lips, unilateral lip-corner pull (duping delight/contempt), lip biting/licking, jaw clenching, and whether lip posture matches the spoken claim.",
      "2. FRAME-BY-FRAME MICRO-EXPRESSIONS: Track emotional leakage across frames (0-based frame_index matching each attached image). Note brow furrowing, nostril flare, asymmetry, and rapid transitions.",
      "3. OCULAR & GAZE SIGNALS: Evaluate eyelid tension, gaze aversion, blink suppression/bursts, and stare rigidity.",
      "4. VOCAL & LINGUISTIC SIGNALS: If transcript is present, detect hedging ('honestly', 'to tell you the truth'), distancing pronouns, non-contracted denials, excessive qualifiers, or narrative evasion.",
      "5. CALIBRATED CERTAINTY SCORE: Be honest and rigorous with certainty_score (0-100). Lower certainty if lighting is poor, face/lips are occluded or blurry, only 1 modality is present, or signals are ambiguous. Higher certainty (75-94%) when multiple crisp frames + clear lips + transcript converge.",
      "6. VERDICT RULES: deception_probability >= 62 => 'deceptive'; <= 38 => 'truthful'; 39-61 => 'inconclusive'.",
      "7. Return strictly valid JSON matching the schema. Include 3 to 6 concrete key_indicators.",
    ].join("\n");

    const llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: data.frame_urls.length > 0 ? data.frame_urls : undefined,
      response_json_schema: ANALYSIS_JSON_SCHEMA,
    });

    const deceptionProbability = clampScore(llmResult?.deception_probability, 50);
    const certaintyScore = clampScore(llmResult?.certainty_score, 60);
    const verdict =
      llmResult?.verdict === "truthful" || llmResult?.verdict === "deceptive" || llmResult?.verdict === "inconclusive"
        ? llmResult.verdict
        : deceptionProbability >= 62
          ? "deceptive"
          : deceptionProbability <= 38
            ? "truthful"
            : "inconclusive";

    const rawFrames = Array.isArray(llmResult?.frame_analysis) ? llmResult.frame_analysis : [];
    const frameTimeline = data.frame_urls.map((url, idx) => {
      const matched = rawFrames.find((f) => Number(f.frame_index) === idx) || rawFrames[idx] || {};
      return {
        frame_index: idx + 1,
        timestamp_sec: Number((data.frame_timestamps[idx] ?? idx * 1.5).toFixed(2)),
        tension_score: clampScore(matched.tension_score, deceptionProbability),
        lip_cue: String(matched.lip_cue || "Neutral oral baseline"),
        expression_note: String(matched.expression_note || "No acute micro-expression shift detected"),
        thumbnail_url: url,
      };
    });

    const recordPayload = {
      title: data.title,
      subject_claim: data.subject_claim || "",
      modality: data.modality,
      verdict,
      deception_probability: deceptionProbability,
      certainty_score: certaintyScore,
      lip_reading_score: clampScore(llmResult?.lip_reading_score, data.modality === "voice" ? 0 : deceptionProbability),
      micro_expression_score: clampScore(llmResult?.micro_expression_score, data.modality === "voice" ? 0 : deceptionProbability),
      gaze_score: clampScore(llmResult?.gaze_score, data.modality === "voice" ? 0 : deceptionProbability),
      vocal_score: clampScore(llmResult?.vocal_score, transcript ? deceptionProbability : 0),
      summary: String(llmResult?.summary || "Behavioral scan completed."),
      lip_reading_notes: String(llmResult?.lip_reading_notes || "No visual lip stream available for this scan."),
      transcript,
      key_indicators: Array.isArray(llmResult?.key_indicators) ? llmResult.key_indicators.slice(0, 8) : [],
      frame_timeline: frameTimeline,
      quality_factors: {
        lighting: String(llmResult?.quality_factors?.lighting || (data.modality === "voice" ? "N/A (Voice)" : "Moderate")),
        face_visibility: String(llmResult?.quality_factors?.face_visibility || (data.modality === "voice" ? "N/A (Voice)" : "Clear")),
        lip_clarity: String(llmResult?.quality_factors?.lip_clarity || (data.modality === "voice" ? "N/A (Voice)" : "Visible")),
        audio_clarity: String(llmResult?.quality_factors?.audio_clarity || (transcript ? "Transcribed" : "No Audio")),
      },
      frame_count: frameTimeline.length,
    };

    const saved = await base44.entities.DeceptionScan.create(recordPayload);
    return saved;
  });

export const listScans = createServerFn({ method: "GET" })
  .validator(
    z
      .object({
        modality: z.enum(["all", "video", "image", "voice"]).optional(),
        verdict: z.enum(["all", "truthful", "inconclusive", "deceptive"]).optional(),
      })
      .optional(),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const query = {};
    if (data?.modality && data.modality !== "all") query.modality = data.modality;
    if (data?.verdict && data.verdict !== "all") query.verdict = data.verdict;
    const result = await base44.entities.DeceptionScan.filter(query, "-created_date", 50);
    return Array.isArray(result) ? result : result?.items || [];
  });

export const getScan = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    return context
      .getBase44()
      .entities.DeceptionScan.get(data.id)
      .catch((error) => {
        if (error?.status === 404) return null;
        throw error;
      });
  });

export const deleteScan = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    await context.getBase44().entities.DeceptionScan.delete(data.id);
    return { deleted: true, id: data.id };
  });
