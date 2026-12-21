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

export interface SunoComparisonCriterion {
  id: string;
  labelFa: string;
  beforeScore10: number; // 0..10 (Red)
  afterScore10: number; // 0..10 (Green)
  noteFa: string;
}

export interface SunoBeforeAfterComparison {
  beforeLabelFa: string;
  afterLabelFa: string;
  beforeTotal100: number;
  afterTotal100: number;
  hasRegression: boolean;
  verdictFa: string;
  criteria: SunoComparisonCriterion[];
  createdAt: number;
}

export interface StemLayerSet {
  vocalBase64: string;
  instrumentsBase64: string;
  bassDrumsBase64: string;
  instrumentalBase64: string;
  mimeType: string;
  durationSec: number;
  methodLabelFa: string;
  createdAt: number;
}

export interface StemMixSettings {
  vocalGainDb: number;
  instrumentsGainDb: number;
  bassDrumsGainDb: number;
  presenceBoostDb: number;
  warmthGainDb: number;
  reverbMix: number; // 0..0.45
}

export interface TeaserSectionMarker {
  id: string;
  labelFa: string;
  startSec: number;
  endSec: number;
  enabled: boolean;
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
  sourceEngine: "suno_mcp" | "lyria_preview" | "imported_audio" | "prompt_package" | "stem_master";
  audioBase64?: string;
  mimeType?: string;
  coverImageDataUrl?: string;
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
  selectedChoiceMode?: "1" | "2" | "3" | "merge_1_2" | "custom_4";
  customChoiceNote?: string;
  engineeringResult?: SunoEngineeringResult;
  versions: SunoTrackVersion[];
  linkedClipIds: string[];
  referenceVocalClipId?: string;
  stemLayers?: StemLayerSet;
  stemMixSettings?: StemMixSettings;
  beforeAfterQa?: SunoBeforeAfterComparison;
  teaserSections?: TeaserSectionMarker[];
  teaserAudioBase64?: string;
  teaserMimeType?: string;
  coverImageDataUrl?: string;
  secondCoverImageDataUrl?: string;
  storyboardScenarioFa?: string;
  storyboardFrames?: StoryboardFrame[];
  closingVideoQuote?: string;
  transcriptSegments?: TranscriptSegment[];
  srtText?: string;
  videoScript?: VideoScriptResult;
  notebookItemIds?: string[];
  cloudSyncedAt?: number;
  lastProgressChangeAt?: number;
  assignedAgentId?: string;
}

export interface AppSettings {
  persianFontScale: "compact" | "standard" | "large";
  defaultExportFormat: "wav" | "mp3";
  defaultExportQuality: "studio_48k" | "standard_44k";
  consentConfirmedByMilad: boolean;
  consentNoteFa: string;
  sunoMcpUrl: string;
  cloudSyncAutoEnabled?: boolean;
  lastCloudSyncAt?: number;
}

export type AiProviderKey =
  | "Gemini"
  | "ChatGPT"
  | "Claude"
  | "Grok"
  | "Codex"
  | "Manus"
  | "DeepSeek"
  | "Perplexity"
  | "Suno";

export interface AgentProfile {
  id: string;
  nameFa: string;
  roleFa: string;
  departmentFa: string;
  aiProvider: AiProviderKey;
  isCommander?: boolean;
  avatarUrl?: string;
  accentHex: string;
  systemPersonaFa: string;
  skillsFa: string[];
  optionalBridgeUrl?: string;
  monogramFa: string;
}

export type TaskCardType = "task" | "image_text" | "video_text" | "link" | "note";
export type TaskCardOrientation = "portrait" | "landscape" | "square";

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskBoardCard {
  id: string;
  type: TaskCardType;
  orientation: TaskCardOrientation;
  title: string;
  content: string;
  checklistItems: TaskChecklistItem[];
  mediaDataUrl?: string;
  mediaMimeType?: string;
  linkUrl?: string;
  x: number;
  y: number;
  colorTheme: "emerald" | "cyan" | "amber" | "slate" | "rose";
  assignedAgentId: string; // e.g. "mahsa"
  mirroredToSara: boolean; // ALWAYS true for specialist tasks so Sara tracks all
  projectId?: string;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "normal" | "high" | "urgent";
  reviewNoteBySara?: string;
  createdAt: number;
  updatedAt: number;
}

export type FinanceEntryType = "expense" | "income";

export interface FinanceEntry {
  id: string;
  title: string;
  amount: number;
  currency: "تومان" | "دلار" | "یورو";
  entryType: FinanceEntryType;
  category: string;
  dateIso: string; // YYYY-MM-DD
  source: "manual" | "sara_agent" | "pdf_import";
  note?: string;
  projectId?: string;
  createdAt: number;
}

export interface SaraMemoryProfile {
  toneAndRulesFa: string;
  musicPreferencesFa: string;
  sunoSkillsNotesFa: string;
  pinnedFacts: string[];
  activeAvatarUrl: string;
  voicePreset: "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
  windowsFolderLabel?: string;
  updatedAt: number;
}

export interface SaraToolLog {
  name: string;
  summaryFa: string;
  ok: boolean;
}

export interface SaraSourceLink {
  url: string;
  title?: string;
}

export interface SaraChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  attachmentName?: string;
  attachmentKind?: "audio" | "image" | "pdf" | "file";
  toolLogs?: SaraToolLog[];
  sources?: SaraSourceLink[];
  audioBase64?: string;
  audioMimeType?: string;
}

export type MusicSectionType =
  | "intro"
  | "verse1"
  | "verse2"
  | "chorus"
  | "rap"
  | "declamation"
  | "bridge"
  | "outro";

export interface MusicSegmentSlice {
  id: string;
  type: MusicSectionType;
  labelFa: string;
  startSec: number;
  endSec: number;
  enabled: boolean;
  transitionType: "crossfade" | "fade" | "cut" | "swell";
  fadeInSec: number;
  fadeOutSec: number;
  noteFa?: string;
}

export interface SmartVideoFrame {
  index: number; // 1..8
  boxIndex: number; // 0..3 (4x15s)
  role: "start" | "end";
  sceneTitleFa: string;
  cameraNoteFa: string;
  promptEn: string;
  imageDataUrl?: string;
  locked: boolean;
}

export interface SmartVideoProject {
  id: string;
  title: string;
  subjectPrompt: string;
  scenarioFa: string;
  bpm: number;
  sourceAudioBase64?: string;
  sourceAudioMimeType?: string;
  sourceAudioName?: string;
  sourceDurationSec?: number;
  segments: MusicSegmentSlice[];
  mixedAudioBase64?: string;
  mixedAudioMimeType?: string;
  mixedDurationSec?: number;
  frames: SmartVideoFrame[];
  musicTimelineOffsetSec: number; // horizontal nudge on row 2
  beatSnapEnabled: boolean;
  transitionStyle: "crossfade" | "fade_black" | "slide" | "zoom_blur";
  coverChoice: "first" | "last" | "manual";
  manualCoverIndex?: number; // 0..7
  updatedAt: number;
  createdAt: number;
}

export type { GeneratedAudioClip };
