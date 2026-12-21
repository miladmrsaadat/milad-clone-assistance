import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Disc3,
  Download,
  ExternalLink,
  FileArchive,
  FileAudio,
  Film,
  Grid,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  Music2,
  Plug,
  Search,
  Send,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
  Wind,
} from "lucide-react";
import {
  AMARD_WORKSHOP_RULES,
  PERSIAN_DASTGAH_GUIDE,
  PERSIAN_INSTRUMENTS_GUIDE,
  SUNO_PROMPT_GALLERY,
  type SunoPromptCategory,
} from "../data/sunoKnowledge.ts";
import type {
  LyricFixSuggestion,
  StemLayerSet,
  StudioProject,
  SunoAudioQaReport,
  SunoBeforeAfterComparison,
  SunoEngineeringResult,
  SunoModelVersion,
  SunoTrackVersion,
} from "../types/project.ts";
import type { GeneratedAudioClip, VoiceProfile } from "../types/voice.ts";
import { blobToBase64 } from "../utils/audio.ts";
import {
  createProceduralCoverArt,
  downloadBlobFile,
  downloadDataUrl,
  downloadTextFile,
  exportAudioAsFormat,
  exportUseSunoReleaseZip,
  renderCoverWithAudioToVideo,
} from "../utils/audioExport.ts";
import { separateAudioIntoStems } from "../utils/stemSeparator.ts";
import { BeforeAfterCompareCard } from "./BeforeAfterCompareCard.tsx";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface SunoStudioPanelProps {
  project: StudioProject | null;
  projects?: StudioProject[];
  clips?: GeneratedAudioClip[];
  profiles?: VoiceProfile[];
  sunoMcpUrl: string;
  onSelectProject?: (id: string) => void;
  onSaveProject: (project: StudioProject) => Promise<void>;
  onSendAudioToMastering: (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => void;
  onOpenMediaStudio: (projectId: string) => void;
}

type SunoSubTab = "cover_grid" | "create" | "qa" | "gallery";

function ensureGTitle(raw: string): string {
  const clean = raw.trim();
  if (!clean) return "اثر جدید (G)";
  if (/\(G\)\s*$/i.test(clean)) return clean;
  return `${clean} (G)`;
}

function CopyCornerBtn({
  text,
  label = "کپی",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    if (!text.trim()) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title="کپی یک‌کلیک"
      className={`h-7 px-2.5 rounded-lg border text-[10px] font-bold transition-colors flex items-center gap-1 shrink-0 ${
        copied
          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
          : "border-white/12 bg-white/[0.05] text-slate-300 hover:text-white hover:border-amber-400/50"
      }`}
    >
      {copied ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
      <span>{copied ? "کپی شد" : label}</span>
    </button>
  );
}

export function SunoStudioPanel({
  project,
  projects = [],
  clips = [],
  profiles = [],
  sunoMcpUrl,
  onSelectProject,
  onSaveProject,
  onSendAudioToMastering,
  onOpenMediaStudio,
}: SunoStudioPanelProps) {
  const audioUploadRef = useRef<HTMLInputElement | null>(null);

  const [subTab, setSubTab] = useState<SunoSubTab>("create");
  const [title, setTitle] = useState(() => ensureGTitle(project?.title || "مرا نترسانید"));
  const [sunoVersion, setSunoVersion] = useState<SunoModelVersion>(
    project?.sunoVersion || "v6"
  );
  const [isInstrumental, setIsInstrumental] = useState(
    project?.isInstrumental ?? false
  );
  const [preventFinalChorusRepeat, setPreventFinalChorusRepeat] = useState(
    project?.preventFinalChorusRepeat ?? true
  );

  // Raw lyrics never overwritten automatically
  const [originalLyrics, setOriginalLyrics] = useState(
    project?.lyricsOriginal ||
      "مرا از حبس و از زندان نترسانید\nکه من در شب چراغ راه خود هستم\nاگر طوفان بگیرد شهر رویا را\nدوباره سرپناه ماه خود هستم"
  );
  const [workingLyrics, setWorkingLyrics] = useState(
    project?.lyricsApproved || project?.lyricsOriginal || ""
  );
  const [stylePrompt, setStylePrompt] = useState(
    project?.stylePrompt || SUNO_PROMPT_GALLERY[16].stylePromptEn
  );
  const [excludeStyles, setExcludeStyles] = useState(
    project?.excludeStyles || SUNO_PROMPT_GALLERY[16].excludeStylesEn
  );
  const [styleWeight, setStyleWeight] = useState(project?.styleWeight ?? 65);
  const [weirdness, setWeirdness] = useState(project?.weirdness ?? 50);
  const [audioInfluence, setAudioInfluence] = useState(
    project?.audioInfluence ?? 60
  );
  const [bpm, setBpm] = useState(project?.bpm ?? 80);
  const [referenceVocalClipId, setReferenceVocalClipId] = useState<string>(
    project?.referenceVocalClipId || ""
  );

  const [engineering, setEngineering] = useState<SunoEngineeringResult | null>(
    project?.engineeringResult || null
  );
  const [lyricFixes, setLyricFixes] = useState<LyricFixSuggestion[]>(
    project?.engineeringResult?.lyricFixes || []
  );
  const [selectedStructureTitle, setSelectedStructureTitle] = useState(
    project?.selectedStructureTitle || ""
  );
  const [selectedPromptName, setSelectedPromptName] = useState(
    project?.selectedPromptName || ""
  );
  const [selectedChoiceMode, setSelectedChoiceMode] = useState<
    "1" | "2" | "3" | "merge_1_2" | "custom_4"
  >(project?.selectedChoiceMode || "1");
  const [customChoiceNote, setCustomChoiceNote] = useState(
    project?.customChoiceNote || ""
  );

  const [versions, setVersions] = useState<SunoTrackVersion[]>(
    project?.versions || []
  );
  const [stemLayers, setStemLayers] = useState<StemLayerSet | null>(
    project?.stemLayers || null
  );
  const [abComparison, setAbComparison] =
    useState<SunoBeforeAfterComparison | null>(project?.beforeAfterQa || null);

  // Async action states
  const [isEngineering, setIsEngineering] = useState(false);
  const [isCheckingMcp, setIsCheckingMcp] = useState(false);
  const [serverMcpConfigured, setServerMcpConfigured] = useState(false);
  const [mcpStatusMessage, setMcpStatusMessage] = useState<string>("");
  const [isTestingMcpBridge, setIsTestingMcpBridge] = useState(false);
  const [showMcpGuide, setShowMcpGuide] = useState(false);

  const [isDispatchingSuno, setIsDispatchingSuno] = useState(false);
  const [isGeneratingLyria, setIsGeneratingLyria] = useState(false);
  const [isAnalyzingQa, setIsAnalyzingQa] = useState(false);
  const [qaVersionId, setQaVersionId] = useState<string | null>(null);
  const [isComparingAb, setIsComparingAb] = useState(false);
  const [compareIdA, setCompareIdA] = useState<string>("");
  const [compareIdB, setCompareIdB] = useState<string>("");
  const [isSeparatingStems, setIsSeparatingStems] = useState(false);
  const [isExportingVideoId, setIsExportingVideoId] = useState<string | null>(null);
  const [isExportingZipId, setIsExportingZipId] = useState<string | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Prompt gallery search/filters
  const [galleryQuery, setGalleryQuery] = useState("");
  const [galleryCategory, setGalleryCategory] = useState<
    "all" | SunoPromptCategory
  >("all");
  const [knowledgeTab, setKnowledgeTab] = useState<
    "prompts" | "dastgah" | "instruments" | "rules"
  >("prompts");

  useEffect(() => {
    if (!project) return;
    setTitle(ensureGTitle(project.title));
    setSunoVersion(project.sunoVersion);
    setIsInstrumental(project.isInstrumental);
    setPreventFinalChorusRepeat(project.preventFinalChorusRepeat);
    setOriginalLyrics(project.lyricsOriginal);
    setWorkingLyrics(project.lyricsApproved || project.lyricsOriginal);
    setStylePrompt(project.stylePrompt);
    setExcludeStyles(project.excludeStyles);
    setStyleWeight(project.styleWeight);
    setWeirdness(project.weirdness);
    setAudioInfluence(project.audioInfluence);
    setBpm(project.bpm);
    setReferenceVocalClipId(project.referenceVocalClipId || "");
    setEngineering(project.engineeringResult || null);
    setLyricFixes(project.engineeringResult?.lyricFixes || []);
    setSelectedStructureTitle(project.selectedStructureTitle || "");
    setSelectedPromptName(project.selectedPromptName || "");
    setSelectedChoiceMode(project.selectedChoiceMode || "1");
    setCustomChoiceNote(project.customChoiceNote || "");
    setVersions(project.versions || []);
    setStemLayers(project.stemLayers || null);
    setAbComparison(project.beforeAfterQa || null);
  }, [project?.id]);

  // Keep Track A / B compare selectors initialized
  useEffect(() => {
    const audioVersions = versions.filter((v) => Boolean(v.audioBase64));
    if (audioVersions.length >= 2) {
      if (!compareIdA || !audioVersions.some((v) => v.id === compareIdA)) {
        setCompareIdA(audioVersions[0].id);
      }
      if (!compareIdB || !audioVersions.some((v) => v.id === compareIdB)) {
        setCompareIdB(audioVersions[1].id);
      }
    }
  }, [versions]);

  useEffect(() => {
    setIsCheckingMcp(true);
    fetch("/api/suno/status")
      .then((r) => r.json())
      .then((d: { serverMcpConfigured?: boolean; messageFa?: string }) => {
        setServerMcpConfigured(Boolean(d.serverMcpConfigured));
        setMcpStatusMessage(d.messageFa || "");
      })
      .catch(() => {})
      .finally(() => setIsCheckingMcp(false));
  }, []);

  const sunoProjects = useMemo(
    () => projects.filter((p) => p.category === "suno_music" || p.versions.length > 0),
    [projects]
  );

  const vocalReferenceClips = useMemo(
    () => clips.filter((c) => c.audioBase64),
    [clips]
  );

  const selectedRefClip = useMemo(
    () => vocalReferenceClips.find((c) => c.id === referenceVocalClipId) || null,
    [vocalReferenceClips, referenceVocalClipId]
  );

  const persistProject = async (overrides?: Partial<StudioProject>) => {
    const baseId = project?.id || `proj_suno_${Date.now()}`;
    const updatedVersions = overrides?.versions ?? versions;
    const hasAudio = updatedVersions.some((v) => Boolean(v.audioBase64));
    const hasQaPass = updatedVersions.some((v) => v.qaReport?.passedThreshold);
    const hasCover = Boolean(project?.coverImageDataUrl);
    let calcProgress = 25;
    if (engineering) calcProgress = 45;
    if (updatedVersions.length > 0) calcProgress = 60;
    if (hasAudio) calcProgress = 75;
    if (hasQaPass) calcProgress = 88;
    if (hasCover) calcProgress = 100;

    const finalTitle = ensureGTitle(title || "پروژه موسیقی جدید");

    const nextProj: StudioProject = {
      id: baseId,
      title: finalTitle,
      category: "suno_music",
      status:
        calcProgress >= 95
          ? "completed"
          : hasQaPass
          ? "mastered"
          : engineering || updatedVersions.length > 0
          ? "in_progress"
          : "idea",
      progressPercent:
        overrides?.progressPercent ?? Math.max(project?.progressPercent || 20, calcProgress),
      createdAt: project?.createdAt || Date.now(),
      updatedAt: Date.now(),
      lyricsOriginal: originalLyrics,
      lyricsApproved: workingLyrics || originalLyrics,
      preventFinalChorusRepeat,
      sunoVersion,
      isInstrumental,
      stylePrompt,
      excludeStyles,
      styleWeight,
      weirdness,
      audioInfluence,
      bpm,
      selectedStructureTitle,
      selectedPromptName,
      selectedChoiceMode,
      customChoiceNote,
      referenceVocalClipId: referenceVocalClipId || undefined,
      engineeringResult: engineering || undefined,
      versions: updatedVersions,
      linkedClipIds: project?.linkedClipIds || [],
      stemLayers: stemLayers || undefined,
      beforeAfterQa: abComparison || undefined,
      coverImageDataUrl: project?.coverImageDataUrl,
      secondCoverImageDataUrl: project?.secondCoverImageDataUrl,
      teaserSections: project?.teaserSections,
      teaserAudioBase64: project?.teaserAudioBase64,
      teaserMimeType: project?.teaserMimeType,
      storyboardScenarioFa: project?.storyboardScenarioFa,
      storyboardFrames: project?.storyboardFrames,
      closingVideoQuote: project?.closingVideoQuote,
      transcriptSegments: project?.transcriptSegments,
      srtText: project?.srtText,
      videoScript: project?.videoScript,
      notebookItemIds: project?.notebookItemIds,
      ...overrides,
    };
    await onSaveProject(nextProj);
    return nextProj;
  };

  const handleTestMcpBridge = async () => {
    setIsTestingMcpBridge(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/suno/test-mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mcpUrl: sunoMcpUrl }),
      });
      const data = (await res.json()) as { ok?: boolean; messageFa?: string };
      if (data.ok) {
        setServerMcpConfigured(true);
        setNoticeMsg(data.messageFa || "اتصال پل Suno MCP با موفقیت برقرار شد.");
      } else {
        setMcpStatusMessage(
          data.messageFa || "پل Suno MCP فعال نبود؛ دستورالعمل راه‌اندازی را ببینید."
        );
        setShowMcpGuide(true);
      }
    } catch {
      setErrorMsg("خطا در تست اتصال Suno MCP.");
    } finally {
      setIsTestingMcpBridge(false);
    }
  };

  // Builds 3 combined option cards (Structure + Prompt) from Gemini Engineering
  const threeCombinedChoices = useMemo(() => {
    if (!engineering) return [];
    const promptPool = [
      engineering.bestPrompt,
      ...(engineering.alternatives || []),
    ].filter(Boolean);
    return (engineering.structures || []).slice(0, 3).map((st, idx) => {
      const p = promptPool[idx] || engineering.bestPrompt;
      return {
        index: (idx + 1) as 1 | 2 | 3,
        structure: st,
        prompt: p,
      };
    });
  }, [engineering]);

  const applyChoiceMode = (
    mode: "1" | "2" | "3" | "merge_1_2" | "custom_4",
    engData: SunoEngineeringResult | null = engineering
  ) => {
    setSelectedChoiceMode(mode);
    if (!engData) return;
    const pool = [engData.bestPrompt, ...(engData.alternatives || [])];
    const structs = engData.structures || [];

    if (mode === "1" || mode === "2" || mode === "3") {
      const idx = Number(mode) - 1;
      const st = structs[idx] || structs[0];
      const pr = pool[idx] || engData.bestPrompt;
      if (st) {
        setWorkingLyrics(st.structuredLyrics);
        setSelectedStructureTitle(st.titleFa);
      }
      if (pr) {
        setStylePrompt(pr.stylePromptEn.slice(0, 1000));
        setExcludeStyles(pr.excludeStylesEn);
        setSelectedPromptName(pr.titleFa);
      }
      setNoticeMsg(`گزینه ${mode} روی کادر نهایی شعر و سبک اعمال شد.`);
    } else if (mode === "merge_1_2") {
      const s1 = structs[0];
      const s2 = structs[1];
      const p1 = pool[0];
      const p2 = pool[1];
      if (s1) {
        setWorkingLyrics(s1.structuredLyrics);
        setSelectedStructureTitle(
          `ادغام: ${s1.titleFa}${s2 ? ` + ${s2.titleFa}` : ""}`
        );
      }
      if (p1 && p2) {
        const mergedStyle = `${p1.stylePromptEn.replace(/\.$/, "")}, subtle elements of ${p2.stylePromptEn}`.slice(
          0,
          995
        );
        setStylePrompt(mergedStyle);
        setSelectedPromptName(`ادغام: ${p1.titleFa} + ${p2.titleFa}`);
      }
      setNoticeMsg("ادغام هوشمند ساختار و سبک گزینه‌های ۱ و ۲ اعمال شد.");
    } else if (mode === "custom_4") {
      if (customChoiceNote.trim()) {
        setStylePrompt((prev) =>
          `${prev.replace(/\.$/, "")}, ${customChoiceNote.trim()}`.slice(0, 995)
        );
      }
      setSelectedStructureTitle("گزینه ۴ (ترکیب دلخواه میلاد)");
      setNoticeMsg("گزینه ۴ (انتخاب ترکیبی و دلخواه شما) آماده شد.");
    }
  };

  const handleRunGeminiEngineering = async () => {
    if (!originalLyrics.trim()) {
      setErrorMsg("لطفاً ابتدا ایده یا متن ترانه را بنویسید.");
      return;
    }
    setIsEngineering(true);
    setErrorMsg(null);
    setNoticeMsg(null);

    try {
      const res = await fetch("/api/suno/engineer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ideaOrLyrics: originalLyrics,
          title: title.trim(),
          isInstrumental,
          sunoVersion,
          preventFinalChorusRepeat,
          promptGallery: SUNO_PROMPT_GALLERY,
        }),
      });
      const data = (await res.json()) as SunoEngineeringResult & { error?: string };
      if (!res.ok) throw new Error(data.error || "خطا در مهندسی سبک جمینای.");

      const gTitle = ensureGTitle(data.suggestedTitleFa || title);
      setTitle(gTitle);
      setEngineering(data);
      setLyricFixes(data.lyricFixes || []);
      setStylePrompt(
        (data.finalStylePromptEn || data.bestPrompt.stylePromptEn).slice(0, 1000)
      );
      setExcludeStyles(data.finalExcludeStylesEn || data.bestPrompt.excludeStylesEn);
      setSelectedPromptName(data.bestPrompt.titleFa);
      setSelectedChoiceMode("1");

      if (data.recommendedSliders) {
        setStyleWeight(data.recommendedSliders.styleWeight || 65);
        setWeirdness(data.recommendedSliders.weirdness || 50);
        setAudioInfluence(data.recommendedSliders.audioInfluence || 60);
        setBpm(data.recommendedSliders.bpm || 80);
      }

      if (data.structures?.length > 0) {
        setWorkingLyrics(data.structures[0].structuredLyrics);
        setSelectedStructureTitle(data.structures[0].titleFa);
      } else {
        setWorkingLyrics(originalLyrics);
      }

      await persistProject({
        title: gTitle,
        engineeringResult: data,
        stylePrompt: (data.finalStylePromptEn || data.bestPrompt.stylePromptEn).slice(
          0,
          1000
        ),
        excludeStyles: data.finalExcludeStylesEn || data.bestPrompt.excludeStylesEn,
        selectedPromptName: data.bestPrompt.titleFa,
        selectedStructureTitle: data.structures?.[0]?.titleFa || "",
        selectedChoiceMode: "1",
        lyricsApproved: data.structures?.[0]?.structuredLyrics || originalLyrics,
        progressPercent: 50,
      });

      setNoticeMsg(
        "مهندسی ۱۰ جعبه‌ای جمینای تکمیل شد؛ ۳ ساختار پیشنهادی، نام ترانه (G) و کادرها با حفظ کامل متن اصلی آماده شدند."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تحلیل ترانه.");
    } finally {
      setIsEngineering(false);
    }
  };

  const applySingleFix = (fixId: string) => {
    const target = lyricFixes.find((f) => f.id === fixId);
    if (!target || target.applied) return;
    setWorkingLyrics((prev) =>
      prev.includes(target.lineOriginal)
        ? prev.replace(target.lineOriginal, target.lineSuggested)
        : `${prev}\n${target.lineSuggested}`
    );
    setLyricFixes((prev) =>
      prev.map((f) => (f.id === fixId ? { ...f, applied: true } : f))
    );
  };

  const copySunoReadyPackage = async () => {
    const pkg = [
      `TITLE: ${ensureGTitle(title)}`,
      `MODEL: Suno ${sunoVersion}`,
      `MODE: ${isInstrumental ? "Instrumental" : "Vocal"}`,
      `SLIDERS: Style ${styleWeight}% | Weirdness ${weirdness}% | Audio Influence ${audioInfluence}% | BPM ~${bpm}`,
      selectedRefClip ? `VOCAL REF: ${selectedRefClip.profileName} (${audioInfluence}%)` : "",
      `\n--- STYLE PROMPT (${stylePrompt.length}/1000) ---\n${stylePrompt}`,
      `\n--- EXCLUDE STYLES ---\n${excludeStyles}`,
      `\n--- LYRICS (${selectedStructureTitle || "Original Preserved"}) ---\n${
        workingLyrics || originalLyrics
      }`,
    ]
      .filter(Boolean)
      .join("\n");
    await navigator.clipboard.writeText(pkg);
    setCopySuccess("بسته کامل Suno کپی شد!");
    setTimeout(() => setCopySuccess(null), 2500);
  };

  const handleDispatchToSunoMcp = async () => {
    setIsDispatchingSuno(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const payload = {
        title: ensureGTitle(title),
        model: sunoVersion,
        isInstrumental,
        lyrics: isInstrumental ? "" : workingLyrics || originalLyrics,
        style: stylePrompt,
        negativeTags: excludeStyles,
        styleWeight,
        weirdness,
        audioInfluence,
        referenceAudioBase64: selectedRefClip?.audioBase64,
      };
      const res = await fetch("/api/suno/mcp-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mcpUrl: sunoMcpUrl, payload }),
      });
      const data = (await res.json()) as {
        connected: boolean;
        honestMessage?: string;
        error?: string;
        result?: {
          audioBase64?: string;
          mimeType?: string;
          tracks?: Array<{ title?: string; audioBase64?: string; mimeType?: string }>;
        };
      };

      const incomingTracks = data.result?.tracks?.length
        ? data.result.tracks
        : [
            {
              title: `${ensureGTitle(title)} · برداشت الف`,
              audioBase64: data.result?.audioBase64,
              mimeType: data.result?.mimeType || "audio/mpeg",
            },
          ];

      const newVersions: SunoTrackVersion[] = incomingTracks.map((tr, i) => ({
        id: `ver_${Date.now()}_${i}`,
        versionNumber: versions.length + incomingTracks.length - i,
        createdAt: Date.now(),
        modelVersion: sunoVersion,
        title: tr.title || `${ensureGTitle(title)} · نسخه ${i === 0 ? "الف" : "ب"}`,
        lyrics: workingLyrics || originalLyrics,
        stylePrompt,
        excludeStyles,
        isInstrumental,
        styleWeight,
        weirdness,
        audioInfluence,
        sourceEngine: data.connected ? "suno_mcp" : "prompt_package",
        audioBase64: tr.audioBase64,
        mimeType: tr.mimeType || "audio/mpeg",
      }));

      const nextVersions = [...newVersions, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions });
      setShowConfirmModal(false);

      if (!data.connected) {
        await copySunoReadyPackage();
        setNoticeMsg(
          data.honestMessage ||
            data.error ||
            "اتصال مستقیم Suno MCP تنظیم نشده است؛ بسته آماده ارسال کپی شد و بعد از ساخت در سونو می‌توانید ۲ فایل الف و ب را اینجا برگردانید."
        );
      } else {
        setNoticeMsg(
          `${incomingTracks.length.toLocaleString("fa-IR")} خروجی از Suno MCP دریافت و در تب خروجی‌ها ثبت شد.`
        );
      }
      setSubTab("qa");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ارسال به Suno MCP.");
    } finally {
      setIsDispatchingSuno(false);
    }
  };

  const handleGenerateLyriaPreview = async (dualPair = false) => {
    setIsGeneratingLyria(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const buildOne = async (suffixLabel: string, promptDelta = "") => {
        const res = await fetch("/api/suno/lyria-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stylePrompt: promptDelta ? `${stylePrompt}. ${promptDelta}` : stylePrompt,
            lyrics: isInstrumental ? "" : workingLyrics || originalLyrics,
            fullTrack: false,
          }),
        });
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || "خطا در تولید پیش‌شنید جمینای Lyria.");
        }
        return { ...data, suffixLabel };
      };

      const takes = dualPair
        ? await Promise.all([
            buildOne("برداشت الف (پیشنهاد ۱)"),
            buildOne("برداشت ب (تنظیم بازتر)", "Slightly warmer strings and intimate phrasing"),
          ])
        : [await buildOne("پیش‌شنید Lyria")];

      const created: SunoTrackVersion[] = takes.map((t, idx) => ({
        id: `ver_lyria_${Date.now()}_${idx}`,
        versionNumber: versions.length + takes.length - idx,
        createdAt: Date.now() + idx,
        modelVersion: sunoVersion,
        title: `${ensureGTitle(title)} · ${t.suffixLabel}`,
        lyrics: workingLyrics || originalLyrics,
        stylePrompt,
        excludeStyles,
        isInstrumental,
        styleWeight,
        weirdness,
        audioInfluence,
        sourceEngine: "lyria_preview",
        audioBase64: t.audioBase64,
        mimeType: t.mimeType || "audio/mpeg",
      }));

      const nextVersions = [...created, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions, progressPercent: 72 });
      setShowConfirmModal(false);
      setSubTab("qa");
      setNoticeMsg(
        dualPair
          ? "۲ برداشت الف و ب با موتور واقعی جمینای Lyria ساخته شد و آماده مقایسه دو رنگ است!"
          : "پیش‌شنید واقعی موزیک با موتور جمینای Lyria ساخته شد."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید پیش‌شنید موزیک.");
    } finally {
      setIsGeneratingLyria(false);
    }
  };

  const handleImportReturnedFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    try {
      const imported: SunoTrackVersion[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const base64 = await blobToBase64(f);
        imported.push({
          id: `ver_imp_${Date.now()}_${i}`,
          versionNumber: versions.length + files.length - i,
          createdAt: Date.now() + i,
          modelVersion: sunoVersion,
          title: `${ensureGTitle(title)} · ${f.name.replace(/\.[^.]+$/, "")}`,
          lyrics: workingLyrics || originalLyrics,
          stylePrompt,
          excludeStyles,
          isInstrumental,
          styleWeight,
          weirdness,
          audioInfluence,
          sourceEngine: "imported_audio",
          audioBase64: base64,
          mimeType: f.type || "audio/mpeg",
        });
      }
      const nextVersions = [...imported, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions, progressPercent: 78 });
      setNoticeMsg(
        `${imported.length.toLocaleString("fa-IR")} فایل خروجی وارد پروژه شد. اکنون می‌توانید ارزیابی جمینای ۴، تفکیک استم یا دانلود UseSuno انجام دهید.`
      );
    } catch {
      setErrorMsg("خطا در خواندن فایل‌های صوتی واردشده.");
    }
  };

  const handleRunGeminiQa = async (version: SunoTrackVersion) => {
    if (!version.audioBase64) return;
    setIsAnalyzingQa(true);
    setQaVersionId(version.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/suno/qa-listen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: version.audioBase64,
          mimeType: version.mimeType || "audio/mpeg",
          approvedLyrics: version.lyrics,
          stylePrompt: version.stylePrompt,
        }),
      });
      const report = (await res.json()) as SunoAudioQaReport & { error?: string };
      if (!res.ok) throw new Error(report.error || "خطا در شنیدن و ارزیابی فایل.");

      const nextVersions = versions.map((v) =>
        v.id === version.id ? { ...v, qaReport: report } : v
      );
      setVersions(nextVersions);
      await persistProject({
        versions: nextVersions,
        progressPercent: report.passedThreshold ? 88 : 75,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ارزیابی شنیداری جمینای.");
    } finally {
      setIsAnalyzingQa(false);
      setQaVersionId(null);
    }
  };

  const handleRunAbComparison = async () => {
    const vA = versions.find((v) => v.id === compareIdA);
    const vB = versions.find((v) => v.id === compareIdB);
    if (!vA?.audioBase64 || !vB?.audioBase64) {
      setErrorMsg("دو برداشت دارای صدا را برای مقایسه الف و ب انتخاب کنید.");
      return;
    }
    setIsComparingAb(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/suno/qa-compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          beforeAudioBase64: vA.audioBase64,
          beforeMimeType: vA.mimeType || "audio/mpeg",
          afterAudioBase64: vB.audioBase64,
          afterMimeType: vB.mimeType || "audio/mpeg",
          beforeLabelFa: `برداشت الف: ${vA.title}`,
          afterLabelFa: `برداشت ب: ${vB.title}`,
          approvedLyrics: workingLyrics || originalLyrics,
        }),
      });
      const data = (await res.json()) as SunoBeforeAfterComparison & { error?: string };
      if (!res.ok) throw new Error(data.error || "خطا در مقایسه دو برداشت.");
      setAbComparison(data);
      await persistProject({ beforeAfterQa: data });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در مقایسه شنیداری الف و ب.");
    } finally {
      setIsComparingAb(false);
    }
  };

  const handleSeparateVersionStems = async (version: SunoTrackVersion) => {
    if (!version.audioBase64) return;
    setIsSeparatingStems(true);
    setErrorMsg(null);
    try {
      const bin = atob(version.audioBase64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const blob = new Blob([arr], { type: version.mimeType || "audio/wav" });
      const stems = await separateAudioIntoStems(blob);
      setStemLayers(stems);
      await persistProject({ stemLayers: stems });
      setNoticeMsg(
        "۴ لایه (وکال، سازها، بیس/درام و بیکلام) با موفقیت جدا شد و آماده پخش و دانلود است."
      );
    } catch {
      setErrorMsg("خطا در جداسازی لایه‌های وکال و ساز.");
    } finally {
      setIsSeparatingStems(false);
    }
  };

  const getCoverOrFallback = () =>
    project?.coverImageDataUrl || createProceduralCoverArt("gold_cinema", 1);

  const handleDownloadVersionVideo = async (ver: SunoTrackVersion) => {
    if (!ver.audioBase64) return;
    setIsExportingVideoId(ver.id);
    setErrorMsg(null);
    try {
      const cover = getCoverOrFallback();
      const { blob, ext } = await renderCoverWithAudioToVideo({
        coverDataUrl: cover,
        audioBase64: ver.audioBase64,
        mimeType: ver.mimeType || "audio/mpeg",
        songTitle: ver.title,
      });
      downloadBlobFile(blob, `${ver.title}-v${ver.versionNumber}.${ext}`);
    } catch {
      setErrorMsg("خطا در ساخت فایل ویدئوی کاور و صدا.");
    } finally {
      setIsExportingVideoId(null);
    }
  };

  const handleDownloadUseSunoZip = async (ver: SunoTrackVersion) => {
    setIsExportingZipId(ver.id);
    setErrorMsg(null);
    try {
      const cover = getCoverOrFallback();
      await exportUseSunoReleaseZip({
        title: ver.title,
        lyrics: ver.lyrics,
        stylePrompt: ver.stylePrompt,
        excludeStyles: ver.excludeStyles,
        slidersText: `MODEL: Suno ${ver.modelVersion} | Style ${ver.styleWeight}% | Weirdness ${ver.weirdness}% | Audio ${ver.audioInfluence}%`,
        audioBase64: ver.audioBase64,
        mimeType: ver.mimeType,
        coverDataUrl: cover,
        srtText: project?.srtText,
      });
    } catch {
      setErrorMsg("خطا در ساخت بسته ZIP.");
    } finally {
      setIsExportingZipId(null);
    }
  };

  const filteredGallery = useMemo(() => {
    return SUNO_PROMPT_GALLERY.filter((item) => {
      if (galleryCategory !== "all" && item.category !== galleryCategory) {
        return false;
      }
      if (galleryQuery.trim()) {
        const q = galleryQuery.trim().toLowerCase();
        return (
          item.titleFa.toLowerCase().includes(q) ||
          item.stylePromptEn.toLowerCase().includes(q) ||
          item.moodTagsFa.some((m) => m.toLowerCase().includes(q)) ||
          item.instrumentsFa.some((ins) => ins.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [galleryCategory, galleryQuery]);

  const filteredRules = useMemo(() => {
    if (!galleryQuery.trim()) return AMARD_WORKSHOP_RULES;
    const q = galleryQuery.trim().toLowerCase();
    return AMARD_WORKSHOP_RULES.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.titleFa.toLowerCase().includes(q) ||
        r.tipFa.toLowerCase().includes(q)
    );
  }, [galleryQuery]);

  const audioVersions = versions.filter((v) => Boolean(v.audioBase64));

  return (
    <div className="space-y-5">
      {/* Top Suno Studio Header & Version Switch */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-extrabold text-white">
              پورتال Suno Milad — مهندسی ۱۰ جعبه‌ای و آرشیو UseSuno
            </h1>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-mono text-emerald-300">
              {serverMcpConfigured || sunoMcpUrl
                ? "Suno MCP متصل"
                : "بسته آماده Suno + جمینای Lyria"}
            </span>
          </div>
          <p className="text-xs text-slate-300">
            شعر اصلی دست‌نخورده می‌ماند؛ جمینای عنوان <code className="text-amber-300 font-mono">(G)</code>، ۳ ساختار برتر و پرامپت را می‌سازد و هر کادر دکمه کپی فوری دارد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTestMcpBridge()}
            disabled={isTestingMcpBridge}
            className="h-9 px-3 rounded-xl border border-cyan-400/40 bg-cyan-500/12 text-xs font-bold text-cyan-200 hover:bg-cyan-500/22 flex items-center gap-1.5 whitespace-nowrap"
          >
            {isTestingMcpBridge ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plug className="w-3.5 h-3.5" />
            )}
            <span>تست Suno MCP</span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
            {(["v6", "v6.1"] as const).map((ver) => (
              <button
                key={ver}
                type="button"
                onClick={() => setSunoVersion(ver)}
                className={`h-8 px-3 rounded-lg text-xs font-mono font-bold transition-colors whitespace-nowrap ${
                  sunoVersion === ver
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Suno {ver}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void persistProject()}
            className="h-9 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors whitespace-nowrap"
          >
            ذخیره پروژه در کتابخانه
          </button>
        </div>
      </section>

      {/* Suno MCP Setup Guide & Transparency Bar */}
      {(!isCheckingMcp && (showMcpGuide || (!sunoMcpUrl && mcpStatusMessage))) && (
        <div className="portal-3d-card rounded-2xl p-4 space-y-2.5 border-cyan-400/25 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-200 leading-relaxed">
              {mcpStatusMessage ||
                "برای ساخت مستقیم با یک کلیک در Suno می‌توانید آدرس سرور Suno MCP خود را در تنظیمات ثبت کنید."}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowMcpGuide((p) => !p)}
                className="text-amber-300 hover:text-amber-200 font-bold"
              >
                {showMcpGuide ? "بستن راهنمای MCP" : "راهنمای نصب Suno MCP"}
              </button>
              <a
                href="https://usesuno.com"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <span>UseSuno.com</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {showMcpGuide && (
            <div className="portal-subsurface rounded-xl p-3 space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
              <div className="font-bold text-amber-300">
                مراحل اتصال سریع Suno MCP به پورتال میلاد:
              </div>
              <p>
                ۱. پل محلی یا سروری Suno API / MCP را روی سرور یا سیستم خود روشن کنید (پروتکل{" "}
                <code className="text-cyan-300 font-mono" dir="ltr">
                  POST /generate
                </code>{" "}
                یا نشانی Webhook).
              </p>
              <p>
                ۲. نشانی HTTPS یا localhost را در صفحه «تنظیمات و MCP» ذخیره کنید و دکمه «تست Suno MCP» را بزنید.
              </p>
              <p>
                ۳. بدون نصب پل خارجی هم تمام مهندسی ۱۰ جعبه، تولید دو پیش‌شنید واقعی جمینای Lyria، تفکیک ۴ استم و دانلود UseSuno فعال است و با کپی خودکار می‌توانید فایل الف و ب را از Suno برگردانید.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#070F1B] border border-white/10">
        {(
          [
            {
              id: "cover_grid",
              label: `۰. گالری کاور ۳ بعدی آثار (${sunoProjects.length})`,
              icon: Grid,
            },
            { id: "create", label: "۱. مهندسی ۱۰ جعبه Suno", icon: Music2 },
            {
              id: "qa",
              label: `۲. خروجی الف و ب، مقایسه ۲ رنگ و دانلود (${versions.length})`,
              icon: Disc3,
            },
            {
              id: "gallery",
              label: `۳. گالری ۲۱ پرامپت و ۱۳۰ قانون (${SUNO_PROMPT_GALLERY.length})`,
              icon: BookOpen,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`h-10 px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap ${
                active
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* TAB 0: 3D SQUARE COVER GALLERY OF SONGS (MIRRORING SUNO PORTAL) */}
      {subTab === "cover_grid" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">
                گالری مربعی کاور آهنگ‌های Suno (طراحی ۳ بعدی)
              </h2>
              <p className="text-xs text-slate-400">
                روی کاور هر آهنگ بزنید تا مهندسی ۱۰ جعبه‌ای، تفکیک استم و پکیج دانلود UseSuno همان اثر باز شود.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubTab("create")}
              className="h-9 px-3.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300"
            >
              بازگشت به اثر فعال ({title})
            </button>
          </div>

          {sunoProjects.length === 0 ? (
            <div className="portal-3d-card rounded-2xl p-10 text-center text-xs text-slate-400">
              هنوز پروژه‌ای در استودیو Suno ذخیره نشده است. از تب مهندسی ۱۰ جعبه اولین آهنگ را بسازید و ذخیره کنید.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {sunoProjects.map((p, idx) => {
                const isSelected = project?.id === p.id;
                const coverSrc =
                  p.coverImageDataUrl ||
                  p.versions.find((v) => v.coverImageDataUrl)?.coverImageDataUrl ||
                  (idx % 2 === 0
                    ? "/assets/aistudio/contact_0_d8882b98.jpg"
                    : "/assets/aistudio/00_contact_sheet_1_to_8_c3d12ba2.png");
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProject?.(p.id);
                      setSubTab("create");
                    }}
                    className={`portal-3d-card group relative aspect-square rounded-2xl overflow-hidden text-right flex flex-col justify-end ${
                      isSelected
                        ? "border-amber-400/80 ring-2 ring-amber-400/40"
                        : "hover:border-emerald-400/60"
                    }`}
                  >
                    <img
                      src={coverSrc}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover portrait-bottom-fade group-hover:scale-105 transition-transform duration-300"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#040810] via-[#040810]/65 to-transparent"
                      aria-hidden="true"
                    />

                    {/* Top Meta Badges */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between text-[10px]">
                      <span className="px-2 py-0.5 rounded-md bg-black/65 border border-white/15 font-mono text-amber-300">
                        Suno {p.sunoVersion}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-black/65 border border-emerald-400/30 font-mono text-emerald-300">
                        {p.bpm} BPM
                      </span>
                    </div>

                    {/* Bottom Faded Metadata */}
                    <div className="relative z-10 p-3.5 space-y-1">
                      <div className="text-sm font-extrabold text-white truncate group-hover:text-amber-300 transition-colors">
                        {ensureGTitle(p.title)}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-300">
                        <span className="truncate">
                          {p.selectedPromptName || "پرامپت مهندسی‌شده"}
                        </span>
                        <span className="font-mono text-cyan-300 shrink-0">
                          {p.versions.length} نسخه
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 1: EXACT 10-BOX GEMINI SUNO ENGINEERING PIPELINE */}
      {subTab === "create" && (
        <div className="space-y-5">
          {/* BOX 0: Raw Idea / Lyrics Input + Start Gemini Engineering */}
          <section className="portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-extrabold">
                  جعبه ۰ · ورودی شعر خام و تنظیم اولیه
                </span>
                <button
                  type="button"
                  onClick={() => setIsInstrumental(false)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors ${
                    !isInstrumental
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                      : "bg-white/[0.04] text-slate-400 border border-white/10"
                  }`}
                >
                  با کلام (Vocal)
                </button>
                <button
                  type="button"
                  onClick={() => setIsInstrumental(true)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors ${
                    isInstrumental
                      ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                      : "bg-white/[0.04] text-slate-400 border border-white/10"
                  }`}
                >
                  بی‌کلام (Instrumental)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preventFinalChorusRepeat}
                    onChange={(e) => setPreventFinalChorusRepeat(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-emerald-500"
                  />
                  <span>جلوگیری از تکرار کورس پایانی</span>
                </label>
                <CopyCornerBtn text={originalLyrics} />
              </div>
            </div>

            <textarea
              value={originalLyrics}
              onChange={(e) => setOriginalLyrics(e.target.value)}
              rows={5}
              placeholder="ایده یا متن خام ترانه خود را اینجا بنویسید؛ متن اصلی شما هرگز به‌صورت خودکار تغییر داده نمی‌شود..."
              className="w-full p-3.5 rounded-xl border border-white/12 bg-[#050A12] text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400/60"
            />

            {/* Optional Vocal Reference ("صدای من / پرسونا") + Amard 35/50/60 Presets */}
            <div className="portal-subsurface rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Mic className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-bold text-white">
                  مرجع صدای من / پرسونا برای سونو (آ۱۲–آ۱۴):
                </span>
                <select
                  value={referenceVocalClipId}
                  onChange={(e) => setReferenceVocalClipId(e.target.value)}
                  className="h-8 px-2.5 rounded-lg bg-[#050A12] border border-white/12 text-xs text-slate-200"
                >
                  <option value="">بدون فایل مرجع (فقط سبک و متن)</option>
                  {vocalReferenceClips.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.profileName} · {c.text.slice(0, 32)}...
                    </option>
                  ))}
                  {profiles.map((pr) => (
                    <option key={`prof_${pr.id}`} value={`prof:${pr.id}`}>
                      پروفایل کلون: {pr.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400">تأثیر مرجع آمارد:</span>
                {[35, 50, 60].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAudioInfluence(val)}
                    className={`h-7 px-2.5 rounded-lg font-mono font-bold border ${
                      audioInfluence === val
                        ? "bg-amber-400 text-slate-950 border-amber-300"
                        : "bg-white/[0.04] border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => void handleRunGeminiEngineering()}
                disabled={isEngineering}
                className="h-11 px-6 rounded-xl bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 text-xs font-extrabold hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 transition-all flex items-center gap-2 shadow-[0_8px_24px_rgba(245,158,11,0.28)]"
              >
                {isEngineering ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال مهندسی جمینای و مقایسه ۲۱ پرامپت...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>شروع مهندسی جمینای</span>
                  </>
                )}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab("cover_grid")}
                  className="h-10 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-bold text-slate-200 hover:bg-white/[0.1] flex items-center gap-1.5"
                >
                  <Grid className="w-4 h-4 text-amber-300" />
                  <span>گالری کاور ۳ بعدی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>ارسال و ساخت در Suno</span>
                </button>
              </div>
            </div>
          </section>

          {/* BOXES 1, 2, 3: Title (G) | Structured Lyrics | Gemini Engineering Explanation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* BOX 1: Song Title (G) */}
            <section className="lg:col-span-4 portal-3d-card rounded-2xl p-4 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-300">
                  جعبه ۱ · اسم ترانه با فرمت (G)
                </span>
                <CopyCornerBtn text={ensureGTitle(title)} />
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setTitle((prev) => ensureGTitle(prev))}
                className="w-full h-11 px-3.5 rounded-xl bg-[#050A12] border border-white/12 text-sm font-extrabold text-white focus:outline-none focus:border-amber-400"
              />
              <p className="text-[11px] text-slate-400">
                تمام خروجی‌های جمینای برای تمایز از سایر آثار با نشان <code className="text-amber-300 font-mono">(G)</code> نام‌گذاری می‌شوند.
              </p>
            </section>

            {/* BOX 2: Structured Lyrics (Original words preserved) */}
            <section className="lg:col-span-4 portal-3d-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300">
                  جعبه ۲ · شعر ساختاریافته (حفظ متن اصلی)
                </span>
                <CopyCornerBtn text={workingLyrics || originalLyrics} />
              </div>
              <textarea
                value={workingLyrics}
                onChange={(e) => setWorkingLyrics(e.target.value)}
                rows={4}
                placeholder="پس از زدن شروع مهندسی جمینای، شعر همراه با تگ‌های [Intro] و [Chorus] اینجا قرار می‌گیرد..."
                className="w-full p-2.5 rounded-xl bg-[#050A12] border border-white/12 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400"
              />
            </section>

            {/* BOX 3: Gemini Engineering Explanation & 5-Box Contract */}
            <section className="lg:col-span-4 portal-3d-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-cyan-300">
                  جعبه ۳ · دلیل و تحلیل مهندسی جمینای
                </span>
                <CopyCornerBtn
                  text={
                    engineering
                      ? `${engineering.bestPrompt.titleFa}\n${engineering.bestPrompt.reasonFa}\nسبک: ${engineering.fiveBoxes.styleFa}\nسازها: ${engineering.fiveBoxes.instrumentsFa}`
                      : ""
                  }
                />
              </div>

              {engineering ? (
                <div className="space-y-1.5 text-[11px] text-slate-200 max-h-32 overflow-y-auto pr-1">
                  <div className="font-bold text-white">
                    پرامپت منتخب: {engineering.bestPrompt.titleFa} ({engineering.bestPrompt.score}%)
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {engineering.bestPrompt.reasonFa}
                  </p>
                  <div className="text-emerald-300">
                    سازبندی ۵-خانه‌ای: {engineering.fiveBoxes.instrumentsFa}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  پس از زدن «شروع مهندسی جمینای»، دلیل انتخاب ژانر، سازها، وزن، ریتم و چک‌لیست تلفظ فارسی اینجا نمایش داده می‌شود.
                </p>
              )}
            </section>
          </div>

          {/* BOXES 4, 5, 6: Three Ranked Style & Structure Suggestions + User 4th Choice Selector */}
          <section className="portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  جعبه‌های ۴، ۵ و ۶ · سه پیشنهاد برتر جمینای و انتخاب نهایی شما
                </h2>
                <p className="text-[11px] text-slate-400">
                  هر کدام را مستقیم انتخاب کنید، گزینه ۱ و ۲ را ادغام کنید یا گزینه ۴ ترکیبی دلخواه خودتان را بنویسید.
                </p>
              </div>

              {engineering && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "1", label: "گزینه ۱" },
                      { id: "2", label: "گزینه ۲" },
                      { id: "3", label: "گزینه ۳" },
                      { id: "merge_1_2", label: "ادغام ۱ و ۲" },
                      { id: "custom_4", label: "گزینه ۴ دلخواه" },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => applyChoiceMode(btn.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors ${
                        selectedChoiceMode === btn.id
                          ? "bg-amber-400 text-slate-950 border-amber-300"
                          : "bg-[#050A12] border-white/12 text-slate-200 hover:border-emerald-400/50"
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!engineering ? (
              <div className="portal-subsurface rounded-xl p-6 text-center text-xs text-slate-400">
                دکمه «شروع مهندسی جمینای» در جعبه ۰ را بزنید تا ۳ گزینه تخصصی با دلیل و ساختار جداگانه ساخته شود.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {threeCombinedChoices.map((item) => {
                    const boxNum = item.index + 3; // 4, 5, 6
                    const active = selectedChoiceMode === String(item.index);
                    const combinedCopy = `${item.structure.titleFa}\n${item.prompt.stylePromptEn}\n\n${item.structure.structuredLyrics}`;
                    return (
                      <article
                        key={item.structure.id || item.index}
                        className={`rounded-2xl p-4 space-y-2.5 flex flex-col justify-between ${
                          active ? "portal-card-accent" : "portal-subsurface"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-emerald-300">
                              جعبه {boxNum.toLocaleString("fa-IR")} ·{" "}
                              {item.structure.tag || "پیشنهاد جمینای"}
                            </span>
                            <CopyCornerBtn text={combinedCopy} />
                          </div>
                          <h3 className="text-xs font-extrabold text-white">
                            {item.structure.titleFa}
                          </h3>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {item.structure.reasonFa}
                          </p>
                          <div className="text-[10px] font-mono text-cyan-300 truncate" dir="ltr">
                            {item.structure.sections.join(" → ")}
                          </div>
                          <div
                            className="p-2 rounded-lg bg-[#040810] border border-white/10 text-[10px] font-mono text-amber-200 truncate"
                            dir="ltr"
                          >
                            {item.prompt.stylePromptEn}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            applyChoiceMode(String(item.index) as "1" | "2" | "3")
                          }
                          className={`w-full h-8 rounded-lg text-xs font-bold transition-colors ${
                            active
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-white/[0.06] text-white hover:bg-emerald-500/20"
                          }`}
                        >
                          {active
                            ? `انتخاب‌شده (گزینه ${item.index})`
                            : `انتخاب گزینه ${item.index}`}
                        </button>
                      </article>
                    );
                  })}
                </div>

                {/* User Confirmation Box + 4th Custom Blend Input */}
                <div className="portal-subsurface rounded-xl p-3.5 flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={customChoiceNote}
                    onChange={(e) => setCustomChoiceNote(e.target.value)}
                    placeholder="گزینه ۴ دلخواه شما (مثلاً: solo kamancheh bridge + softer ending without drums)..."
                    className="flex-1 min-w-[240px] h-9 px-3 rounded-lg bg-[#050A12] border border-white/12 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => applyChoiceMode("custom_4")}
                    className="h-9 px-4 rounded-lg bg-amber-400/20 border border-amber-400/45 text-amber-200 text-xs font-bold hover:bg-amber-400/30 whitespace-nowrap"
                  >
                    اعمال گزینه ۴ دلخواه در کادر نهایی
                  </button>
                </div>
              </>
            )}

            {/* Separate Optional Lyric Fixes (Original Lyrics Protected) */}
            {lyricFixes.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-xs font-bold text-amber-300">
                  پیشنهادهای اختیاری وزن، قافیه و ابهام (فقط با تأیید تک‌تک شما اعمال می‌شوند):
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {lyricFixes.map((fix) => (
                    <div
                      key={fix.id}
                      className="p-2.5 rounded-xl bg-[#050A12] border border-white/10 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-slate-400 line-through truncate">
                          {fix.lineOriginal}
                        </div>
                        <div className="text-emerald-300 font-bold truncate">
                          {fix.lineSuggested}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {fix.reasonFa}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={fix.applied}
                        onClick={() => applySingleFix(fix.id)}
                        className={`h-7 px-2.5 rounded-lg text-[10px] font-bold shrink-0 ${
                          fix.applied
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        }`}
                      >
                        {fix.applied ? "اعمال شد" : "تأیید"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* BOXES 7, 8, 9, 10: Final Suno Lyrics | Final Style (<1000) | Exclude Styles | Sliders & Output Trigger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* BOX 7: Final Lyrics Ready for Suno */}
            <section className="lg:col-span-6 portal-3d-card rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300">
                  جعبه ۷ · متن نهایی آماده درج در Suno (Lyrics)
                </span>
                <CopyCornerBtn text={workingLyrics || originalLyrics} />
              </div>
              <textarea
                value={workingLyrics}
                onChange={(e) => setWorkingLyrics(e.target.value)}
                rows={7}
                disabled={isInstrumental}
                placeholder={
                  isInstrumental
                    ? "حالت بی‌کلام (Instrumental) فعال است."
                    : "متن نهایی آماده ارسال به Suno..."
                }
                className="w-full p-3 rounded-xl bg-[#050A12] border border-emerald-500/25 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400 disabled:opacity-50"
              />
            </section>

            {/* Right Stack: BOX 8 (Style), BOX 9 (Exclude), BOX 10 (Sliders + Outputs) */}
            <div className="lg:col-span-6 space-y-4">
              {/* BOX 8: Final Style Prompt (<1000) */}
              <section className="portal-3d-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-amber-300">
                      جعبه ۸ · پرامپت سبک (Style of Music)
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        stylePrompt.length > 980 ? "text-rose-400" : "text-emerald-300"
                      }`}
                      dir="ltr"
                    >
                      {stylePrompt.length}/1000
                    </span>
                  </div>
                  <CopyCornerBtn text={stylePrompt} />
                </div>
                <textarea
                  value={stylePrompt}
                  onChange={(e) => setStylePrompt(e.target.value.slice(0, 1000))}
                  rows={3}
                  dir="ltr"
                  className="w-full p-2.5 rounded-xl bg-[#050A12] border border-white/12 text-xs font-mono text-emerald-100 leading-relaxed focus:outline-none focus:border-emerald-400"
                />
              </section>

              {/* BOX 9: Exclude Styles */}
              <section className="portal-3d-card rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-rose-300">
                    جعبه ۹ · موارد حذفی (Exclude Styles — قاعده آ۹۵)
                  </span>
                  <CopyCornerBtn text={excludeStyles} />
                </div>
                <input
                  type="text"
                  value={excludeStyles}
                  onChange={(e) => setExcludeStyles(e.target.value)}
                  dir="ltr"
                  className="w-full h-9 px-3 rounded-xl bg-[#050A12] border border-white/12 text-xs font-mono text-rose-200 focus:outline-none focus:border-rose-400"
                />
              </section>

              {/* BOX 10: Sliders + Dispatch + Outputs */}
              <section className="portal-3d-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-cyan-300">
                    جعبه ۱۰ · درصدهای سونو و تولید برداشت الف و ب
                  </span>
                  <CopyCornerBtn
                    text={`Style Weight: ${styleWeight}% | Weirdness: ${weirdness}% | Audio Influence: ${audioInfluence}% | BPM: ${bpm}`}
                    label="کپی تنظیمات"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-300">Style</span>
                      <span className="font-mono text-emerald-300">{styleWeight}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={styleWeight}
                      onChange={(e) => setStyleWeight(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-300">Weirdness</span>
                      <span className="font-mono text-cyan-300">{weirdness}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={weirdness}
                      onChange={(e) => setWeirdness(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-300">Audio</span>
                      <span className="font-mono text-amber-300">{audioInfluence}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      value={audioInfluence}
                      onChange={(e) => setAudioInfluence(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-300">BPM</span>
                      <span className="font-mono text-white">{bpm}</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={140}
                      value={bpm}
                      onChange={(e) => setBpm(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void copySunoReadyPackage()}
                    className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-bold text-white hover:bg-white/[0.1] flex items-center gap-1.5"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{copySuccess || "کپی یکپارچه ۱۰ جعبه"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleGenerateLyriaPreview(true)}
                    disabled={isGeneratingLyria}
                    className="h-9 px-3.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 flex items-center gap-1.5"
                  >
                    {isGeneratingLyria ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>تولید برداشت الف و ب (Lyria)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowConfirmModal(true)}
                    className="h-9 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 flex items-center gap-1.5 mr-auto"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>تأیید و ارسال به Suno</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRACK A & B RETURN, GEMINI QA, DUAL-COLOR COMPARE, STEMS & USESUNO DOWNLOADS */}
      {subTab === "qa" && (
        <div className="space-y-5">
          {/* Import Track A / B or Generate Lyria Dual Takes */}
          <section className="portal-3d-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-white">
                دریافت برداشت الف و ب، تفکیک وکال و ساز، مقایسه دو رنگ و دانلود UseSuno
              </h2>
              <p className="text-xs text-slate-400">
                می‌توانید خروجی‌های Suno (یک یا دو فایل MP3/WAV همزمان) را برگردانید یا ۲ برداشت Lyria بسازید و با هم مقایسه کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={audioUploadRef}
                type="file"
                multiple
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleImportReturnedFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => audioUploadRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>برگرداندن فایل الف / ب از Suno</span>
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateLyriaPreview(true)}
                disabled={isGeneratingLyria}
                className="h-10 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/12 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 transition-colors flex items-center gap-1.5"
              >
                {isGeneratingLyria ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>ساخت ۲ برداشت جمینای Lyria</span>
              </button>
            </div>
          </section>

          {/* Track A vs Track B Gemini Dual-Color Comparison Box */}
          {audioVersions.length >= 2 && (
            <section className="portal-card-gold rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold text-amber-300">
                    مقایسه دو رنگ نسخه الف (قرمز) و نسخه ب (سبز) توسط جمینای ۴
                  </div>
                  <p className="text-[11px] text-slate-300">
                    جمینای ۴ به هر دو فایل گوش می‌دهد و در یک جدول ترکیبی ۰ تا ۱۰ مشخص می‌کند کدام برداشت برای انتشار یا کاور بهتر است.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={compareIdA}
                    onChange={(e) => setCompareIdA(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#050A12] border border-rose-400/35 text-xs text-rose-200 max-w-[180px]"
                  >
                    {audioVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        الف: {v.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={compareIdB}
                    onChange={(e) => setCompareIdB(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#050A12] border border-emerald-400/35 text-xs text-emerald-200 max-w-[180px]"
                  >
                    {audioVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        ب: {v.title}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => void handleRunAbComparison()}
                    disabled={isComparingAb}
                    className="h-9 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 flex items-center gap-1.5"
                  >
                    {isComparingAb ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>مقایسه شنیداری الف و ب</span>
                  </button>
                </div>
              </div>

              {abComparison && (
                <BeforeAfterCompareCard
                  comparison={abComparison}
                  titleFa="جدول داوری دو رنگ برداشت الف و ب (جمینای ۴)"
                />
              )}
            </section>
          )}

          {/* Separated 4 Stems Preview if generated inside Suno */}
          {stemLayers && (
            <section className="portal-card-cyan rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-cyan-200">
                  لایه‌های تفکیک‌شده (جداسازی وکال و ساز — قاعده آ۹)
                </div>
                <span className="text-[11px] text-slate-400">
                  {stemLayers.methodLabelFa}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { label: "وکال جداشده (Lead Vocal)", b64: stemLayers.vocalBase64, file: "stem-vocal" },
                  { label: "سازهای ملودیک (Instruments)", b64: stemLayers.instrumentsBase64, file: "stem-instruments" },
                  { label: "بیس و کوبه‌ای (Bass & Drums)", b64: stemLayers.bassDrumsBase64, file: "stem-bass-drums" },
                  { label: "بیکلام / کارائوکه (Instrumental Bed)", b64: stemLayers.instrumentalBase64, file: "stem-karaoke" },
                ].map((st) => (
                  <div
                    key={st.file}
                    className="portal-subsurface rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{st.label}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void exportAudioAsFormat(
                              st.b64,
                              "audio/wav",
                              "mp3",
                              `${title}-${st.file}`
                            )
                          }
                          className="h-6 px-2 rounded bg-white/[0.06] text-[10px] text-emerald-300 hover:bg-emerald-500/20"
                        >
                          MP3
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void exportAudioAsFormat(
                              st.b64,
                              "audio/wav",
                              "wav",
                              `${title}-${st.file}`
                            )
                          }
                          className="h-6 px-2 rounded bg-white/[0.06] text-[10px] text-cyan-300 hover:bg-cyan-500/20"
                        >
                          WAV
                        </button>
                      </div>
                    </div>
                    <WaveformPlayer audioSource={st.b64} mimeType="audio/wav" compact />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Track Versions List with Full UseSuno Download Suite */}
          {versions.length === 0 ? (
            <div className="portal-3d-card rounded-2xl p-10 text-center text-xs text-slate-400">
              هنوز نسخه‌ای در این پروژه ثبت نشده است. از تب مهندسی ۱۰ جعبه دکمه ارسال را بزنید یا فایل‌های Suno را وارد کنید.
            </div>
          ) : (
            <div className="space-y-4">
              {versions.map((ver) => (
                <article
                  key={ver.id}
                  className="portal-3d-card rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-extrabold text-white">{ver.title}</span>
                        <span>·</span>
                        <span className="font-mono text-amber-300">
                          نسخه {ver.versionNumber} (Suno {ver.modelVersion})
                        </span>
                        <span>·</span>
                        <span>
                          {ver.sourceEngine === "suno_mcp"
                            ? "Suno MCP"
                            : ver.sourceEngine === "lyria_preview"
                            ? "جمینای Lyria"
                            : ver.sourceEngine === "imported_audio"
                            ? "فایل واردشده Suno"
                            : "بسته آماده Suno"}
                        </span>
                      </div>
                      <p
                        className="text-[11px] font-mono text-slate-400 truncate max-w-2xl"
                        dir="ltr"
                      >
                        {ver.stylePrompt}
                      </p>
                    </div>

                    {/* UseSuno-Style Complete Action & Download Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {ver.audioBase64 && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRunGeminiQa(ver)}
                            disabled={isAnalyzingQa && qaVersionId === ver.id}
                            className="h-8 px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 flex items-center gap-1"
                          >
                            {isAnalyzingQa && qaVersionId === ver.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>شنیدن جمینای ۴</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleSeparateVersionStems(ver)}
                            disabled={isSeparatingStems}
                            className="h-8 px-3 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 flex items-center gap-1"
                          >
                            {isSeparatingStems ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Layers className="w-3.5 h-3.5" />
                            )}
                            <span>جداسازی وکال/ساز</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const bin = atob(ver.audioBase64!);
                              const arr = new Uint8Array(bin.length);
                              for (let i = 0; i < bin.length; i++)
                                arr[i] = bin.charCodeAt(i);
                              const blob = new Blob([arr], {
                                type: ver.mimeType || "audio/mpeg",
                              });
                              onSendAudioToMastering(
                                blob,
                                ver.mimeType || "audio/mpeg",
                                `${ver.title}-v${ver.versionNumber}.wav`,
                                "استودیو Suno"
                              );
                            }}
                            className="h-8 px-3 rounded-lg border border-cyan-400/35 bg-cyan-500/12 text-cyan-200 text-xs font-bold hover:bg-cyan-500/20 flex items-center gap-1"
                          >
                            <Wind className="w-3.5 h-3.5" />
                            <span>مستر لایه‌ای</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void exportAudioAsFormat(
                                ver.audioBase64!,
                                ver.mimeType || "audio/mpeg",
                                "mp3",
                                `${ver.title}-v${ver.versionNumber}`
                              )
                            }
                            className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>MP3</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void exportAudioAsFormat(
                                ver.audioBase64!,
                                ver.mimeType || "audio/wav",
                                "wav",
                                `${ver.title}-v${ver.versionNumber}`
                              )
                            }
                            className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1"
                          >
                            <FileAudio className="w-3 h-3" />
                            <span>WAV</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDownloadVersionVideo(ver)}
                            disabled={isExportingVideoId === ver.id}
                            className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1"
                          >
                            {isExportingVideoId === ver.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Film className="w-3 h-3" />
                            )}
                            <span>MP4</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(
                            getCoverOrFallback(),
                            `${ver.title}-cover.png`
                          )
                        }
                        className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>کاور</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `TITLE: ${ver.title}\nMODEL: Suno ${ver.modelVersion}\n\nSTYLE:\n${ver.stylePrompt}\n\nEXCLUDE:\n${ver.excludeStyles}\n\nLYRICS:\n${ver.lyrics}`,
                            `${ver.title}-suno-v${ver.versionNumber}.txt`
                          )
                        }
                        className="h-8 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1]"
                      >
                        متن
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadUseSunoZip(ver)}
                        disabled={isExportingZipId === ver.id}
                        className="h-8 px-3 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200 text-xs font-bold hover:bg-amber-500/25 flex items-center gap-1"
                      >
                        {isExportingZipId === ver.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <FileArchive className="w-3 h-3" />
                        )}
                        <span>ZIP کامل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void persistProject({ versions }).then((p) =>
                            onOpenMediaStudio(p.id)
                          );
                        }}
                        className="h-8 px-3 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-xs font-bold hover:bg-emerald-500/20 flex items-center gap-1"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>تیزر و ۸ فریم</span>
                      </button>
                    </div>
                  </div>

                  {ver.audioBase64 && (
                    <WaveformPlayer
                      audioSource={ver.audioBase64}
                      mimeType={ver.mimeType || "audio/mpeg"}
                      compact
                      accentVariant="amber"
                      showVisualizerToggle
                      showSkipButtons
                    />
                  )}

                  {ver.qaReport && (
                    <div className="portal-subsurface rounded-xl p-4 space-y-3 border border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            گزارش شنیداری کلمه‌به‌کلمه جمینای ۴
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              ver.qaReport.passedThreshold
                                ? "text-emerald-300"
                                : "text-amber-300"
                            }`}
                          >
                            {ver.qaReport.passedThreshold
                              ? "تأییدشده برای مستر و کاور"
                              : "نیازمند اصلاح موضعی"}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
                          {ver.qaReport.totalScore} / 100
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                        {[
                          {
                            label: "تلفظ فارسی",
                            val: ver.qaReport.persianDictionScore,
                            max: 30,
                          },
                          {
                            label: "ملودی و ساختار",
                            val: ver.qaReport.melodyFidelityScore,
                            max: 25,
                          },
                          {
                            label: "اصالت ساز",
                            val: ver.qaReport.instrumentColorScore,
                            max: 20,
                          },
                          {
                            label: "کیفیت وکال",
                            val: ver.qaReport.vocalQualityScore,
                            max: 15,
                          },
                          {
                            label: "میکس و وضوح",
                            val: ver.qaReport.mixClarityScore,
                            max: 10,
                          },
                        ].map((m) => (
                          <div
                            key={m.label}
                            className="p-2 rounded-lg bg-[#050A12] border border-white/10 text-center"
                          >
                            <div className="text-[11px] text-slate-400">{m.label}</div>
                            <div className="font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                              {m.val}/{m.max}
                            </div>
                          </div>
                        ))}
                      </div>

                      <p className="text-xs text-slate-200 leading-relaxed">
                        {ver.qaReport.wordByWordNotesFa}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROMPT GALLERY + DASTGAH + INSTRUMENTS + 130 RULES */}
      {subTab === "gallery" && (
        <div className="space-y-4">
          <div className="portal-3d-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={galleryQuery}
                onChange={(e) => setGalleryQuery(e.target.value)}
                placeholder="جستجو در نام سبک، ساز (تار، کمانچه، دوتار)، حال‌وهوا یا کد درس (آ۷۰)..."
                className="w-full h-10 pr-9 pl-3 rounded-xl border border-white/10 bg-[#060D17] text-xs text-white focus:outline-none focus:border-emerald-400/60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
              {(
                [
                  { id: "prompts", label: "پرامپت‌های ضمیمه" },
                  { id: "dastgah", label: "دستگاه و آواز" },
                  { id: "instruments", label: "۱۲ ساز ایرانی" },
                  { id: "rules", label: "فهرست قواعد آمارد" },
                ] as const
              ).map((kt) => (
                <button
                  key={kt.id}
                  type="button"
                  onClick={() => setKnowledgeTab(kt.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    knowledgeTab === kt.id
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {kt.label}
                </button>
              ))}
            </div>
          </div>

          {knowledgeTab === "prompts" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "همه دسته‌ها" },
                    { id: "workshop", label: "کارگاه‌های میلاد" },
                    { id: "pop", label: "پاپ و پاپ‌راک" },
                    { id: "classical", label: "سنتی و دستگاهی" },
                    { id: "regional", label: "نواحی ایران" },
                    { id: "cinematic", label: "سینمایی و تیزر" },
                    { id: "urban", label: "رپ و مدرن" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setGalleryCategory(cat.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      galleryCategory === cat.id
                        ? "bg-amber-400 text-slate-950 font-bold"
                        : "bg-[#070F1B] border border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredGallery.map((item) => (
                  <article
                    key={item.id}
                    className="portal-3d-card rounded-2xl p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="text-amber-300 font-semibold">
                          {item.categoryFa}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono">
                            {item.bpm} BPM · {item.meter}
                          </span>
                          <CopyCornerBtn text={item.stylePromptEn} />
                        </div>
                      </div>
                      <h3 className="text-sm font-bold text-white">{item.titleFa}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {item.recommendationNoteFa}
                      </p>
                      <div className="text-[11px] text-emerald-300">
                        سازها: {item.instrumentsFa.join(" · ")}
                      </div>
                      <p
                        dir="ltr"
                        className="p-2.5 rounded-xl bg-[#050A12] border border-white/10 text-[11px] font-mono text-slate-200 leading-relaxed"
                      >
                        {item.stylePromptEn}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        منبع: {item.sourceRef}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setStylePrompt(item.stylePromptEn);
                        setExcludeStyles(item.excludeStylesEn);
                        setIsInstrumental(item.isInstrumental);
                        setSelectedPromptName(item.titleFa);
                        setSubTab("create");
                        setNoticeMsg(`پرامپت «${item.titleFa}» در استودیو Suno اعمال شد.`);
                      }}
                      className="w-full h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-bold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950 transition-colors"
                    >
                      اعمال در جعبه‌های ساخت Suno
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}

          {knowledgeTab === "dastgah" && (
            <div className="portal-3d-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
              {PERSIAN_DASTGAH_GUIDE.map((d) => (
                <div
                  key={d.name}
                  className="p-3.5 rounded-xl bg-[#050A12] border border-white/10 space-y-1"
                >
                  <div className="text-sm font-bold text-amber-300">{d.name}</div>
                  <div className="text-xs text-white">{d.role}</div>
                  <div className="text-xs text-emerald-300">
                    سازهای همراه: {d.instruments}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    آوازها و گوشه‌ها: {d.avaz}
                  </div>
                </div>
              ))}
            </div>
          )}

          {knowledgeTab === "instruments" && (
            <div className="portal-3d-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
              {PERSIAN_INSTRUMENTS_GUIDE.map((ins) => (
                <div
                  key={ins.nameEn}
                  className="p-3.5 rounded-xl bg-[#050A12] border border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{ins.nameFa}</span>
                    <span className="text-xs font-mono text-cyan-300">
                      {ins.nameEn}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">{ins.roleFa}</div>
                </div>
              ))}
            </div>
          )}

          {knowledgeTab === "rules" && (
            <div className="portal-3d-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredRules.map((r) => (
                <div
                  key={r.code}
                  className="p-3.5 rounded-xl bg-[#050A12] border border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-300">
                      {r.code} · {r.titleFa}
                    </span>
                    <span className="text-slate-400">{r.category}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{r.tipFa}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRE-BUILD CONFIRMATION MODAL */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="portal-card-accent rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white">
                تأیید نهایی پیش از ساخت در Suno ({sunoVersion})
              </h2>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                بستن
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-[#050A12] border border-white/10">
                <span className="text-slate-400">عنوان قطعه: </span>
                <span className="font-bold text-white">{ensureGTitle(title)}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span className="text-amber-300 font-mono">
                  Suno {sunoVersion} · Style {styleWeight}% · Weirdness {weirdness}% · Audio{" "}
                  {audioInfluence}%
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#050A12] border border-white/10 space-y-1">
                <div className="font-bold text-emerald-300">Style Prompt:</div>
                <p dir="ltr" className="font-mono text-[11px] text-slate-200">
                  {stylePrompt}
                </p>
                <div className="font-bold text-rose-300 pt-1">Exclude Styles:</div>
                <p dir="ltr" className="font-mono text-[11px] text-rose-200">
                  {excludeStyles}
                </p>
              </div>

              {!isInstrumental && (
                <div className="p-3 rounded-xl bg-[#050A12] border border-white/10 space-y-1">
                  <div className="font-bold text-cyan-300">Lyrics & Structure:</div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-200 max-h-40 overflow-y-auto">
                    {workingLyrics || originalLyrics}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="h-10 px-4 rounded-xl border border-white/15 text-xs font-semibold text-slate-300 hover:text-white"
              >
                ویرایش بیشتر
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateLyriaPreview(true)}
                disabled={isGeneratingLyria || isDispatchingSuno}
                className="h-10 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 flex items-center gap-1.5"
              >
                {isGeneratingLyria ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>۲ برداشت جمینای Lyria</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDispatchToSunoMcp()}
                disabled={isDispatchingSuno || isGeneratingLyria}
                className="h-10 px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 flex items-center gap-2"
              >
                {isDispatchingSuno ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>
                  {serverMcpConfigured || sunoMcpUrl
                    ? "ارسال به Suno MCP"
                    : "ثبت نسخه + کپی بسته Suno"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
