import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import type {
  BaseVoiceId,
  EmotionIntensity,
  EmotionPreset,
  SynthesizeSpeechRequest,
  VoicePace,
  VoiceWarmth,
} from "./src/types/voice.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Shared Gemini client for multimodal voice profiling
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for Gemini transcription & speech generation models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for Lyria music streaming
const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VALID_BASE_VOICES: ReadonlyArray<BaseVoiceId> = [
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
];

function sanitizeMimeType(rawMime: string): string {
  const base = rawMime.split(";")[0]?.trim().toLowerCase() || "audio/webm";
  if (base === "audio/x-wav") return "audio/wav";
  if (base === "audio/x-m4a" || base === "audio/mp4") return "audio/mp4";
  if (base.startsWith("audio/")) return base;
  return "audio/webm";
}

function detectTextLanguage(text: string): string {
  const persianRegex = /[\u0600-\u06FF]/;
  if (persianRegex.test(text)) {
    return "fa-IR";
  }
  return "en-US";
}

function describePitchShift(pitchShift: number): string {
  if (pitchShift <= -3) return "noticeably deeper, low-pitched chest register";
  if (pitchShift <= -1) return "slightly lower, warmer pitch register";
  if (pitchShift >= 3) return "noticeably brighter, higher pitch register";
  if (pitchShift >= 1) return "slightly lifted, lighter pitch register";
  return "natural baseline pitch register";
}

function describeSpeakingRate(rate: number, fallbackPace: VoicePace): string {
  if (rate <= 0.85) return "slow, deliberate speaking rate (~0.8x speed) with unhurried pauses";
  if (rate < 0.95) return "slightly unhurried, measured speaking rate (~0.9x speed)";
  if (rate >= 1.2) return "brisk, energetic, rapid speaking rate (~1.25x speed)";
  if (rate > 1.07) return "slightly brisk, lively speaking rate (~1.1x speed)";
  const paceMap: Record<VoicePace, string> = {
    slow: "deliberate and unhurried speaking pace",
    moderate: "balanced natural speaking pace (1.0x)",
    fast: "brisk and lively speaking pace",
  };
  return paceMap[fallbackPace] || paceMap.moderate;
}

function describeVoiceAge(age?: string): string {
  switch (age) {
    case "youthful":
      return "bright, youthful, nimble vocal resonance of an early-20s speaker";
    case "young":
      return "fresh, lively, modern young-adult vocal timbre";
    case "mature":
      return "seasoned, distinguished, grounded mature-adult vocal authority";
    default:
      return "";
  }
}

function describeRaspyTexture(raspy?: number): string {
  if (typeof raspy !== "number" || raspy <= 12) return "";
  if (raspy >= 70) {
    return "distinctly gravelly, textured, smoky raspy vocal edge with rich chest grit";
  }
  if (raspy >= 38) {
    return "subtle husky, slightly raspy and textured warm radio edge";
  }
  return "lightly textured, velvet-edged vocal warmth";
}

function describeBreathiness(breathiness?: number): string {
  if (typeof breathiness !== "number" || breathiness <= 15) return "";
  if (breathiness >= 65) {
    return "airy, intimate, breathy close-microphone presence";
  }
  return "gentle natural breath airflow between phrases";
}

function buildStylePrompt(params: {
  voiceDesignPrompt: string;
  emotion: EmotionPreset;
  emotionIntensity?: EmotionIntensity;
  pace: VoicePace;
  pitchShift?: number;
  speakingRate?: number;
  warmth?: VoiceWarmth;
  voiceAge?: string;
  raspyTexture?: number;
  breathiness?: number;
  customStyleNote?: string;
}): string {
  const emotionMap: Record<EmotionPreset, string> = {
    natural: "natural, authentic conversational delivery",
    warm_story: "warm, expressive storytelling tone with gentle emotional cadence",
    news: "clear, poised, articulate broadcast anchor delivery",
    educational: "calm, structured, patient instructional tone",
    energetic: "bright, enthusiastic, engaging high-energy delivery",
    calm_meditative: "soft, soothing, unhurried and peaceful vocal presence",
  };

  const intensityMap: Record<EmotionIntensity, string> = {
    subtle: "subtle and understated emotional inflection",
    balanced: "balanced and natural emotional expressiveness",
    expressive: "rich, vivid, highly expressive emotional nuance",
  };

  const warmthMap: Record<VoiceWarmth, string> = {
    warm: "warm, intimate, rounded vocal timbre",
    neutral: "balanced neutral vocal timbre",
    crisp: "crisp, bright, focused vocal clarity",
  };

  const pitchVal = typeof params.pitchShift === "number" ? params.pitchShift : 0;
  const rateVal = typeof params.speakingRate === "number" ? params.speakingRate : 1.0;

  const ageDesc = describeVoiceAge(params.voiceAge);
  const raspyDesc = describeRaspyTexture(params.raspyTexture);
  const breathDesc = describeBreathiness(params.breathiness);

  const parts = [
    params.voiceDesignPrompt.trim(),
    `Delivery mood: ${emotionMap[params.emotion] || emotionMap.natural} with ${
      intensityMap[params.emotionIntensity || "balanced"]
    }.`,
    `Pitch: ${describePitchShift(pitchVal)}.`,
    `Pacing: ${describeSpeakingRate(rateVal, params.pace)}.`,
    params.warmth ? `Timbre warmth: ${warmthMap[params.warmth]}.` : "",
    ageDesc ? `Speaker age character: ${ageDesc}.` : "",
    raspyDesc ? `Vocal grain & raspiness: ${raspyDesc}.` : "",
    breathDesc ? `Airflow & breathiness: ${breathDesc}.` : "",
  ];

  if (params.customStyleNote && params.customStyleNote.trim().length > 0) {
    parts.push(`Additional direction: ${params.customStyleNote.trim()}.`);
  }

  return parts.filter(Boolean).join(" ");
}

