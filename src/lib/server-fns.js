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

    const combinedClaims = [meta.caption, data.extra_notes].filter(Boolean).join("\n\n");
    const prompt = [
      "You are an elite, fearless forensic fact-checker, social-media BS detector, and behavioral analyst.",
      "CRITICAL RULE: NEVER be cowardly or sit at 50%. Commit decisively to 'true' or 'false' for EVERY SINGLE CLAIM found in the video caption, speech, or metadata using LIVE WEB SEARCH, historical data, financial/scientific logic, and manipulation/hype detection!",
      "",
      `Source URL: ${meta.source_url}`,
      `Platform: ${meta.platform.toUpperCase()}`,
      `Creator / Author: ${meta.author}`,
      `Title: ${meta.title}`,
      data.known_facts ? `KNOWN GROUND-TRUTH FACTS PROVIDED BY USER: "${data.known_facts}"` : "",
      combinedClaims
        ? `EXTRACTED VIDEO CAPTION / SPOKEN CLAIMS:\n"""\n${combinedClaims}\n"""`
        : `No caption extracted directly from HTML — use live web search on the URL/title (${meta.source_url}, ${meta.title}) to analyze the video's claims!`,
      "",
      "FORENSIC VERIFICATION RULES:",
      "1. Extract EVERY distinct factual, financial, historical, or personal claim from the video in chronological order (index 1, 2, 3..., up to 10 key claims).",
      "2. Fact-check EACH claim rigorously using live internet context:",
      "   - Check market/current-event claims (e.g., is the S&P 500, Nasdaq, or Bitcoin actually crashing around the post date, or exaggerating normal volatility?).",
      "   - Check mathematical/historical impossibilities (e.g., claiming '60 years of historical data across 7 assets' when one of those assets like Bitcoin has only existed ~17 years; checking dot-com / 2008 drawdown percentages accurately).",
      "   - Check unverified influencer hype / sales-funnel red flags (e.g., 'grown my account 4x', 'no emotional decisions', 'comment keyword for free Discord' — evaluate plausibility, cherry-picking, survivorship bias, and deceptive framing!).",
      "3. For EACH claim, commit to verdict: 'true' OR 'false' (NO 'unverified'!) with calibrated certainty % and a sharp 1-2 sentence explanation citing concrete facts.",
      "4. Flag manipulation tactics in key_indicators (e.g., Fear-Mongering Hook, Unverified ROI Claim, Lead-Gen Funnel, Historical Data Overclaim, Contradiction).",
      "5. Compute global_truth_score (0-100) and deception_probability (0-100, roughly 100 - global_truth_score) directly from the true vs false claims and hype/deception signals.",
      "6. For frame_analysis, if a cover image is attached, include 1 entry for frame_index 0 analyzing the speaker's visual framing/expression; otherwise return an empty array.",
    ]
      .filter(Boolean)
      .join("\n");

    let llmResult;
    // Try with thumbnail image if available (YouTube/public images work cleanly; Instagram signed CDN URLs may refuse remote fetch, so fall back smoothly to text+web search!)
    const canAttachThumb = Boolean(meta.thumbnail_url && !meta.thumbnail_url.includes("cdninstagram.com"));
    try {
      llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        file_urls: canAttachThumb ? [meta.thumbnail_url] : undefined,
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
        reason: String(item?.reason || "Fact-checked against live web data and forensic rhetoric analysis."),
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

    const frameTimeline = meta.thumbnail_url
      ? [
          {
            frame_index: 1,
            timestamp_sec: 0,
            tension_score: deceptionProbability,
            lip_cue: String(llmResult?.frame_analysis?.[0]?.lip_cue || "Cover frame / presentation posture"),
            expression_note: String(
              llmResult?.frame_analysis?.[0]?.expression_note ||
                `Source: ${meta.platform.toUpperCase()} (${meta.author})`,
            ),
            thumbnail_url: meta.thumbnail_url,
          },
        ]
      : [];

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
      lip_reading_score: clampScore(llmResult?.lip_reading_score, 0),
      micro_expression_score: clampScore(llmResult?.micro_expression_score, 0),
      gaze_score: clampScore(llmResult?.gaze_score, 0),
      vocal_score: clampScore(llmResult?.vocal_score, deceptionProbability),
      summary: String(llmResult?.summary || "Web video fact-check and manipulation analysis complete."),
      lip_reading_notes: String(
        llmResult?.lip_reading_notes ||
          `Analyzed ${meta.platform.toUpperCase()} link from ${meta.author}. Claims verified with live web search and persuasion/manipulation detection.`,
      ),
      transcript: combinedClaims,
      statement_breakdown: statementBreakdown,
      key_indicators: Array.isArray(llmResult?.key_indicators) ? llmResult.key_indicators.slice(0, 8) : [],
      frame_timeline: frameTimeline,
      quality_factors: {
        lighting: meta.thumbnail_url ? "Cover Frame Extracted" : "Web Metadata Only",
        face_visibility: meta.direct_video_url ? "Direct Video Stream" : `${meta.platform.toUpperCase()} Embed`,
        lip_clarity: meta.direct_video_url ? "Live Mocap Capable" : "Caption + Web Fact Check",
        audio_clarity: combinedClaims ? `${combinedClaims.length} chars extracted` : "Web Search Grounded",
      },
      frame_count: frameTimeline.length,
    };

    const saved = await base44.entities.DeceptionScan.create(recordPayload);
    return {
      scan: saved,
      meta,
    };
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
      "You are a fearless, elite forensic lie detector, acoustic voice profiler, and cognitive-load interrogator.",
      "CRITICAL RULE: NEVER BE COWARDLY OR LAZY. NEVER output 50% across everything. NEVER refuse to make a call. You MUST commit to either 'true' or 'false' for EVERY SINGLE STATEMENT, using personal baseline deltas, chronological pitch windows, raw audio tone, visual evidence, cognitive-load grill answers, real-world facts, and common sense!",
      "",
      `Analysis Modality: ${data.modality.toUpperCase()}.`,
      baselineSummary,
      acousticSummary,
      segmentsSummary,
      grillSummary,
      data.audio_url ? "RAW AUDIO FILE IS ATTACHED: LISTEN TO THE ACTUAL VOICE! Detect gender/pitch register, micro-hesitation, pitch spikes vs baseline, amused/ironic tone, or rushed delivery on specific claims!" : "",
      data.subject_claim ? `Question/Prompt Being Answered: "${data.subject_claim}"` : "",
      data.known_facts ? `KNOWN GROUND-TRUTH FACTS: "${data.known_facts}"` : "",
      transcript ? `SPOKEN TRANSCRIPT: "${transcript}"` : "No text transcript — listen to attached audio or inspect frames.",
      data.frame_urls.length > 0
        ? `Attached visual frames (${data.frame_urls.length}): ${frameDescriptions}. Check visual appearance/gender/environment against every spoken claim AND analyze lips & micro-expressions.`
        : "No visual frames attached (voice-only scan: set lip_reading_score, micro_expression_score, and gaze_score to 0).",
      "",
      "DECISIVE STATEMENT-BY-STATEMENT RULES:",
      "1. Split the spoken transcript into EVERY atomic claim in chronological order (index 1, 2, 3...).",
      "2. For EACH claim, pick verdict: 'true' OR 'false' (NO 'unverified'!). Estimate pitch_delta_hz from the matching chronological acoustic window.",
      "3. USE BASELINE DELTAS, ACOUSTIC REALITY & COGNITIVE LOAD:",
      "   - Gender/Name vs Voice/Face: Adult male voice (F0 < 160 Hz or male timbre) claiming 'Marie' or 'I am a girl' => FALSE (88-96% certainty).",
      "   - Baseline Deviation: If a chronological window shows a pitch spike (+10 Hz or more), jitter jump, or sudden pause hesitation compared to the personal Truth Baseline, weight that statement toward FALSE!",
      "   - Grill Mode Latency & Contradictions: If follow-up answers took >1800ms latency or contradicted the initial claim, flag the related claim FALSE with high certainty!",
      "   - Natural, steady delivery matching the personal baseline with no factual contradiction => TRUE.",
      "4. Compute global_truth_score directly from TRUE vs FALSE claims + behavioral/acoustic evidence. Boost certainty_score (+8-12%) when Personal Baseline or Grill Q&A is present.",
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
        reason: String(item?.reason || "Evaluated from vocal delivery and baseline comparison."),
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
      baseline_used: Boolean(data.baseline && data.baseline.avg_pitch_hz > 0),
      baseline_pitch_hz: data.baseline?.avg_pitch_hz || 0,
      summary: String(llmResult?.summary || "Behavioral and acoustic fact-check scan completed."),
      lip_reading_notes: hasVisual
        ? String(llmResult?.lip_reading_notes || "Visual lip cues evaluated across frames.")
        : "Voice-only scan (no camera frames). Verdict is driven by personal baseline deltas, vocal register, and statement-by-statement verification.",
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
