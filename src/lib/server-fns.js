import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AnalyzeInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subject_claim: z.string().trim().max(600).optional().default(""),
  known_facts: z.string().trim().max(1200).optional().default(""),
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
      description: "0 to 100 overall probability that the subject is being deceptive",
    },
    global_truth_score: {
      type: "number",
      description: "0 to 100 overall global truthfulness score combining statement-by-statement fact checks and behavioral cues",
    },
    certainty_score: {
      type: "number",
      description: "0 to 100 reliability/certainty percentage based on media clarity, fact verifiability, and signal convergence",
    },
    lip_reading_score: { type: "number" },
    micro_expression_score: { type: "number" },
    gaze_score: { type: "number" },
    vocal_score: { type: "number" },
    summary: { type: "string" },
    lip_reading_notes: { type: "string" },
    statement_breakdown: {
      type: "array",
      description: "Atomic statement-by-statement truth/false breakdown of every factual claim spoken or entered",
      items: {
        type: "object",
        properties: {
          index: { type: "number" },
          statement: { type: "string" },
          verdict: { type: "string", enum: ["true", "false", "unverified"] },
          truth_score: { type: "number" },
          certainty: { type: "number" },
          evidence_type: {
            type: "string",
            enum: ["visual_check", "fact_check", "context_check", "behavioral"],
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

    const combinedTextToFactCheck = [transcript, data.subject_claim].filter(Boolean).join(" | ");
    const frameDescriptions = data.frame_timestamps
      .map((ts, idx) => `Frame ${idx + 1} at ${ts.toFixed(2)}s`)
      .join(", ");

    const prompt = [
      "You are an expert forensic behavioral analyst AND rigorous fact-checker specializing in:",
      "A) Statement-by-statement factual verification (real-world web facts, visual camera evidence, and known context).",
      "B) FACS micro-expression analysis, lip-reading & oral micro-cues, ocular/gaze tension, and vocal-linguistic deception analysis.",
      "",
      `Analysis Modality: ${data.modality.toUpperCase()}.`,
      data.subject_claim ? `Subject's Claim / Question Being Tested: "${data.subject_claim}"` : "No separate question provided.",
      data.known_facts ? `GROUND-TRUTH KNOWN FACTS / CONTEXT PROVIDED BY INVESTIGATOR: "${data.known_facts}"` : "No extra investigator ground-truth facts provided.",
      transcript ? `SPOKEN SPEECH TRANSCRIPT: "${transcript}"` : "No spoken audio transcript provided.",
      data.frame_urls.length > 0
        ? `Attached visual frames (${data.frame_urls.length} chronological frames): ${frameDescriptions || "Sequential frames"}. Examine EACH frame carefully for visual fact checks (e.g., speaker's apparent gender/setting/objects vs what they claim) AND lip/micro-expression cues.`
        : "No visual frames attached.",
      "",
      "CRITICAL INSTRUCTIONS FOR STATEMENT-BY-STATEMENT BREAKDOWN:",
      "1. Split the spoken transcript (or subject_claim if no transcript) into EVERY distinct atomic factual claim/statement in order (index 1, 2, 3...).",
      "   For example, 'I am a woman, my name is Mickael, I play the piano, and I love playing GTA 6' splits into 4 separate items in statement_breakdown.",
      "2. For EACH statement, evaluate whether it is 'true', 'false', or 'unverified':",
      "   - First check GROUND-TRUTH KNOWN FACTS if provided (evidence_type: 'context_check'). If a claim directly contradicts known facts (e.g., claims to play a console game when known facts say they don't own that console), mark it 'false' and explain why!",
      "   - Second check VISUAL EVIDENCE from the attached frames if available (evidence_type: 'visual_check'). For example, if the speaker says 'I am a woman' while clearly appearing as a man on camera, or describes a wrong shirt/room, mark it 'false' and explain!",
      "   - Third check REAL-WORLD FACTS using live web knowledge (evidence_type: 'fact_check'). For example, impossible dates, unreleased products/games, wrong geography/history, etc.",
      "   - Fourth check BEHAVIORAL & LINGUISTIC SIGNALS (evidence_type: 'behavioral'): hedging, distancing, lip compression, micro-tension. If a personal claim has no contradicting fact or visual mismatch and shows calm/consistent signals, mark 'true' or 'unverified' honestly with calibrated certainty.",
      "3. Compute global_truth_score (0-100) and deception_probability (0-100, roughly 100 - global_truth_score) by weighting the verified true vs false statements AND the lip/micro-expression/vocal scores.",
      "4. Also complete lip_reading_notes, frame_analysis (0-based frame_index matching each attached image), key_indicators (3-6 items), quality_factors, and calibrated certainty_score (0-100).",
      "5. VERDICT RULES: deception_probability >= 60 => 'deceptive'; <= 38 => 'truthful'; 39-59 => 'inconclusive'.",
      combinedTextToFactCheck ? "Return a complete statement_breakdown array with at least 1 entry per claim." : "If no speech or claim exists, return an empty statement_breakdown array.",
    ].join("\n");

    const llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: data.frame_urls.length > 0 ? data.frame_urls : undefined,
      add_context_from_internet: Boolean(combinedTextToFactCheck),
      model: "gemini_3_8_flash",
      response_json_schema: ANALYSIS_JSON_SCHEMA,
    });

    const rawStatements = Array.isArray(llmResult?.statement_breakdown) ? llmResult.statement_breakdown : [];
    const statementBreakdown = rawStatements.slice(0, 15).map((item, idx) => ({
      index: Number(item?.index) || idx + 1,
      statement: String(item?.statement || "").trim(),
      verdict:
        item?.verdict === "true" || item?.verdict === "false" || item?.verdict === "unverified"
          ? item.verdict
          : "unverified",
      truth_score: clampScore(item?.truth_score, item?.verdict === "true" ? 85 : item?.verdict === "false" ? 15 : 50),
      certainty: clampScore(item?.certainty, 70),
      evidence_type: String(item?.evidence_type || "behavioral"),
      reason: String(item?.reason || "Evaluated against available speech and visual cues."),
    }));

    const deceptionProbability = clampScore(llmResult?.deception_probability, 50);
    const globalTruthScore = clampScore(llmResult?.global_truth_score, 100 - deceptionProbability);
    const certaintyScore = clampScore(llmResult?.certainty_score, 65);
    const verdict =
      llmResult?.verdict === "truthful" || llmResult?.verdict === "deceptive" || llmResult?.verdict === "inconclusive"
        ? llmResult.verdict
        : deceptionProbability >= 60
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
      known_facts: data.known_facts || "",
      modality: data.modality,
      verdict,
      deception_probability: deceptionProbability,
      global_truth_score: globalTruthScore,
      certainty_score: certaintyScore,
      lip_reading_score: clampScore(llmResult?.lip_reading_score, data.modality === "voice" ? 0 : deceptionProbability),
      micro_expression_score: clampScore(llmResult?.micro_expression_score, data.modality === "voice" ? 0 : deceptionProbability),
      gaze_score: clampScore(llmResult?.gaze_score, data.modality === "voice" ? 0 : deceptionProbability),
      vocal_score: clampScore(llmResult?.vocal_score, transcript ? deceptionProbability : 0),
      summary: String(llmResult?.summary || "Behavioral and fact-check scan completed."),
      lip_reading_notes: String(llmResult?.lip_reading_notes || "No visual lip stream available for this scan."),
      transcript,
      statement_breakdown: statementBreakdown,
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
