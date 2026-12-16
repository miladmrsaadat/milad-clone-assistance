import type { GeneratedAudioClip } from "./voice.ts";

export type ProjectCategory =
  | "suno_music"
  | "voice_clone"
  | "video_text"
  | "audio_editor"
  | "cover_video";

export type ProjectStatus = "idea" | "in_progress" | "mastered" | "completed";

export type SunoModelVersion = "v6" | "v6.1";

export interface LyricFixSuggestion {
  id: string;
  category: "rhyme" | "meter" | "ambiguity" | "breath" | "chorus_repeat";
  lineOriginal: string;
  lineSuggested: string;
  reasonFa: string;
  applied: boolean;
}

export interface SunoStructureProposal {
  id: string;
  titleFa: string;
  summaryFa: string;
  reasonFa: string;
  sections: string[];
  structuredLyrics: string;
  tag: string; // e.g. "پیشنهاد جمینای"
}

export interface SunoPromptMatch {
  promptId: string;
  titleFa: string;
  score: number;
  reasonFa: string;
  stylePromptEn: string;
  excludeStylesEn: string;
  bpm: string;
  meter: string;
}

export interface SunoEngineeringResult {
  suggestedTitleFa: string;
  fiveBoxes: {
    styleFa: string;
    moodFa: string;
    instrumentsFa: string;
    rhythmFa: string;
    movementFa: string;
  };
  bestPrompt: SunoPromptMatch;
  alternatives: SunoPromptMatch[];
  structures: SunoStructureProposal[];
  lyricFixes: LyricFixSuggestion[];
  finalStylePromptEn: string;
  finalExcludeStylesEn: string;
  recommendedSliders: {
    styleWeight: number;
    weirdness: number;
    audioInfluence: number;
    bpm: number;
    meter: string;
  };
  pronunciationChecklistFa: string[];
}

export interface SunoAudioQaIssue {
  timestamp: string;
  wordOrSection: string;
  issueType: string;
  fixAdviceFa: string;
}

export interface SunoAudioQaReport {
  totalScore: number;
  persianDictionScore: number; // max 30
  melodyFidelityScore: number; // max 25
  instrumentColorScore: number; // max 20
  vocalQualityScore: number; // max 15
  mixClarityScore: number; // max 10
  verdictFa: string;
  passedThreshold: boolean;
  wordByWordNotesFa: string;
  issues: SunoAudioQaIssue[];
  createdAt: number;
}

export interface StoryboardFrame {
  index: number; // 1..8
  clipIndex: number; // 1..4
  role: "start" | "end";
  timeRange: string;
  sceneTitleFa: string;
  cameraNoteFa: string;
  promptEn: string;
  imageDataUrl?: string;
}

export interface TranscriptSegment {
  id: string;
  speaker: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoScriptResult {
  hookFa: string;
  narrationLines: Array<{
    timeRange: string;
    text: string;
  }>;
  captionFa: string;
  hashtags: string[];
  outroFa: string;
}

export interface NotebookMediaItem {
  id: string;
  title: string;
  type: "video" | "infographic" | "notebook" | "audio_ref";
  sourceNote: string;
  durationOrSize?: string;
  linkedProjectId?: string;
  createdAt: number;
}

export interface SunoTrackVersion {
  id: string;
  versionNumber: number;
  createdAt: number;
  modelVersion: SunoModelVersion;
  title: string;
  lyrics: string;
  stylePrompt: string;
  excludeStyles: string;
  isInstrumental: boolean;
  styleWeight: number;
  weirdness: number;
  audioInfluence: number;
  sourceEngine: "suno_mcp" | "lyria_preview" | "imported_audio" | "prompt_package";
  audioBase64?: string;
  mimeType?: string;
  qaReport?: SunoAudioQaReport;
  masteredClipId?: string;
}

export interface StudioProject {
  id: string;
  title: string;
  category: ProjectCategory;
  status: ProjectStatus;
  progressPercent: number; // 1..100
  createdAt: number;
  updatedAt: number;
  lyricsOriginal: string;
  lyricsApproved: string;
  preventFinalChorusRepeat: boolean;
  sunoVersion: SunoModelVersion;
  isInstrumental: boolean;
  stylePrompt: string;
  excludeStyles: string;
  styleWeight: number;
  weirdness: number;
  audioInfluence: number;
  bpm: number;
  selectedStructureTitle?: string;
  selectedPromptName?: string;
  engineeringResult?: SunoEngineeringResult;
  versions: SunoTrackVersion[];
  linkedClipIds: string[];
  coverImageDataUrl?: string;
  storyboardScenarioFa?: string;
  storyboardFrames?: StoryboardFrame[];
  closingVideoQuote?: string;
  transcriptSegments?: TranscriptSegment[];
  srtText?: string;
  videoScript?: VideoScriptResult;
  notebookItemIds?: string[];
}

export interface AppSettings {
  persianFontScale: "compact" | "standard" | "large";
  defaultExportFormat: "wav" | "mp3";
  defaultExportQuality: "studio_48k" | "standard_44k";
  consentConfirmedByMilad: boolean;
  consentNoteFa: string;
  sunoMcpUrl: string;
}

export type { GeneratedAudioClip };
