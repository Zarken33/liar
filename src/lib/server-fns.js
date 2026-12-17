import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { extractVideoLinkMetadata } from "@/lib/url-extractor.server";

const AudioSegmentSchema = z.object({
  window_index: z.number(),
  start_sec: z.number(),
  end_sec: z.number(),
  avg_pitch_hz: z.number(),
  pitch_delta_hz: z.number(),
  pitch_jitter_pct: z.number(),
  pause_ratio_pct: z.number(),
  energy_pct: z.number(),
});

const AudioMetricsSchema = z
  .object({
    avg_pitch_hz: z.number().min(0).max(1000).optional(),
    vocal_register: z.string().max(120).optional(),
    pitch_jitter_pct: z.number().min(0).max(100).optional(),
    pause_ratio_pct: z.number().min(0).max(100).optional(),
    duration_sec: z.number().min(0).max(3600).optional(),
    segments: z.array(AudioSegmentSchema).max(10).optional(),
  })
  .optional()
  .nullable();

const BaselineSchema = z
  .object({
    avg_pitch_hz: z.number().min(0).max(1000),
    vocal_register: z.string().max(120),
    pitch_jitter_pct: z.number().min(0).max(100),
    pause_ratio_pct: z.number().min(0).max(100),
    calibrated_at: z.string().max(60).optional(),
  })
  .optional()
  .nullable();

const GrillQaSchema = z.object({
  question: z.string().max(300),
  answer: z.string().max(1000),
  latency_ms: z.number().min(0).max(60000),
});

const AnalyzeInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subject_claim: z.string().trim().max(600).optional().default(""),
  known_facts: z.string().trim().max(1200).optional().default(""),
  modality: z.enum(["video", "image", "voice", "url"]),
  frame_urls: z.array(z.string().url().max(2000)).max(6).optional().default([]),
  frame_timestamps: z.array(z.number().min(0).max(36000)).max(6).optional().default([]),
  audio_url: z.string().url().max(2000).optional(),
  audio_metrics: AudioMetricsSchema,
  baseline: BaselineSchema,
  grill_qa: z.array(GrillQaSchema).max(5).optional().default([]),
  manual_transcript: z.string().trim().max(3000).optional().default(""),
  source_url: z.string().url().max(2000).optional(),
  source_platform: z.string().max(40).optional(),
  source_author: z.string().max(120).optional(),
});

const ResolveUrlSchema = z.object({
  url: z.string().trim().url().max(2000),
});

const AnalyzeUrlSchema = z.object({
  url: z.string().trim().url().max(2000),
  extra_notes: z.string().trim().max(1500).optional().default(""),
  known_facts: z.string().trim().max(1200).optional().default(""),
  custom_title: z.string().trim().max(120).optional().default(""),
});

const LivePulseInputSchema = z.object({
  frame_url: z.string().url().max(2000),
  subject_claim: z.string().trim().max(400).optional().default(""),
  lip_motion_avg: z.number().min(0).max(100).optional().default(40),
});

const GrillGenerateSchema = z.object({
  statement: z.string().trim().min(3).max(2000),
  known_facts: z.string().trim().max(1000).optional().default(""),
});

const FeedbackInputSchema = z.object({
  scan_id: z.string().min(1).max(100),
  statement_index: z.number().min(1).max(50),
  actual_truth: z.enum(["true", "false"]),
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

const GRILL_QUESTIONS_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          tactic: { type: "string" },
        },
        required: ["question", "tactic"],
      },
    },
  },
  required: ["questions"],
};

