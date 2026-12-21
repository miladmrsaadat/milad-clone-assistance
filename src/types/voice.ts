export type BaseVoiceId = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type VoicePitch = "low" | "medium" | "high";
export type VoicePace = "slow" | "moderate" | "fast";
export type VoiceWarmth = "warm" | "neutral" | "crisp";
export type VoiceGenderEstimate = "male" | "female" | "neutral";
export type VoiceAgeTone = "youthful" | "young" | "adult" | "mature";

export type EmotionPreset =
  | "natural"
  | "warm_story"
  | "news"
  | "educational"
  | "energetic"
  | "calm_meditative";

export type EmotionIntensity = "subtle" | "balanced" | "expressive";
export type TtsModelMode = "design" | "fast";

export interface VoiceProfile {
  id: string;
  name: string;
  createdAt: number;
  baseVoice: BaseVoiceId;
  genderEstimate: VoiceGenderEstimate;
  pitch: VoicePitch;
  pace: VoicePace;
  warmth: VoiceWarmth;
  pitchShift: number; // -4 to +4
  speakingRate: number; // 0.75 to 1.35
  voiceAge?: VoiceAgeTone;
  raspyTexture?: number; // 0 to 100 (smooth to raspy/gravelly)
  breathiness?: number; // 0 to 100 (crisp to airy/intimate)
  emotionIntensity: EmotionIntensity;
  toneTraits: string[];
  detectedLanguage: string;
  persianSummary: string;
  voiceDesignPrompt: string;
  customStyleNote: string;
  emotion: EmotionPreset;
  avatarDataUrl?: string;
  sampleTranscript?: string;
  sampleDurationSec?: number;
}

export interface GeneratedAudioClip {
  id: string;
  createdAt: number;
  text: string;
  profileId: string;
  profileName: string;
  baseVoice: BaseVoiceId;
  emotion: EmotionPreset;
  pace: VoicePace;
  pitchShift: number;
  speakingRate: number;
  modelMode: TtsModelMode;
  audioBase64: string;
  mimeType: string;
  durationSec?: number;
  isMastered?: boolean;
  masteringSummary?: string;
  mediaKind?: "audio" | "video";
  coverImageDataUrl?: string;
  coverChoice?: "first" | "last" | "manual";
  videoBase64?: string;
  videoMimeType?: string;
}

export interface AnalyzeVoiceResponse {
  profile: Omit<
    VoiceProfile,
    | "id"
    | "createdAt"
    | "customStyleNote"
    | "emotion"
    | "pitchShift"
    | "speakingRate"
    | "emotionIntensity"
  >;
  transcript: string;
}

export interface SynthesizeSpeechRequest {
  text: string;
  baseVoice: BaseVoiceId;
  voiceDesignPrompt: string;
  emotion: EmotionPreset;
  emotionIntensity?: EmotionIntensity;
  pace: VoicePace;
  pitchShift?: number;
  speakingRate?: number;
  warmth?: VoiceWarmth;
  voiceAge?: VoiceAgeTone;
  raspyTexture?: number;
  breathiness?: number;
  language?: string;
  modelMode: TtsModelMode;
  customStyleNote?: string;
}

export interface SynthesizeSpeechResponse {
  audioBase64: string;
  mimeType: string;
  modelUsed: string;
}