const INLINE_TONE_STYLE_MAP: Record<string, string> = {
  "شاد": "cheerful, upbeat, bright and smiling tone",
  "خوشحال": "happy, joyful, warm and delighted delivery with an audible smile",
  "هیجانی": "excited, thrilling, high-energy and enthusiastic delivery",
  "غمگین": "sad, melancholic, downcast and sorrowful tone",
  "خیلی ناراحت": "deeply upset, heartbroken, heavy-hearted and tearful tone",
  "عصبانی": "angry, firm, tense and sharp-edged delivery",
  "متعجب": "surprised, astonished, wide-eyed inquisitive inflection",
  "امیدوار": "hopeful, uplifting, warm and encouraging tone",
  "آرام": "calm, gentle, soothing and unhurried delivery",
  "جدی": "serious, formal, authoritative and composed delivery",
  "زمزمه": "soft intimate whisper, hushed breathy voice close to the microphone",
  "زمزمه کردن": "soft intimate whisper, hushed breathy voice close to the microphone",
  "بلند و پرقدرت": "loud, projecting, bold and emphatic vocal power",
  "شمرده": "slow, deliberate, carefully articulated word-by-word emphasis",
  "سریع": "fast, brisk and rapid conversational tempo",
  "قصه‌گو": "warm, expressive storytelling narrator tone",
};

const INLINE_BURST_MAP: Record<string, { token: string; styleHint?: string }> = {
  "آه کشیدن": { token: " <breath> ", styleHint: "with a soft, weary sigh" },
  "نفس عمیق": { token: " <breath> " },
  "خنده": { token: " <laugh> " },
  "خنده کوتاه": { token: " <laugh> ", styleHint: "with a light, warm chuckle" },
  "هین": { token: " <gasp> " },
  "مکث کوتاه": { token: "... " },
  "مکث طولانی": { token: "... ... " },
};

interface ParsedSpeechSegment {
  text: string;
  inlineStyle: string | null;
}