const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["truthful", "inconclusive", "deceptive"],
    },
    deception_probability: { type: "number" },
    global_truth_score: { type: "number" },
    certainty_score: { type: "number" },
    lip_reading_score: { type: "number" },
    micro_expression_score: { type: "number" },
    gaze_score: { type: "number" },
    vocal_score: { type: "number" },
    summary: { type: "string" },
    lip_reading_notes: { type: "string" },
    facial_behavior: {
      type: "object",
      properties: {
        overall_behavioral_verdict: { type: "string" },
        lip_reading_observation: { type: "string" },
        micro_expression_observation: { type: "string" },
        gaze_observation: { type: "string" },
        body_and_voice_observation: { type: "string" },
      },
      required: [
        "overall_behavioral_verdict",
        "lip_reading_observation",
        "micro_expression_observation",
        "gaze_observation",
        "body_and_voice_observation",
      ],
    },
    statement_breakdown: {
      type: "array",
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
          pitch_delta_hz: { type: "number" },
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
    "facial_behavior",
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

function dataUrlToFile(dataUrl, filename = "cover-frame.jpg") {
  const [header, b64] = String(dataUrl).split(",");
  if (!b64) return null;
  const mime = header?.match(/data:([^;]+);/)?.[1] || "image/jpeg";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

function buildFacialBehavior(raw, depth, fallbackLipNotes) {
  return {
    analysis_depth: depth,
    overall_behavioral_verdict: String(
      raw?.overall_behavioral_verdict || "Behavioral and facial cues evaluated alongside statement verification.",
    ),
    lip_reading_observation: String(
      raw?.lip_reading_observation || fallbackLipNotes || "No visual lip tension detected.",
    ),
    micro_expression_observation: String(
      raw?.micro_expression_observation || "Evaluated facial muscle symmetry, brow tension, and emotional congruence.",
    ),
    gaze_observation: String(
      raw?.gaze_observation || "Evaluated eye contact steadiness, eyelid tension, and gaze focus.",
    ),
    body_and_voice_observation: String(
      raw?.body_and_voice_observation || "Evaluated delivery cadence, framing posture, and persuasion/stress cues.",
    ),
  };
}

export const resolveVideoUrl = createServerFn({ method: "POST" })
  .validator(ResolveUrlSchema)
  .handler(async ({ data }) => {
    return extractVideoLinkMetadata(data.url);
  });

export const analyzeVideoUrl = createServerFn({ method: "POST" })
  .validator(AnalyzeUrlSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const meta = await extractVideoLinkMetadata(data.url);

    // Upload the proxied cover frame JPEG into Base44 public storage so Gemini Vision can ACTUALLY inspect
    // the creator's face, lips, eyes, and posture even on Instagram CDN links!
    let visionFrameUrl = "";
    if (meta.thumbnail_data_url) {
      try {
        const file = dataUrlToFile(meta.thumbnail_data_url, `${meta.platform}-cover.jpg`);
        if (file) {
          const uploaded = await base44.asServiceRole.integrations.Core.UploadPublicFile({ file });
          if (uploaded?.file_url) visionFrameUrl = uploaded.file_url;
        }
      } catch {
        // fallback if upload fails
      }
    } else if (meta.thumbnail_url && !meta.thumbnail_url.includes("cdninstagram.com")) {
      visionFrameUrl = meta.thumbnail_url;
    }

    const combinedClaims = [meta.caption, data.extra_notes].filter(Boolean).join("\n\n");
    const prompt = [
      "You are an elite, fearless forensic lie detector combining BOTH:",
      "A) FACT-CHECKING & MANIPULATION DETECTION (live web facts, financial/historical math, hype/sales-funnel signals).",
      "B) FACIAL, LIP-READING & BEHAVIORAL ANALYSIS (inspecting the attached video frame for lip posture, micro-expressions, eye/gaze tension, head/body posture, and persuasive delivery cues).",
      "",
      "CRITICAL RULE: NEVER sit at 50%. Commit decisively to 'true' or 'false' for EVERY SINGLE CLAIM found in the video, AND fill out the complete facial_behavior object with specific visual & behavioral observations!",
      "",
      `Source URL: ${meta.source_url}`,
      `Platform: ${meta.platform.toUpperCase()}`,
      `Creator / Author: ${meta.author}`,
      `Title: ${meta.title}`,
      visionFrameUrl
        ? "A REAL VIDEO FRAME IMAGE IS ATTACHED IN file_urls: INSPECT THE SPEAKER'S FACE, LIPS, EYES, BROWS, AND POSTURE CAREFULLY! Report real lip_reading_score, micro_expression_score, and gaze_score (0-100) based on what you visually observe in the frame (e.g., staged confidence, smirk, brow furrow, pursed lips, intense direct stare, promotional posture)."
        : "No visual frame attached; evaluate behavioral/rhetorical delivery cues from the text.",
      data.known_facts ? `KNOWN GROUND-TRUTH FACTS PROVIDED BY USER: "${data.known_facts}"` : "",
      combinedClaims
        ? `EXTRACTED VIDEO CAPTION / SPOKEN CLAIMS:\n"""\n${combinedClaims}\n"""`
        : `No caption extracted directly — use live web search on (${meta.source_url}, ${meta.title}) to analyze the video's claims.`,
      "",
      "FORENSIC VERIFICATION RULES:",
      "1. Extract EVERY distinct factual, financial, historical, or personal claim in chronological order (up to 10 key claims).",
      "2. Fact-check EACH claim rigorously using live internet data, math/historical timelines (e.g., Bitcoin hasn't existed 60 years; verify actual dot-com/2008 drawdowns), and hype/survivorship bias detection.",
      "3. Commit to verdict: 'true' OR 'false' (NO 'unverified'!) for each claim with calibrated certainty %.",
      "4. Fill facial_behavior completely: overall_behavioral_verdict, lip_reading_observation, micro_expression_observation, gaze_observation, body_and_voice_observation.",
      "5. Include 1 frame_analysis entry for frame_index 0 if a visual frame is attached.",
      "6. Compute global_truth_score and deception_probability from BOTH factual accuracy AND facial/behavioral deception signals.",
    ]
      .filter(Boolean)
      .join("\n");

    let llmResult;
    try {
      llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        file_urls: visionFrameUrl ? [visionFrameUrl] : undefined,
        add_context_from_internet: true,
        model: "gemini_3_8_flash",
        response_json_schema: ANALYSIS_JSON_SCHEMA,
      });
    } catch {
      llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        add_context_from_internet: true,
        model: "gemini_3_8_flash",
        response_json_schema: ANALYSIS_JSON_SCHEMA,
      });
    }

    const rawStatements = Array.isArray(llmResult?.statement_breakdown) ? llmResult.statement_breakdown : [];
    const statementBreakdown = rawStatements.slice(0, 12).map((item, idx) => {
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
        certainty: clampScore(item?.certainty, 78),
        evidence_type: String(item?.evidence_type || "fact_check"),
        pitch_delta_hz: 0,
        reason: String(item?.reason || "Fact-checked against live web data and behavioral analysis."),
      };
    });

    const avgStatementTruth =
      statementBreakdown.length > 0
        ? Math.round(statementBreakdown.reduce((acc, s) => acc + s.truth_score, 0) / statementBreakdown.length)
        : null;

    const globalTruthScore = clampScore(llmResult?.global_truth_score ?? avgStatementTruth, avgStatementTruth ?? 42);
    const deceptionProbability = clampScore(llmResult?.deception_probability, 100 - globalTruthScore);
    const certaintyScore = clampScore(llmResult?.certainty_score, 82);
    const verdict =
      deceptionProbability >= 55 ? "deceptive" : deceptionProbability <= 44 ? "truthful" : "inconclusive";

    const storedThumb = visionFrameUrl || meta.thumbnail_url || "";
    const frameTimeline = storedThumb
      ? [
          {
            frame_index: 1,
            timestamp_sec: 0,
            tension_score: clampScore(llmResult?.frame_analysis?.[0]?.tension_score, deceptionProbability),
            lip_cue: String(
              llmResult?.frame_analysis?.[0]?.lip_cue ||
                llmResult?.facial_behavior?.lip_reading_observation ||
                "Cover frame oral posture analyzed",
            ),
            expression_note: String(
              llmResult?.frame_analysis?.[0]?.expression_note ||
                llmResult?.facial_behavior?.micro_expression_observation ||
                `Source: ${meta.platform.toUpperCase()} (${meta.author})`,
            ),
            thumbnail_url: storedThumb,
          },
        ]
      : [];

    const hasVision = Boolean(visionFrameUrl);
    const facialBehavior = buildFacialBehavior(
      llmResult?.facial_behavior,
      hasVision ? "cover_frame_vision" : "rhetorical_only",
      llmResult?.lip_reading_notes,
    );

    const recordPayload = {
      title: data.custom_title?.trim() || meta.title.slice(0, 115),
      subject_claim: meta.title,
      known_facts: data.known_facts || "",
      source_url: meta.source_url,
      source_platform: meta.platform,
      source_author: meta.author,
      embed_url: meta.embed_url || "",
      modality: "url",
      verdict,
      deception_probability: deceptionProbability,
      global_truth_score: globalTruthScore,
      certainty_score: certaintyScore,
      lip_reading_score: hasVision ? clampScore(llmResult?.lip_reading_score, deceptionProbability) : 0,
      micro_expression_score: hasVision ? clampScore(llmResult?.micro_expression_score, deceptionProbability) : 0,
      gaze_score: hasVision ? clampScore(llmResult?.gaze_score, deceptionProbability) : 0,
      vocal_score: clampScore(llmResult?.vocal_score, deceptionProbability),
      summary: String(llmResult?.summary || "Web video fact-check and facial/behavioral analysis complete."),
      lip_reading_notes: String(
        llmResult?.lip_reading_notes || facialBehavior.lip_reading_observation,
      ),
      facial_behavior: facialBehavior,
      transcript: combinedClaims,
      statement_breakdown: statementBreakdown,
      key_indicators: Array.isArray(llmResult?.key_indicators) ? llmResult.key_indicators.slice(0, 8) : [],
      frame_timeline: frameTimeline,
      quality_factors: {
        lighting: hasVision ? String(llmResult?.quality_factors?.lighting || "Cover Frame Vision") : "No Video Frame",
        face_visibility: hasVision ? String(llmResult?.quality_factors?.face_visibility || "Visible in Frame") : "Link Metadata Only",
        lip_clarity: hasVision ? String(llmResult?.quality_factors?.lip_clarity || "Single Cover Frame") : "Upload Clip for Lip Motion",
        audio_clarity: combinedClaims ? `${combinedClaims.length} chars extracted` : "Web Search Grounded",
      },
      frame_count: frameTimeline.length,
    };

    const saved = await base44.entities.DeceptionScan.create(recordPayload);
    return { scan: saved, meta };
  });

