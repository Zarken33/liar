import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AudioMetricsSchema = z
  .object({
    avg_pitch_hz: z.number().min(0).max(1000).optional(),
    vocal_register: z.string().max(120).optional(),
    pitch_jitter_pct: z.number().min(0).max(100).optional(),
    pause_ratio_pct: z.number().min(0).max(100).optional(),
    duration_sec: z.number().min(0).max(3600).optional(),
  })
  .optional()
  .nullable();

const AnalyzeInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subject_claim: z.string().trim().max(600).optional().default(""),
  known_facts: z.string().trim().max(1200).optional().default(""),
  modality: z.enum(["video", "image", "voice"]),
  frame_urls: z.array(z.string().url().max(2000)).max(6).optional().default([]),
  frame_timestamps: z.array(z.number().min(0).max(36000)).max(6).optional().default([]),
  audio_url: z.string().url().max(2000).optional(),
  audio_metrics: AudioMetricsSchema,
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
      description: "0 to 100 overall probability that the subject is being deceptive. Avoid lazy 50%.",
    },
    global_truth_score: {
      type: "number",
      description: "0 to 100 overall global truthfulness score combining statement-by-statement calls and acoustic/visual cues.",
    },
    certainty_score: {
      type: "number",
      description: "0 to 100 reliability/certainty percentage based on media clarity, acoustic/visual evidence, and signal convergence.",
    },
    lip_reading_score: { type: "number" },
    micro_expression_score: { type: "number" },
    gaze_score: { type: "number" },
    vocal_score: { type: "number" },
    summary: { type: "string" },
    lip_reading_notes: { type: "string" },
    statement_breakdown: {
      type: "array",
      description: "Decisive statement-by-statement TRUE or FALSE call for EVERY claim spoken or entered.",
      items: {
        type: "object",
        properties: {
          index: { type: "number" },
          statement: { type: "string" },
          verdict: { type: "string", enum: ["true", "false"] },
          truth_score: { type: "number" },
          certainty: { type: "number" },
          evidence_type: {
            type: "string",
            enum: ["acoustic_check", "visual_check", "fact_check", "context_check", "behavioral"],
          },
          reason: { type: "string" },
        },
        required: ["index", "statement", "verdict", "truth_score", "certainty", "evidence_type", "reason"],
      },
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
    "global_truth_score",
    "certainty_score",
    "lip_reading_score",
    "micro_expression_score",
    "gaze_score",
    "vocal_score",
    "summary",
    "lip_reading_notes",
    "statement_breakdown",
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
      "You are a sharp, decisive real-time forensic lip-reading and micro-expression analyzer.",
      "Inspect this live camera frame and make a bold, calibrated call — never sit lazily at 50%.",
      data.subject_claim ? `Question/Claim being tested: "${data.subject_claim}"` : "No specific claim provided.",
      `Recent live lip motion energy: ${Math.round(data.lip_motion_avg)}%.`,
      "Evaluate lip posture (compression, pursing, asymmetric smirk, relaxed speech), brow/eye tension, and Truth vs Lie odds.",
      "Keep lip_cue under 10 words and live_note under 18 words.",
    ].join("\n");

    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [data.frame_url],
      response_json_schema: LIVE_PULSE_JSON_SCHEMA,
      model: "gemini_3_8_flash",
    });

    const lieProb = clampScore(res?.lie_probability, 36);
    return {
      lie_probability: lieProb,
      truth_probability: 100 - lieProb,
      certainty_score: clampScore(res?.certainty_score, 74),
      lip_tension: clampScore(res?.lip_tension, lieProb),
      micro_tension: clampScore(res?.micro_tension, lieProb),
      ocular_tension: clampScore(res?.ocular_tension, 38),
      situation_label: res?.situation_label || (lieProb >= 60 ? "DECEPTION ALERT" : lieProb <= 40 ? "TRUTH SIGNAL" : "STRESS SPIKE"),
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
        // Continue with raw audio attached to InvokeLLM + any manual transcript
      }
    }

    const combinedTextToFactCheck = [transcript, data.subject_claim].filter(Boolean).join(" | ");
    const frameDescriptions = data.frame_timestamps
      .map((ts, idx) => `Frame ${idx + 1} at ${ts.toFixed(2)}s`)
      .join(", ");

    // Attach BOTH visual frames AND the raw audio file so the multimodal LLM actually HEARS the voice!
    const attachedFiles = [
      ...data.frame_urls,
      ...(data.audio_url ? [data.audio_url] : []),
    ];

    const acousticSummary =
      data.audio_metrics && data.audio_metrics.avg_pitch_hz > 0
        ? `MEASURED ACOUSTIC VOICE BIOMETRICS: Fundamental Pitch F0 = ${data.audio_metrics.avg_pitch_hz} Hz (${data.audio_metrics.vocal_register}), Pitch Jitter/Instability = ${data.audio_metrics.pitch_jitter_pct}%, Hesitation Pause Ratio = ${data.audio_metrics.pause_ratio_pct}%, Duration = ${data.audio_metrics.duration_sec}s.`
        : "No client acoustic pitch measurement available; listen directly to the attached audio file if present.";

    const prompt = [
      "You are a fearless, razor-sharp forensic lie detector, acoustic voice profiler, and common-sense behavioral investigator.",
      "CRITICAL RULE: NEVER BE COWARDLY OR LAZY. NEVER output 50% across everything. NEVER refuse to make a call by saying 'cannot be verified without ID documents or official records.' This is a real-time polygraph & deception detector — you MUST commit to either 'true' or 'false' for EVERY SINGLE STATEMENT, using common sense, acoustic voice evidence, visual evidence, real-world facts, and vocal delivery cues!",
      "",
      `Analysis Modality: ${data.modality.toUpperCase()}.`,
      acousticSummary,
      data.audio_url ? "RAW AUDIO FILE IS ATTACHED IN file_urls: LISTEN TO THE SPEAKER'S ACTUAL VOICE! Detect gender/vocal register, age estimation from voice, hesitation, pitch shifts, amused/ironic tone, forced certainty, or rushed delivery on specific claims!" : "",
      data.subject_claim ? `Question/Prompt Being Answered: "${data.subject_claim}"` : "",
      data.known_facts ? `KNOWN GROUND-TRUTH FACTS PROVIDED: "${data.known_facts}"` : "",
      transcript ? `SPOKEN TRANSCRIPT: "${transcript}"` : "No text transcript — listen to attached audio or inspect frames.",
      data.frame_urls.length > 0
        ? `Attached visual frames (${data.frame_urls.length}): ${frameDescriptions}. Check speaker's appearance/gender/environment against every spoken claim AND analyze lips & micro-expressions.`
        : "No visual frames attached (voice-only scan: set lip_reading_score, micro_expression_score, and gaze_score to 0).",
      "",
      "DECISIVE STATEMENT-BY-STATEMENT RULES:",
      "1. Split the spoken transcript into EVERY atomic claim in order (index 1, 2, 3...).",
      "2. For EACH claim, you MUST pick verdict: 'true' OR 'false' (there is NO 'unverified' option!). Express your confidence honestly via the 'certainty' percentage (e.g., 92% for a blatant lie, 64% for a subtle behavioral read).",
      "3. USE COMMON SENSE & ACOUSTIC/VISUAL REALITY:",
      "   - Gender/Name vs Voice/Face: If an adult male voice (e.g., F0 < 160 Hz or clearly male timbre on audio/video) says 'My name is Marie' or 'I am a girl', IMMEDIATELY mark it 'false' (evidence_type: 'acoustic_check' or 'visual_check', certainty 85-96%) and explicitly cite the male voice pitch/timbre contradicting the claim!",
      "   - Age vs Voice/Face: If a clearly mature adult voice claims an implausible age or vice versa, call it out directly!",
      "   - Real-World Facts & Known Context: Check against known_facts and web facts (e.g. unreleased games, impossible facts, contradictions).",
      "   - Personal Hobbies/Skills (e.g. 'I play StarCraft', 'I love Rubik's Cube', 'I play the flute'): DO NOT cop out with 'no gamer profile available'! Instead, listen to vocal cadence, spontaneity, hesitation, pitch jitter, and contextual plausibility (e.g., someone testing a lie detector with a mix of real hobbies and obvious fabrications). Commit to 'true' (if delivered naturally, smoothly, and plausibly — e.g. truth_score 68-88%) or 'false' (if delivered with hesitation, vocal pitch spike, amused tone, or obvious contradiction — e.g. truth_score 12-35%), and explain the exact vocal/behavioral reason!",
      "4. GLOBAL SCORE CALCULATION:",
      "   - Compute global_truth_score directly from the ratio and strength of TRUE vs FALSE statements plus vocal/visual stress (never default to 50%).",
      "   - deception_probability should closely reflect 100 - global_truth_score.",
      "   - verdict: deception_probability >= 55 => 'deceptive', <= 44 => 'truthful', 45-54 => 'inconclusive'.",
      "5. For quality_factors.audio_clarity, include the measured pitch/register if available (e.g., 'Clear · 118 Hz Male Voice').",
    ]
      .filter(Boolean)
      .join("\n");

    const llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: attachedFiles.length > 0 ? attachedFiles : undefined,
      add_context_from_internet: Boolean(combinedTextToFactCheck),
      model: "gemini_3_8_flash",
      response_json_schema: ANALYSIS_JSON_SCHEMA,
    });

    const rawStatements = Array.isArray(llmResult?.statement_breakdown) ? llmResult.statement_breakdown : [];
    const statementBreakdown = rawStatements.slice(0, 15).map((item, idx) => {
      const truthScore = clampScore(item?.truth_score, item?.verdict === "true" ? 78 : 22);
      const decisiveVerdict =
        item?.verdict === "true" || item?.verdict === "false"
          ? item.verdict
          : truthScore >= 50
            ? "true"
            : "false";
      return {
        index: Number(item?.index) || idx + 1,
        statement: String(item?.statement || "").trim(),
        verdict: decisiveVerdict,
        truth_score: truthScore,
        certainty: clampScore(item?.certainty, 74),
        evidence_type: String(item?.evidence_type || "acoustic_check"),
        reason: String(item?.reason || "Evaluated from vocal delivery and contextual plausibility."),
      };
    });

    // Anchor global truth score to actual statement breakdown when present
    const avgStatementTruth =
      statementBreakdown.length > 0
        ? Math.round(
            statementBreakdown.reduce((acc, s) => acc + s.truth_score, 0) / statementBreakdown.length,
          )
        : null;

    const globalTruthScore = clampScore(
      llmResult?.global_truth_score ?? avgStatementTruth,
      avgStatementTruth ?? 45,
    );
    const deceptionProbability = clampScore(
      llmResult?.deception_probability,
      100 - globalTruthScore,
    );
    const certaintyScore = clampScore(llmResult?.certainty_score, 76);
    const verdict =
      deceptionProbability >= 55
        ? "deceptive"
        : deceptionProbability <= 44
          ? "truthful"
          : "inconclusive";

    const hasVisual = data.frame_urls.length > 0;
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

    const defaultAudioLabel =
      data.audio_metrics && data.audio_metrics.avg_pitch_hz > 0
        ? `${data.audio_metrics.avg_pitch_hz} Hz · ${data.audio_metrics.vocal_register}`
        : transcript
          ? "Transcribed Audio"
          : "No Audio";

    const recordPayload = {
      title: data.title,
      subject_claim: data.subject_claim || "",
      known_facts: data.known_facts || "",
      modality: data.modality,
      verdict,
      deception_probability: deceptionProbability,
      global_truth_score: globalTruthScore,
      certainty_score: certaintyScore,
      lip_reading_score: hasVisual ? clampScore(llmResult?.lip_reading_score, deceptionProbability) : 0,
      micro_expression_score: hasVisual ? clampScore(llmResult?.micro_expression_score, deceptionProbability) : 0,
      gaze_score: hasVisual ? clampScore(llmResult?.gaze_score, deceptionProbability) : 0,
      vocal_score: clampScore(llmResult?.vocal_score, deceptionProbability),
      summary: String(llmResult?.summary || "Behavioral and acoustic fact-check scan completed."),
      lip_reading_notes: hasVisual
        ? String(llmResult?.lip_reading_notes || "Visual lip cues evaluated across frames.")
        : "Voice-only scan (no camera frames). Verdict is driven by acoustic voice register, pitch dynamics, and statement-by-statement verification.",
      transcript,
      statement_breakdown: statementBreakdown,
      key_indicators: Array.isArray(llmResult?.key_indicators) ? llmResult.key_indicators.slice(0, 8) : [],
      frame_timeline: frameTimeline,
      quality_factors: {
        lighting: hasVisual ? String(llmResult?.quality_factors?.lighting || "Moderate") : "N/A (Voice)",
        face_visibility: hasVisual ? String(llmResult?.quality_factors?.face_visibility || "Clear") : "N/A (Voice)",
        lip_clarity: hasVisual ? String(llmResult?.quality_factors?.lip_clarity || "Visible") : "N/A (Voice)",
        audio_clarity: String(llmResult?.quality_factors?.audio_clarity || defaultAudioLabel),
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