function parsePersianTaggedScript(rawText: string): {
  segments: ParsedSpeechSegment[];
  plainTextForLite: string;
  hasInlineTags: boolean;
} {
  const tagRegex = /\[([^\]]+)\]/g;
  const segments: ParsedSpeechSegment[] = [];
  let activeToneStyle: string | null = null;
  let pendingBurstHint: string | null = null;
  let hasInlineTags = false;
  let lastIndex = 0;
  let buffer = "";

  const flushSegment = () => {
    const cleaned = buffer.replace(/\s{2,}/g, " ").trim();
    if (cleaned) {
      const combinedStyle = [activeToneStyle, pendingBurstHint]
        .filter(Boolean)
        .join(", ");
      segments.push({
        text: cleaned,
        inlineStyle: combinedStyle || null,
      });
    }
    buffer = "";
    pendingBurstHint = null;
  };

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(rawText)) !== null) {
    const tagLabel = match[1].trim();
    const before = rawText.slice(lastIndex, match.index);
    buffer += before;
    lastIndex = tagRegex.lastIndex;

    if (tagLabel === "لحن عادی" || tagLabel === "بازگشت به لحن عادی") {
      hasInlineTags = true;
      flushSegment();
      activeToneStyle = null;
    } else if (INLINE_TONE_STYLE_MAP[tagLabel]) {
      hasInlineTags = true;
      flushSegment();
      activeToneStyle = INLINE_TONE_STYLE_MAP[tagLabel];
    } else if (INLINE_BURST_MAP[tagLabel]) {
      hasInlineTags = true;
      const burst = INLINE_BURST_MAP[tagLabel];
      buffer += burst.token;
      if (burst.styleHint) {
        pendingBurstHint = burst.styleHint;
      }
    } else {
      // Unknown bracket tag: strip cleanly so literal brackets aren't read out loud
      buffer += " ";
    }
  }

  buffer += rawText.slice(lastIndex);
  flushSegment();

  const plainTextForLite = rawText
    .replace(/\[([^\]]+)\]/g, (_, label: string) => {
      const trimmed = label.trim();
      if (trimmed === "مکث کوتاه" || trimmed === "مکث طولانی") return "... ";
      return " ";
    })
    .replace(/\s{2,}/g, " ")
    .trim();

  return {
    segments:
      segments.length > 0
        ? segments
        : [{ text: plainTextForLite || rawText, inlineStyle: null }],
    plainTextForLite: plainTextForLite || rawText,
    hasInlineTags,
  };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string };
  const rawMessage = errorObj?.message || "خطای غیرمنتظره در ارتباط با سرویس هوش مصنوعی رخ داد.";
  const status = typeof errorObj?.status === "number" ? errorObj.status : 500;

  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    status === 401 ||
    status === 403
  ) {
    return {
      status: 403,
      message:
        "کلید API معتبر نیست یا تنظیم نشده است. لطفاً در بخش Settings > Secrets کلید Gemini را بررسی کنید.",
    };
  }

  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      message:
        "سهمیه استفاده از سرویس موقتاً تکمیل شده است. لطفاً چند لحظه بعد دوباره تلاش کنید.",
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  // Analyze user's recorded/uploaded voice sample to create a tailored Voice Design profile
  app.post("/api/voice/analyze", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== "string") {
        res.status(400).json({ error: "فایل یا داده صوتی ارسال نشده است." });
        return;
      }

      if (audioBase64.length > 20 * 1024 * 1024) {
        res.status(413).json({
          error: "حجم فایل صوتی بیش از حد مجاز است. لطفاً کلیپی کوتاه‌تر (زیر ۱ دقیقه) انتخاب کنید.",
        });
        return;
      }

      const cleanMime = sanitizeMimeType(mimeType || "audio/webm");

      const analysisPrompt = [
        "Listen carefully to the speaker's voice in this audio clip and create an acoustic voice profile so our TTS engine can closely approximate their vocal persona.",
        "Evaluate:",
        "1) Gender & vocal register to pick the closest base voice from: Kore (warm balanced female), Zephyr (soft gentle female), Puck (bright youthful/mid voice), Charon (deep calm grounded male), Fenrir (strong expressive male).",
        "2) Pitch level (low, medium, high), speaking pace (slow, moderate, fast), and warmth (warm, neutral, crisp).",
        "3) 3 to 4 concise Persian descriptive traits (e.g. 'گرم و صمیمی', 'بم و پرطنین', 'بیان شمرده').",
        "4) A natural 2-sentence Persian summary describing how this voice sounds.",
        "5) A detailed English voiceDesignPrompt (25-45 words) capturing timbre, pitch, resonance, cadence, articulation, breathiness, and accent nuances for speech_metadata.style.",
      ].join("\n");

      const [analysisResult, transcriptResult] = await Promise.allSettled([
        ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: [
            {
              type: "audio",
              data: audioBase64,
              mime_type: cleanMime,
            },
            {
              type: "text",
              text: analysisPrompt,
            },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                suggestedName: {
                  type: "string",
                  description: "Short Persian name for this voice profile, e.g. صدای گرم و رادیویی من",
                },
                recommendedBaseVoice: {
                  type: "string",
                  enum: ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"],
                },
                genderEstimate: {
                  type: "string",
                  enum: ["male", "female", "neutral"],
                },
                pitch: {
                  type: "string",
                  enum: ["low", "medium", "high"],
                },
                pace: {
                  type: "string",
                  enum: ["slow", "moderate", "fast"],
                },
                warmth: {
                  type: "string",
                  enum: ["warm", "neutral", "crisp"],
                },
                toneTraits: {
                  type: "array",
                  items: { type: "string" },
                },
                detectedLanguage: {
                  type: "string",
                  description: "BCP-47 tag like fa-IR or en-US",
                },
                persianSummary: {
                  type: "string",
                  description: "2-sentence Persian summary of the analyzed vocal characteristics.",
                },
                voiceDesignPrompt: {
                  type: "string",
                  description: "Detailed English Voice Design instruction for speech_metadata.style.",
                },
              },
              required: [
                "suggestedName",
                "recommendedBaseVoice",
                "genderEstimate",
                "pitch",
                "pace",
                "warmth",
                "toneTraits",
                "detectedLanguage",
                "persianSummary",
                "voiceDesignPrompt",
              ],
            },
          },
          generation_config: { thinking_level: "low" },
          store: false,
        }),
        audioAi.interactions.create({
          model: "gemini-3.5-transcribe",
          input: [
            {
              type: "audio",
              data: audioBase64,
              mime_type: cleanMime,
            },
            {
              type: "text",
              text: "Transcribe the exact spoken words accurately in their original language.",
            },
          ],
          store: false,
        }),
      ]);

      if (analysisResult.status === "rejected") {
        throw analysisResult.reason;
      }

      const rawJson = analysisResult.value.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson) as {
        suggestedName?: string;
        recommendedBaseVoice?: BaseVoiceId;
        genderEstimate?: "male" | "female" | "neutral";
        pitch?: "low" | "medium" | "high";
        pace?: "slow" | "moderate" | "fast";
        warmth?: "warm" | "neutral" | "crisp";
        toneTraits?: string[];
        detectedLanguage?: string;
        persianSummary?: string;
        voiceDesignPrompt?: string;
      };

      const baseVoice: BaseVoiceId = VALID_BASE_VOICES.includes(
        parsed.recommendedBaseVoice as BaseVoiceId
      )
        ? (parsed.recommendedBaseVoice as BaseVoiceId)
        : "Kore";

      const transcript =
        transcriptResult.status === "fulfilled"
          ? transcriptResult.value.output_text?.trim() || ""
          : "";

      res.json({
        profile: {
          name: parsed.suggestedName || "صدای شخصی من",
          baseVoice,
          genderEstimate: parsed.genderEstimate || "neutral",
          pitch: parsed.pitch || "medium",
          pace: parsed.pace || "moderate",
          warmth: parsed.warmth || "warm",
          toneTraits: Array.isArray(parsed.toneTraits) ? parsed.toneTraits.slice(0, 4) : [],
          detectedLanguage: parsed.detectedLanguage || "fa-IR",
          persianSummary:
            parsed.persianSummary ||
            "ویژگی‌های صوتی شما تحلیل شد و پروفایل متناسب آماده تولید گفتار است.",
          voiceDesignPrompt:
            parsed.voiceDesignPrompt ||
            "Warm, clear, natural conversational voice with balanced cadence and articulate pronunciation.",
        },
        transcript,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Synthesize speech using the user's Voice Profile
  app.post("/api/voice/synthesize", async (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<SynthesizeSpeechRequest>;
      const text = typeof body.text === "string" ? body.text.trim() : "";

      if (!text) {
        res.status(400).json({ error: "لطفاً متنی را برای تبدیل به گفتار وارد کنید." });
        return;
      }

      if (text.length > 4000) {
        res.status(400).json({ error: "طول متن نباید بیشتر از ۴۰۰۰ کاراکتر باشد." });
        return;
      }

      const baseVoice: BaseVoiceId = VALID_BASE_VOICES.includes(body.baseVoice as BaseVoiceId)
        ? (body.baseVoice as BaseVoiceId)
        : "Kore";
      const emotion: EmotionPreset = body.emotion || "natural";
      const pace: VoicePace = body.pace || "moderate";
      const modelMode = body.modelMode === "fast" ? "fast" : "design";
      const modelName =
        modelMode === "fast" ? "gemini-3.8-flash-lite-tts" : "gemini-3.8-flash-tts";
      const language =
        body.language && body.language !== "auto"
          ? body.language
          : detectTextLanguage(text);

      const parsedScript = parsePersianTaggedScript(text);
      // Automatically upgrade to gemini-3.8-flash-tts when inline tags or vocal bursts are present
      const effectiveModelName =
        parsedScript.hasInlineTags ? "gemini-3.8-flash-tts" : modelName;

      const baseStylePrompt = buildStylePrompt({
        voiceDesignPrompt:
          body.voiceDesignPrompt ||
          "Natural, expressive human voice with clear articulation and warm timbre.",
        emotion,
        emotionIntensity: body.emotionIntensity,
        pace,
        pitchShift: body.pitchShift,
        speakingRate: body.speakingRate,
        warmth: body.warmth,
        voiceAge: body.voiceAge,
        raspyTexture: body.raspyTexture,
        breathiness: body.breathiness,
        customStyleNote: body.customStyleNote,
      });

      const speakerInputs = parsedScript.segments.map((seg) => ({
        type: "text" as const,
        text: seg.text,
        annotations: [
          {
            type: "speech_metadata" as const,
            speaker: "Speaker",
            style: seg.inlineStyle
              ? `${baseStylePrompt} Immediate segment shift: ${seg.inlineStyle}.`
              : baseStylePrompt,
          },
        ],
      }));

      let interaction;
      if (effectiveModelName === "gemini-3.8-flash-tts") {
        try {
          interaction = await audioAi.interactions.create({
            model: "gemini-3.8-flash-tts",
            input: speakerInputs,
            response_format: { type: "audio" },
            generation_config: {
              speech_config: {
                speakers: [
                  {
                    speaker: "Speaker",
                    voice: baseVoice,
                  },
                ],
              },
            },
            store: false,
          });
        } catch (primaryErr) {
          // Fallback single-speaker array speech_config signature if required
          interaction = await audioAi.interactions.create({
            model: "gemini-3.8-flash-tts",
            input: [
              {
                type: "text",
                text: parsedScript.segments.map((s) => s.text).join(" "),
                annotations: [
                  {
                    type: "speech_metadata",
                    style: baseStylePrompt,
                  },
                ],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [
                {
                  language,
                  voice: baseVoice,
                },
              ],
            },
            store: false,
          });
          if (!interaction?.output_audio?.data) {
            throw primaryErr;
          }
        }
      } else {
        interaction = await audioAi.interactions.create({
          model: "gemini-3.8-flash-lite-tts",
          input: [
            {
              type: "text",
              text: parsedScript.plainTextForLite,
              annotations: [
                {
                  type: "speech_metadata",
                  style: baseStylePrompt,
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [
              {
                language,
                voice: baseVoice,
              },
            ],
          },
          store: false,
        });
      }

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          error: "مدل خروجی صوتی تولید نکرد. لطفاً متن را بررسی کرده و دوباره تلاش کنید.",
        });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        modelUsed: effectiveModelName,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Suno Style & Structure Engineering grounded in Amard & MiladSuno PDF rules
  app.post("/api/suno/engineer", async (req: Request, res: Response) => {
    try {
      const {
        ideaOrLyrics,
        title,
        isInstrumental,
        sunoVersion,
        preventFinalChorusRepeat,
        promptGallery,
      } = req.body as {
        ideaOrLyrics?: string;
        title?: string;
        isInstrumental?: boolean;
        sunoVersion?: "v6" | "v6.1";
        preventFinalChorusRepeat?: boolean;
        promptGallery?: Array<{
          id: string;
          titleFa: string;
          categoryFa: string;
          bpm: string;
          meter: string;
          moodTagsFa: string[];
          instrumentsFa: string[];
          stylePromptEn: string;
          excludeStylesEn: string;
        }>;
      };

      const inputText = (ideaOrLyrics || "").trim();
      if (!inputText) {
        res.status(400).json({ error: "لطفاً ایده یا شعر خود را وارد کنید." });
        return;
      }

      const galleryDigest = (promptGallery || [])
        .map(
          (p) =>
            `[${p.id}] ${p.titleFa} (${p.categoryFa}, BPM: ${p.bpm}, Meter: ${p.meter}) | Moods: ${p.moodTagsFa.join(", ")} | Instruments: ${p.instrumentsFa.join(", ")} | Style: ${p.stylePromptEn} | Exclude: ${p.excludeStylesEn}`
        )
        .join("\n");

      const systemPrompt = [
        "You are Milad Saadat's senior Persian Music Producer & Suno Style Architect, strictly applying the Amard & MiladSuno 2-file engineering methodology.",
        "CRITICAL RULES:",
        "1. NEVER overwrite or silently mutate the user's original Persian lyrics inside the main lyrics! Preserve every word in structuredLyrics (only insert clean Suno section tags like [Intro | ...], [Verse 1 | ...], [Pre-Chorus | ...], [Chorus | ...], [Bridge | ...], [Final Chorus | ...], [Outro | ...]).",
        "2. If rhyme, meter, syllable crowd, breath placement, or Persian homograph ambiguity (e.g. گُل vs گِل, مَلِک vs مُلک, numbers in digits) needs fixing, output them ONLY as separate optional items in lyricFixes so Milad can approve/reject each fix individually.",
        preventFinalChorusRepeat
          ? "3. IMPORTANT: The user enabled 'Prevent Final Chorus Repetition'. Structure the arrangement with a distinct Final Chorus or Bridge-to-Outro resolution WITHOUT repeating the exact same Chorus twice at the end."
          : "3. Build balanced section flow (Intro -> Verse -> Pre-Chorus -> Chorus -> Bridge -> Final Chorus -> Outro).",
        "4. Apply the 5-Box Contract (سبک، حس، سازها، ریتم، حرکت), Negative Substitution Rule (replace shouting/choir/vocal doubles in excludeStyles with positive solo instrumentation in style), and instrumental space between sung lines (آ۱۲۱).",
        "5. Evaluate ALL prompts in the provided Prompt Gallery for genre, topic, mood, rhythm, and vocal fit. Pick the #1 bestPrompt with score (0-100) and Persian explanation, plus 3 ranked alternatives.",
        "6. Produce 3 distinct ranked song structures in `structures` (all tagged 'پیشنهاد جمینای') with clear Persian explanations of why each structure suits the lyric's emotion and breath.",
        `7. Target Suno engine: ${sunoVersion || "v6"}. Keep finalStylePromptEn crisp, cohesive, and strictly under 950 characters.`,
      ].join("\n");

      const promptBody = [
        title ? `Song Title Hint: ${title}` : "",
        `Mode: ${isInstrumental ? "Instrumental (بی‌کلام)" : "Vocal (با کلام فارسی)"}`,
        `Input Idea or Lyrics:\n${inputText}`,
        `\nAvailable Prompt Gallery:\n${galleryDigest}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        system_instruction: systemPrompt,
        input: promptBody,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              suggestedTitleFa: { type: "string" },
              fiveBoxes: {
                type: "object",
                properties: {
                  styleFa: { type: "string" },
                  moodFa: { type: "string" },
                  instrumentsFa: { type: "string" },
                  rhythmFa: { type: "string" },
                  movementFa: { type: "string" },
                },
                required: ["styleFa", "moodFa", "instrumentsFa", "rhythmFa", "movementFa"],
              },
              bestPrompt: {
                type: "object",
                properties: {
                  promptId: { type: "string" },
                  titleFa: { type: "string" },
                  score: { type: "number" },
                  reasonFa: { type: "string" },
                  stylePromptEn: { type: "string" },
                  excludeStylesEn: { type: "string" },
                  bpm: { type: "string" },
                  meter: { type: "string" },
                },
                required: [
                  "promptId",
                  "titleFa",
                  "score",
                  "reasonFa",
                  "stylePromptEn",
                  "excludeStylesEn",
                  "bpm",
                  "meter",
                ],
              },
              alternatives: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    promptId: { type: "string" },
                    titleFa: { type: "string" },
                    score: { type: "number" },
                    reasonFa: { type: "string" },
                    stylePromptEn: { type: "string" },
                    excludeStylesEn: { type: "string" },
                    bpm: { type: "string" },
                    meter: { type: "string" },
                  },
                  required: [
                    "promptId",
                    "titleFa",
                    "score",
                    "reasonFa",
                    "stylePromptEn",
                    "excludeStylesEn",
                    "bpm",
                    "meter",
                  ],
                },
              },
              structures: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    titleFa: { type: "string" },
                    summaryFa: { type: "string" },
                    reasonFa: { type: "string" },
                    sections: { type: "array", items: { type: "string" } },
                    structuredLyrics: { type: "string" },
                    tag: { type: "string" },
                  },
                  required: [
                    "id",
                    "titleFa",
                    "summaryFa",
                    "reasonFa",
                    "sections",
                    "structuredLyrics",
                    "tag",
                  ],
                },
              },
              lyricFixes: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    category: {
                      type: "string",
                      enum: ["rhyme", "meter", "ambiguity", "breath", "chorus_repeat"],
                    },
                    lineOriginal: { type: "string" },
                    lineSuggested: { type: "string" },
                    reasonFa: { type: "string" },
                  },
                  required: ["id", "category", "lineOriginal", "lineSuggested", "reasonFa"],
                },
              },
              finalStylePromptEn: { type: "string" },
              finalExcludeStylesEn: { type: "string" },
              recommendedSliders: {
                type: "object",
                properties: {
                  styleWeight: { type: "number" },
                  weirdness: { type: "number" },
                  audioInfluence: { type: "number" },
                  bpm: { type: "number" },
                  meter: { type: "string" },
                },
                required: ["styleWeight", "weirdness", "audioInfluence", "bpm", "meter"],
              },
              pronunciationChecklistFa: { type: "array", items: { type: "string" } },
            },
            required: [
              "suggestedTitleFa",
              "fiveBoxes",
              "bestPrompt",
              "alternatives",
              "structures",
              "lyricFixes",
              "finalStylePromptEn",
              "finalExcludeStylesEn",
              "recommendedSliders",
              "pronunciationChecklistFa",
            ],
          },
        },
        generation_config: { thinking_level: "medium" },
        store: false,
      });

      const raw = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (Array.isArray(parsed.lyricFixes)) {
        parsed.lyricFixes = parsed.lyricFixes.map((item: Record<string, unknown>) => ({
          ...item,
          applied: false,
        }));
      }
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Gemini 4 Audio Listener & Word-by-Word QA Evaluator (30+25+20+15+10 Rubric)
  app.post("/api/suno/qa-listen", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType, approvedLyrics, stylePrompt } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        approvedLyrics?: string;
        stylePrompt?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "فایل صوتی برای شنیدن و ارزیابی ارسال نشده است." });
        return;
      }

      const cleanMime = sanitizeMimeType(mimeType || "audio/wav");
      const qaPrompt = [
        "Listen carefully word-by-word to this Persian music/vocal track and evaluate it strictly against the approved lyrics and target style using MiladSuno's 100-point QA rubric:",
        "1. تلفظ، تکیه و وضوح فارسی (max 30 points)",
        "2. وفاداری ملودی و ساختار (max 25 points)",
        "3. اصالت رنگ ساز و سبک (max 20 points)",
        "4. کیفیت وکال و بیان (max 15 points)",
        "5. میکس، نویز و وضوح (max 10 points)",
        "Total >= 85 passes ONLY if there are no critical Persian mispronunciations, unwanted choir/double vocal, or cut-off endings.",
        `Approved Lyrics:\n${approvedLyrics || "(Not provided)"}`,
        `Target Style:\n${stylePrompt || "(Not provided)"}`,
        "Identify exact timestamps where words are mispronounced, shouted, clipped, or masked by instruments, and write actionable Persian advice following rule آ۱۸ (10s local replacement keeping identical syllable count).",
      ].join("\n\n");

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: [
          { type: "audio", data: audioBase64, mime_type: cleanMime },
          { type: "text", text: qaPrompt },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              totalScore: { type: "number" },
              persianDictionScore: { type: "number" },
              melodyFidelityScore: { type: "number" },
              instrumentColorScore: { type: "number" },
              vocalQualityScore: { type: "number" },
              mixClarityScore: { type: "number" },
              verdictFa: { type: "string" },
              passedThreshold: { type: "boolean" },
              wordByWordNotesFa: { type: "string" },
              issues: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    timestamp: { type: "string" },
                    wordOrSection: { type: "string" },
                    issueType: { type: "string" },
                    fixAdviceFa: { type: "string" },
                  },
                  required: ["timestamp", "wordOrSection", "issueType", "fixAdviceFa"],
                },
              },
            },
            required: [
              "totalScore",
              "persianDictionScore",
              "melodyFidelityScore",
              "instrumentColorScore",
              "vocalQualityScore",
              "mixClarityScore",
              "verdictFa",
              "passedThreshold",
              "wordByWordNotesFa",
              "issues",
            ],
          },
        },
        generation_config: { thinking_level: "medium" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as Record<
        string,
        unknown
      >;
      parsed.createdAt = Date.now();
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Honest Suno MCP / Official API Status & Dispatch
  app.get("/api/suno/status", (_req: Request, res: Response) => {
    const serverConfigured = Boolean(process.env.SUNO_MCP_URL);
    res.json({
      serverMcpConfigured: serverConfigured,
      messageFa: serverConfigured
        ? "مسیر سرور Suno MCP پیکربندی شده است."
        : "در حال حاضر هیچ سرور Suno MCP اختصاصی روی سرور متصل نیست؛ می‌توانید آدرس پل MCP شخصی خود را در تنظیمات وارد کنید یا از بسته آماده ارسال به Suno و پیش‌شنید واقعی جمینای Lyria استفاده کنید.",
    });
  });

  app.post("/api/suno/mcp-dispatch", async (req: Request, res: Response) => {
    try {
      const { mcpUrl, payload } = req.body as {
        mcpUrl?: string;
        payload?: Record<string, unknown>;
      };
      const targetUrl = (mcpUrl || process.env.SUNO_MCP_URL || "").trim();

      if (!targetUrl) {
        res.json({
          connected: false,
          honestMessage:
            "اتصال مستقیم Suno MCP فعال نیست. برای جلوگیری از هرگونه خروجی ساختگی، بسته دقیق و آماده کپی به Suno آماده شده است یا می‌توانید پیش‌شنید واقعی موزیک را با جمینای Lyria بشنوید.",
        });
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(targetUrl);
      } catch {
        res.status(400).json({
          connected: false,
          error: "نشانی سرور Suno MCP معتبر نیست.",
        });
        return;
      }

      if (
        parsedUrl.protocol !== "https:" &&
        parsedUrl.hostname !== "localhost" &&
        parsedUrl.hostname !== "127.0.0.1"
      ) {
        res.status(400).json({
          connected: false,
          error: "فقط نشانی‌های امن HTTPS یا localhost مجاز هستند.",
        });
        return;
      }

      const upstream = await fetch(parsedUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SUNO_API_KEY
            ? { Authorization: `Bearer ${process.env.SUNO_API_KEY}` }
            : {}),
        },
        body: JSON.stringify(payload || {}),
      });

      if (!upstream.ok) {
        const text = await upstream.text();
        res.status(502).json({
          connected: false,
          error: `سرور Suno MCP خطای ${upstream.status} برگرداند: ${text.slice(0, 220)}`,
        });
        return;
      }

      const data = await upstream.json();
      res.json({ connected: true, result: data });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ connected: false, error: formatted.message });
    }
  });

  // Real Gemini Lyria Music Demo Generation (distinctly labeled as Gemini Lyria)
  app.post("/api/suno/lyria-preview", async (req: Request, res: Response) => {
    try {
      const { stylePrompt, lyrics, fullTrack } = req.body as {
        stylePrompt?: string;
        lyrics?: string;
        fullTrack?: boolean;
      };
      if (!stylePrompt) {
        res.status(400).json({ error: "پرامپت سبک موسیقی خالی است." });
        return;
      }

      const combinedPrompt = [
        stylePrompt,
        lyrics ? `Persian vocal lyrics mood/phrasing reference:\n${lyrics.slice(0, 1200)}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const model = fullTrack ? "lyria-3-pro-preview" : "lyria-3-clip-preview";
      const response = await mediaBetaAi.models.generateContentStream({
        model,
        contents: combinedPrompt,
      });

      const audioChunks: Buffer[] = [];
      let generatedLyrics = "";
      let mimeType = "audio/mpeg";

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (audioChunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioChunks.push(Buffer.from(part.inlineData.data, "base64"));
          }
          if (part.text) {
            generatedLyrics += part.text;
          }
        }
      }

      if (audioChunks.length === 0) {
        res.status(502).json({
          error: "خروجی صوتی از موتور Lyria دریافت نشد.",
        });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString("base64");
      res.json({
        audioBase64,
        mimeType,
        generatedLyrics,
        modelUsed: model,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate Cover Art Artwork (text-free base image so Persian typography overlays cleanly)
  app.post("/api/media/cover", async (req: Request, res: Response) => {
    try {
      const { songTitle, lyrics, stylePrompt, visualMood } = req.body as {
        songTitle?: string;
        lyrics?: string;
        stylePrompt?: string;
        visualMood?: string;
      };

      const artPrompt = [
        "Create an editorial, museum-grade album cover artwork photograph or fine-art painting.",
        "CRITICAL: Do NOT put any letters, words, Persian/English typography, logos, or watermarks inside the image. Leave subtle atmospheric headroom at the top and dark ground shadow at the bottom for clean typography overlay.",
        songTitle ? `Song title mood: ${songTitle}` : "",
        stylePrompt ? `Musical genre/atmosphere: ${stylePrompt}` : "",
        visualMood ? `Visual direction: ${visualMood}` : "",
        lyrics ? `Poetic imagery from Persian lyrics:\n${lyrics.slice(0, 600)}` : "",
        "Color palette: moody obsidian slate, subtle emerald and warm amber cinematic rim light, 35mm film grain, rich depth of field.",
      ]
        .filter(Boolean)
        .join("\n");

      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: artPrompt,
        response_format: {
          type: "image",
          aspect_ratio: "1:1",
        },
        store: false,
      });

      const img = interaction.output_image;
      if (!img?.data) {
        res.status(502).json({ error: "تصویر کاور تولید نشد. لطفاً دوباره امتحان کنید." });
        return;
      }

      res.json({
        imageDataUrl: `data:${img.mime_type || "image/png"};base64,${img.data}`,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate 60s Music Video Scenario & 8 Seamless Start/End Frame Prompts (4 x 15s)
  app.post("/api/media/storyboard", async (req: Request, res: Response) => {
    try {
      const { songTitle, lyrics, stylePrompt, bpm } = req.body as {
        songTitle?: string;
        lyrics?: string;
        stylePrompt?: string;
        bpm?: number;
      };
      if (!lyrics && !songTitle) {
        res.status(400).json({ error: "عنوان یا متن ترانه برای سناریوسازی لازم است." });
        return;
      }

      const prompt = [
        "Design a cohesive 60-second cinematic Persian music video storyboard for Milad Saadat.",
        "Follow rule آ۱۱۹: split into 4 sequential 15-second video clips (00:00-00:15, 00:15-00:30, 00:30-00:45, 00:45-01:00).",
        "CRITICAL CONTINUITY: Output exactly 8 frames — for EACH 15-second clip provide a START frame (role='start') and an END frame (role='end') whose camera movement, lighting, wardrobe (dark minimalist coat / atmospheric rainy urban or studio setting), and color grade flow continuously into the next clip without jarring cuts.",
        songTitle ? `Song: ${songTitle}` : "",
        bpm ? `Tempo: ${bpm} BPM` : "",
        stylePrompt ? `Music Style: ${stylePrompt}` : "",
        lyrics ? `Lyrics:\n${lyrics.slice(0, 1400)}` : "",
        "Return a rich Persian overall scenario (`scenarioFa`) plus the 8 frames array with English image generation prompts (`promptEn`, strictly text-free visuals) and Persian scene notes.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              scenarioFa: { type: "string" },
              frames: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    index: { type: "integer" },
                    clipIndex: { type: "integer" },
                    role: { type: "string", enum: ["start", "end"] },
                    timeRange: { type: "string" },
                    sceneTitleFa: { type: "string" },
                    cameraNoteFa: { type: "string" },
                    promptEn: { type: "string" },
                  },
                  required: [
                    "index",
                    "clipIndex",
                    "role",
                    "timeRange",
                    "sceneTitleFa",
                    "cameraNoteFa",
                    "promptEn",
                  ],
                },
              },
            },
            required: ["scenarioFa", "frames"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as Record<
        string,
        unknown
      >;
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate individual 16:9 storyboard frame
  app.post("/api/media/frame", async (req: Request, res: Response) => {
    try {
      const { promptEn } = req.body as { promptEn?: string };
      if (!promptEn) {
        res.status(400).json({ error: "پرامپت فریم خالی است." });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: `${promptEn}. Cinematic 16:9 film still, anamorphic lens, dark slate shadows with warm amber practical lights, zero text, zero watermarks.`,
        response_format: {
          type: "image",
          aspect_ratio: "16:9",
        },
        store: false,
      });

      const img = interaction.output_image;
      if (!img?.data) {
        res.status(502).json({ error: "تصویر این فریم تولید نشد." });
        return;
      }

      res.json({
        imageDataUrl: `data:${img.mime_type || "image/png"};base64,${img.data}`,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Video / Audio Transcription with Timestamps & Speaker Diarization (SRT Ready)
  app.post("/api/video/transcribe", async (req: Request, res: Response) => {
    try {
      const { mediaBase64, mimeType } = req.body as {
        mediaBase64?: string;
        mimeType?: string;
      };
      if (!mediaBase64) {
        res.status(400).json({ error: "فایل صوتی یا ویدئویی ارسال نشده است." });
        return;
      }
      if (mediaBase64.length > 22 * 1024 * 1024) {
        res.status(413).json({
          error: "حجم فایل برای رونویسی بیش از ۲۲ مگابایت است. لطفاً کلیپ کوتاه‌تر یا فقط صوت آن را آپلود کنید.",
        });
        return;
      }

      const rawMime = (mimeType || "audio/mp3").split(";")[0].trim().toLowerCase();
      const isVideo = rawMime.startsWith("video/");

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: [
          {
            type: isVideo ? "video" : "audio",
            data: mediaBase64,
            mime_type: rawMime,
          },
          {
            type: "text",
            text: "Transcribe every spoken sentence in its original language (Persian/English) with accurate startSec and endSec numbers in seconds and speaker labels (e.g., گوینده ۱، گوینده ۲). Split natural subtitle chunks cleanly under 12 words each for SRT export.",
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              segments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    speaker: { type: "string" },
                    startSec: { type: "number" },
                    endSec: { type: "number" },
                    text: { type: "string" },
                  },
                  required: ["speaker", "startSec", "endSec", "text"],
                },
              },
            },
            required: ["segments"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        segments?: Array<{
          speaker: string;
          startSec: number;
          endSec: number;
          text: string;
        }>;
      };

      const segments = (parsed.segments || []).map((seg, idx) => ({
        id: `seg_${Date.now()}_${idx}`,
        ...seg,
      }));

      res.json({ segments });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Video Script Generator (Hook + Timed Narration + Caption + Outro)
  app.post("/api/video/script", async (req: Request, res: Response) => {
    try {
      const { topicOrSample, durationSec, tone } = req.body as {
        topicOrSample?: string;
        durationSec?: number;
        tone?: string;
      };
      if (!topicOrSample?.trim()) {
        res.status(400).json({ error: "لطفاً موضوع یا نمونه ایده ویدئو را بنویسید." });
        return;
      }

      const targetSec = Math.max(10, Math.min(600, Number(durationSec) || 60));

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: [
          `Write a high-retention Persian video script for Milad Saadat.`,
          `Topic / Sample: ${topicOrSample}`,
          `Target Duration: ${targetSec} seconds`,
          `Tone: ${tone || "صمیمی، حرفه‌ای و جذاب"}`,
          "Include: 1) Scroll-stopping opening Hook (0-4s), 2) Time-boxed Narration lines matching the target duration with natural breath rhythm, 3) Ready social Caption + Hashtags, 4) Warm memorable Outro/CTA.",
        ].join("\n"),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              hookFa: { type: "string" },
              narrationLines: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    timeRange: { type: "string" },
                    text: { type: "string" },
                  },
                  required: ["timeRange", "text"],
                },
              },
              captionFa: { type: "string" },
              hashtags: { type: "array", items: { type: "string" } },
              outroFa: { type: "string" },
            },
            required: ["hookFa", "narrationLines", "captionFa", "hashtags", "outroFa"],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