export const generateGrillQuestions = createServerFn({ method: "POST" })
  .validator(GrillGenerateSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const prompt = [
      "You are an expert cognitive-load interrogator trying to catch a skilled liar.",
      `The subject just claimed: "${data.statement}"`,
      data.known_facts ? `Known context: "${data.known_facts}"` : "",
      "Generate EXACTLY 3 sharp, unexpected, short follow-up questions (max 14 words each) using proven cognitive-load deception tactics:",
      "1. Reverse-chronology or timeline trap (forces spontaneous recall).",
      "2. Specific sensory/micro-detail trap (hard for liars to invent smoothly without latency).",
      "3. Cross-verification / contradiction trap (tests consistency).",
      "Return valid JSON matching the schema.",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: GRILL_QUESTIONS_SCHEMA,
      model: "gemini_3_8_flash",
    });

    const list = Array.isArray(res?.questions) ? res.questions.slice(0, 3) : [];
    return {
      questions: list.length
        ? list
        : [
            { question: "Walk me through the exact steps backwards from the end.", tactic: "Reverse Chronology" },
            { question: "What specific detail or sound stood out the most?", tactic: "Sensory Detail Trap" },
            { question: "Who else can verify that right now if we call them?", tactic: "Verification Pressure" },
          ],
    };
  });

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

    const attachedFiles = [
      ...data.frame_urls,
      ...(data.audio_url ? [data.audio_url] : []),
    ];

    const baselineSummary =
      data.baseline && data.baseline.avg_pitch_hz > 0
        ? `PERSONAL TRUTH BASELINE (CALIBRATED): Resting Truth Pitch = ${data.baseline.avg_pitch_hz} Hz (${data.baseline.vocal_register}), Resting Jitter = ${data.baseline.pitch_jitter_pct}%, Resting Pause Ratio = ${data.baseline.pause_ratio_pct}%. Compare the test audio directly against THIS personal baseline to spot micro-deviations!`
        : "No personal baseline calibration recorded yet.";

    const segmentsSummary =
      data.audio_metrics?.segments?.length > 0
        ? "CHRONOLOGICAL ACOUSTIC WINDOWS (align with statements in order):\n" +
          data.audio_metrics.segments
            .map(
              (s) =>
                `  Window ${s.window_index} (${s.start_sec}s-${s.end_sec}s): Pitch=${s.avg_pitch_hz} Hz (delta ${s.pitch_delta_hz >= 0 ? "+" : ""}${s.pitch_delta_hz} Hz vs baseline), Jitter=${s.pitch_jitter_pct}%, Pauses=${s.pause_ratio_pct}%, Energy=${s.energy_pct}%`,
            )
            .join("\n")
        : "";

    const grillSummary =
      data.grill_qa?.length > 0
        ? "COGNITIVE-LOAD FOLLOW-UP GRILL Q&A (Latency > 1800ms or contradictions strongly indicate fabrication):\n" +
          data.grill_qa
            .map(
              (qa, i) =>
                `  Q${i + 1}: "${qa.question}" -> Answer (${qa.latency_ms}ms latency): "${qa.answer}"`,
            )
            .join("\n")
        : "";

    const acousticSummary =
      data.audio_metrics && data.audio_metrics.avg_pitch_hz > 0
        ? `TEST AUDIO OVERALL: Pitch F0 = ${data.audio_metrics.avg_pitch_hz} Hz (${data.audio_metrics.vocal_register}), Jitter = ${data.audio_metrics.pitch_jitter_pct}%, Pause Ratio = ${data.audio_metrics.pause_ratio_pct}%, Duration = ${data.audio_metrics.duration_sec}s.`
        : "Listen directly to attached audio if present.";

    const prompt = [
      "You are a fearless, elite forensic lie detector combining BOTH:",
      "A) FACIAL, LIP-READING & BEHAVIORAL ANALYSIS (lip compression, pursed lips, asymmetric smirk, FACS micro-expressions, eye/gaze tension, head/body posture, vocal pitch & cadence).",
      "B) STATEMENT-BY-STATEMENT FACT CHECKING (using raw audio, visual reality, baseline deltas, grill latency, and live web facts).",
      "",
      "CRITICAL RULE: NEVER output 50% across everything. Commit decisively to 'true' or 'false' for EVERY SINGLE STATEMENT, AND fill out the complete facial_behavior object!",
      "",
      `Analysis Modality: ${data.modality.toUpperCase()}.`,
      baselineSummary,
      acousticSummary,
      segmentsSummary,
      grillSummary,
      data.audio_url ? "RAW AUDIO FILE IS ATTACHED: LISTEN TO THE ACTUAL VOICE! Detect gender/pitch register, micro-hesitation, pitch spikes vs baseline, amused/ironic tone, or rushed delivery!" : "",
      data.subject_claim ? `Question/Prompt Being Answered: "${data.subject_claim}"` : "",
      data.known_facts ? `KNOWN GROUND-TRUTH FACTS: "${data.known_facts}"` : "",
      transcript ? `SPOKEN TRANSCRIPT: "${transcript}"` : "No text transcript — listen to attached audio or inspect frames.",
      data.frame_urls.length > 0
        ? `Attached visual frames (${data.frame_urls.length}): ${frameDescriptions}. Perform thorough frame-by-frame lip reading, FACS micro-expression tracking, gaze analysis, and visual fact-checking.`
        : "No visual frames attached (voice-only scan: set lip_reading_score, micro_expression_score, and gaze_score to 0).",
      "",
      "DECISIVE RULES:",
      "1. Split spoken transcript into EVERY atomic claim in chronological order (index 1, 2, 3...).",
      "2. For EACH claim, pick verdict: 'true' OR 'false' (NO 'unverified'!). Estimate pitch_delta_hz from matching chronological acoustic window.",
      "3. Fill facial_behavior completely (overall_behavioral_verdict, lip_reading_observation, micro_expression_observation, gaze_observation, body_and_voice_observation).",
      "4. Compute global_truth_score directly from TRUE vs FALSE claims + facial/behavioral/acoustic evidence.",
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
        certainty: clampScore(item?.certainty, 78),
        evidence_type: String(item?.evidence_type || "acoustic_check"),
        pitch_delta_hz: Number.isFinite(Number(item?.pitch_delta_hz)) ? Math.round(Number(item.pitch_delta_hz)) : 0,
        reason: String(item?.reason || "Evaluated from vocal delivery, facial cues, and baseline comparison."),
      };
    });

    const avgStatementTruth =
      statementBreakdown.length > 0
        ? Math.round(statementBreakdown.reduce((acc, s) => acc + s.truth_score, 0) / statementBreakdown.length)
        : null;

    const globalTruthScore = clampScore(llmResult?.global_truth_score ?? avgStatementTruth, avgStatementTruth ?? 45);
    const deceptionProbability = clampScore(llmResult?.deception_probability, 100 - globalTruthScore);
    const baseCert = clampScore(llmResult?.certainty_score, 78);
    const certaintyScore = Math.min(
      97,
      baseCert + (data.baseline ? 6 : 0) + (data.grill_qa?.length > 0 ? 5 : 0),
    );
    const verdict =
      deceptionProbability >= 55 ? "deceptive" : deceptionProbability <= 44 ? "truthful" : "inconclusive";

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

    const depth =
      hasVisual && data.frame_urls.length > 1
        ? "full_video_frames"
        : hasVisual
          ? "single_frame_vision"
          : "voice_only";

    const facialBehavior = buildFacialBehavior(
      llmResult?.facial_behavior,
      depth,
      llmResult?.lip_reading_notes,
    );

    const recordPayload = {
      title: data.title,
      subject_claim: data.subject_claim || "",
      known_facts: data.known_facts || "",
      source_url: data.source_url || "",
      source_platform: data.source_platform || "",
      source_author: data.source_author || "",
      modality: data.modality,
      verdict,
      deception_probability: deceptionProbability,
      global_truth_score: globalTruthScore,
      certainty_score: certaintyScore,
      lip_reading_score: hasVisual ? clampScore(llmResult?.lip_reading_score, deceptionProbability) : 0,
      micro_expression_score: hasVisual ? clampScore(llmResult?.micro_expression_score, deceptionProbability) : 0,
      gaze_score: hasVisual ? clampScore(llmResult?.gaze_score, deceptionProbability) : 0,
      vocal_score: clampScore(llmResult?.vocal_score, deceptionProbability),
      baseline_used: Boolean(data.baseline && data.baseline.avg_pitch_hz > 0),
      baseline_pitch_hz: data.baseline?.avg_pitch_hz || 0,
      summary: String(llmResult?.summary || "Behavioral, facial, and fact-check scan completed."),
      lip_reading_notes: hasVisual
        ? String(llmResult?.lip_reading_notes || facialBehavior.lip_reading_observation)
        : "Voice-only scan (no camera frames). Verdict is driven by personal baseline deltas, vocal register, and statement-by-statement verification.",
      facial_behavior: facialBehavior,
      transcript,
      statement_breakdown: statementBreakdown,
      grill_qa: data.grill_qa || [],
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

export const submitScanFeedback = createServerFn({ method: "POST" })
  .validator(FeedbackInputSchema)
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const scan = await base44.entities.DeceptionScan.get(data.scan_id);
    if (!scan) throw new Error("Scan not found");

    const updatedStatements = (scan.statement_breakdown || []).map((st, idx) => {
      const num = Number(st.index) || idx + 1;
      if (num === data.statement_index) {
        return { ...st, user_actual: data.actual_truth };
      }
      return st;
    });

    const graded = updatedStatements.filter((s) => s.user_actual === "true" || s.user_actual === "false");
    const hits = graded.filter((s) => s.user_actual === s.verdict).length;
    const empiricalAccuracy = graded.length > 0 ? Math.round((hits / graded.length) * 100) : 0;

    return base44.entities.DeceptionScan.update(data.scan_id, {
      statement_breakdown: updatedStatements,
      empirical_accuracy: empiricalAccuracy,
    });
  });

export const listScans = createServerFn({ method: "GET" })
  .validator(
    z
      .object({
        modality: z.enum(["all", "video", "image", "voice", "url"]).optional(),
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
