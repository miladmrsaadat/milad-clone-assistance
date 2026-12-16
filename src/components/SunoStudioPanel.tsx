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
  FileAudio,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music2,
  RefreshCw,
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
  StudioProject,
  SunoAudioQaReport,
  SunoEngineeringResult,
  SunoModelVersion,
  SunoTrackVersion,
} from "../types/project.ts";
import { blobToBase64 } from "../utils/audio.ts";
import { downloadTextFile, exportAudioAsFormat } from "../utils/audioExport.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface SunoStudioPanelProps {
  project: StudioProject | null;
  sunoMcpUrl: string;
  onSaveProject: (project: StudioProject) => Promise<void>;
  onSendAudioToMastering: (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => void;
  onOpenMediaStudio: (projectId: string) => void;
}

type SunoSubTab = "create" | "structures" | "gallery" | "qa";

export function SunoStudioPanel({
  project,
  sunoMcpUrl,
  onSaveProject,
  onSendAudioToMastering,
  onOpenMediaStudio,
}: SunoStudioPanelProps) {
  const audioUploadRef = useRef<HTMLInputElement | null>(null);

  const [subTab, setSubTab] = useState<SunoSubTab>("create");
  const [title, setTitle] = useState(project?.title || "مرا نترسانید");
  const [sunoVersion, setSunoVersion] = useState<SunoModelVersion>(
    project?.sunoVersion || "v6"
  );
  const [isInstrumental, setIsInstrumental] = useState(
    project?.isInstrumental ?? false
  );
  const [advancedMode, setAdvancedMode] = useState(true);
  const [preventFinalChorusRepeat, setPreventFinalChorusRepeat] = useState(
    project?.preventFinalChorusRepeat ?? true
  );

  // Original Lyrics stays untouched unless Milad explicitly chooses an arranged version or approves diffs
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
  const [versions, setVersions] = useState<SunoTrackVersion[]>(
    project?.versions || []
  );

  const [isEngineering, setIsEngineering] = useState(false);
  const [isCheckingMcp, setIsCheckingMcp] = useState(false);
  const [serverMcpConfigured, setServerMcpConfigured] = useState(false);
  const [mcpStatusMessage, setMcpStatusMessage] = useState<string>("");
  const [isDispatchingSuno, setIsDispatchingSuno] = useState(false);
  const [isGeneratingLyria, setIsGeneratingLyria] = useState(false);
  const [isAnalyzingQa, setIsAnalyzingQa] = useState(false);
  const [qaVersionId, setQaVersionId] = useState<string | null>(null);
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
    setTitle(project.title);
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
    setEngineering(project.engineeringResult || null);
    setLyricFixes(project.engineeringResult?.lyricFixes || []);
    setSelectedStructureTitle(project.selectedStructureTitle || "");
    setSelectedPromptName(project.selectedPromptName || "");
    setVersions(project.versions || []);
  }, [project?.id]);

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

    const nextProj: StudioProject = {
      id: baseId,
      title: title.trim() || "پروژه موسیقی جدید",
      category: "suno_music",
      status:
        calcProgress >= 95
          ? "completed"
          : hasQaPass
          ? "mastered"
          : engineering || updatedVersions.length > 0
          ? "in_progress"
          : "idea",
      progressPercent: overrides?.progressPercent ?? Math.max(project?.progressPercent || 20, calcProgress),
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
      engineeringResult: engineering || undefined,
      versions: updatedVersions,
      linkedClipIds: project?.linkedClipIds || [],
      coverImageDataUrl: project?.coverImageDataUrl,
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

      setEngineering(data);
      setLyricFixes(data.lyricFixes || []);
      if (!title.trim() && data.suggestedTitleFa) {
        setTitle(data.suggestedTitleFa);
      }
      setStylePrompt(data.finalStylePromptEn || data.bestPrompt.stylePromptEn);
      setExcludeStyles(data.finalExcludeStylesEn || data.bestPrompt.excludeStylesEn);
      setSelectedPromptName(data.bestPrompt.titleFa);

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
        engineeringResult: data,
        stylePrompt: data.finalStylePromptEn || data.bestPrompt.stylePromptEn,
        excludeStyles: data.finalExcludeStylesEn || data.bestPrompt.excludeStylesEn,
        selectedPromptName: data.bestPrompt.titleFa,
        selectedStructureTitle: data.structures?.[0]?.titleFa || "",
        lyricsApproved: data.structures?.[0]?.structuredLyrics || originalLyrics,
        progressPercent: 50,
      });

      setNoticeMsg(
        "مهندسی سبک، انتخاب بهترین پرامپت از گالری، ۳ ساختار پیشنهادی جمینای و درصدها با حفظ شعر اصلی شما آماده شد!"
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
      `TITLE: ${title}`,
      `MODEL: Suno ${sunoVersion}`,
      `MODE: ${isInstrumental ? "Instrumental" : "Vocal"}`,
      `SLIDERS: Style ${styleWeight}% | Weirdness ${weirdness}% | Audio Influence ${audioInfluence}% | BPM ~${bpm}`,
      `\n--- STYLE PROMPT (${stylePrompt.length}/1000) ---\n${stylePrompt}`,
      `\n--- EXCLUDE STYLES ---\n${excludeStyles}`,
      `\n--- LYRICS (${selectedStructureTitle || "Original Preserved"}) ---\n${workingLyrics || originalLyrics}`,
    ].join("\n");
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
        title,
        model: sunoVersion,
        isInstrumental,
        lyrics: isInstrumental ? "" : workingLyrics || originalLyrics,
        style: stylePrompt,
        negativeTags: excludeStyles,
        styleWeight,
        weirdness,
        audioInfluence,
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
        result?: { audioBase64?: string; mimeType?: string };
      };

      const nextVer: SunoTrackVersion = {
        id: `ver_${Date.now()}`,
        versionNumber: versions.length + 1,
        createdAt: Date.now(),
        modelVersion: sunoVersion,
        title,
        lyrics: workingLyrics || originalLyrics,
        stylePrompt,
        excludeStyles,
        isInstrumental,
        styleWeight,
        weirdness,
        audioInfluence,
        sourceEngine: data.connected ? "suno_mcp" : "prompt_package",
        audioBase64: data.result?.audioBase64,
        mimeType: data.result?.mimeType || "audio/mpeg",
      };

      const nextVersions = [nextVer, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions });
      setShowConfirmModal(false);

      if (!data.connected) {
        await copySunoReadyPackage();
        setNoticeMsg(
          data.honestMessage ||
            data.error ||
            "اتصال مستقیم Suno MCP تنظیم نشده است؛ نسخه در کتابخانه ذخیره و بسته آماده ارسال کپی شد."
        );
      } else {
        setNoticeMsg("سفارش ساخت با موفقیت به Suno MCP ارسال و در کتابخانه ثبت شد.");
      }
      setSubTab("qa");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ارسال به Suno MCP.");
    } finally {
      setIsDispatchingSuno(false);
    }
  };

  const handleGenerateLyriaPreview = async (fullTrack = false) => {
    setIsGeneratingLyria(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/suno/lyria-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stylePrompt,
          lyrics: isInstrumental ? "" : workingLyrics || originalLyrics,
          fullTrack,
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

      const nextVer: SunoTrackVersion = {
        id: `ver_lyria_${Date.now()}`,
        versionNumber: versions.length + 1,
        createdAt: Date.now(),
        modelVersion: sunoVersion,
        title: `${title} (پیش‌شنید Lyria)`,
        lyrics: workingLyrics || originalLyrics,
        stylePrompt,
        excludeStyles,
        isInstrumental,
        styleWeight,
        weirdness,
        audioInfluence,
        sourceEngine: "lyria_preview",
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/mpeg",
      };

      const nextVersions = [nextVer, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions, progressPercent: 70 });
      setShowConfirmModal(false);
      setSubTab("qa");
      setNoticeMsg(
        "پیش‌شنید واقعی موزیک با موتور جمینای Lyria ساخته شد و آماده شنیدن و ارزیابی است."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید پیش‌شنید موزیک.");
    } finally {
      setIsGeneratingLyria(false);
    }
  };

  const handleImportReturnedAudio = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const base64 = await blobToBase64(file);
      const nextVer: SunoTrackVersion = {
        id: `ver_imp_${Date.now()}`,
        versionNumber: versions.length + 1,
        createdAt: Date.now(),
        modelVersion: sunoVersion,
        title: `${title} · ${file.name}`,
        lyrics: workingLyrics || originalLyrics,
        stylePrompt,
        excludeStyles,
        isInstrumental,
        styleWeight,
        weirdness,
        audioInfluence,
        sourceEngine: "imported_audio",
        audioBase64: base64,
        mimeType: file.type || "audio/mpeg",
      };
      const nextVersions = [nextVer, ...versions];
      setVersions(nextVersions);
      await persistProject({ versions: nextVersions, progressPercent: 75 });
      setNoticeMsg(
        `فایل «${file.name}» وارد پروژه شد. اکنون می‌توانید دکمه «شنیدن دقیق جمینای ۴» را بزنید.`
      );
    } catch {
      setErrorMsg("خطا در خواندن فایل صوتی واردشده.");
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

  return (
    <div className="space-y-5">
      {/* Top Suno Studio Header & Version Switch */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-extrabold text-white">
              استودیو ساخت آهنگ Suno و مهندسی سبک جمینای
            </h1>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-mono text-emerald-300">
              {serverMcpConfigured || sunoMcpUrl
                ? "Suno MCP متصل"
                : "حالت بسته آماده Suno + جمینای Lyria"}
            </span>
          </div>
          <p className="text-xs text-slate-300">
            شعر اصلی شما دست‌نخورده می‌ماند؛ جمینای تمام ۲۱ پرامپت ضمیمه و قواعد آمارد را می‌سنجد و ۳ ساختار بهینه، منفی‌ها و درصدها را می‌سازد.
          </p>
        </div>

        {/* Suno v6 vs v6.1 Toggle */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            className="h-10 px-4 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-bold text-white hover:bg-white/[0.1] transition-colors whitespace-nowrap"
          >
            ذخیره پروژه در کتابخانه
          </button>
        </div>
      </section>

      {/* Honest Suno v6.1 & MCP Transparency Notice */}
      {!isCheckingMcp && mcpStatusMessage && !sunoMcpUrl && (
        <div className="portal-subsurface rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <span>
            {mcpStatusMessage} (هر دو موتور v6 و v6.1 برای مقایسه روی تلفظ فارسی در دسترس هستند.)
          </span>
          <a
            href="https://usesuno.com"
            target="_blank"
            rel="noreferrer"
            className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <span>ابزار آرشیو و دانلود UseSuno</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#070F1B] border border-white/10">
        {(
          [
            { id: "create", label: "۱. ساخت آهنگ (Suno Create)", icon: Music2 },
            {
              id: "structures",
              label: `۲. ساختار ۳گانه و حفظ شعر (${engineering?.structures?.length || 0})`,
              icon: Layers,
            },
            {
              id: "gallery",
              label: `۳. گالری پرامپت‌ها و قوانین (${SUNO_PROMPT_GALLERY.length})`,
              icon: BookOpen,
            },
            {
              id: "qa",
              label: `۴. شنیدن جمینای ۴ و دانلود (${versions.length})`,
              icon: Disc3,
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

      {/* TAB 1: SUNO CREATE WORKSPACE */}
      {subTab === "create" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Right Column (7 cols): Title, Original Lyrics & Style Prompt */}
          <div className="lg:col-span-7 space-y-4">
            <section className="portal-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInstrumental(false)}
                    className={`h-9 px-3.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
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
                    className={`h-9 px-3.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      isInstrumental
                        ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40"
                        : "bg-white/[0.04] text-slate-400 border border-white/10"
                    }`}
                  >
                    بی‌کلام (Instrumental)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setAdvancedMode((p) => !p)}
                  className="h-9 px-3 rounded-lg border border-white/10 bg-[#060D17] text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sliders className="w-3.5 h-3.5 text-amber-400" />
                  <span>{advancedMode ? "نمای پیشرفته فعال" : "نمای ساده"}</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  عنوان قطعه (Song Title)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: مرا نترسانید یا وطن..."
                  className="w-full h-10 px-3.5 rounded-xl border border-white/10 bg-[#060D17] text-sm text-white focus:outline-none focus:border-emerald-400/60"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    متن اصلی ترانه یا ایده خام (حفظ متن اصلی بدون دستکاری خودکار)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preventFinalChorusRepeat}
                      onChange={(e) =>
                        setPreventFinalChorusRepeat(e.target.checked)
                      }
                      className="rounded border-slate-600 bg-slate-900 text-emerald-500"
                    />
                    <span>جلوگیری از تکرار کورس پایانی</span>
                  </label>
                </div>
                <textarea
                  value={originalLyrics}
                  onChange={(e) => setOriginalLyrics(e.target.value)}
                  rows={6}
                  placeholder="شعر یا ایده ترانه خود را اینجا بنویسید یا بچسبانید..."
                  className="w-full p-3.5 rounded-xl border border-white/10 bg-[#060D17] text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400/60"
                />
              </div>

              {!isInstrumental && workingLyrics && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-emerald-300">
                      متن چیدمان‌شده آماده ارسال به Suno ({selectedStructureTitle || "ساختار انتخابی"})
                    </label>
                    <button
                      type="button"
                      onClick={() => setWorkingLyrics(originalLyrics)}
                      className="text-[11px] text-slate-400 hover:text-white"
                    >
                      بازگردانی به متن خام
                    </button>
                  </div>
                  <textarea
                    value={workingLyrics}
                    onChange={(e) => setWorkingLyrics(e.target.value)}
                    rows={7}
                    className="w-full p-3.5 rounded-xl border border-emerald-500/25 bg-[#050C15] text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              {/* Primary Suno Action Strip */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleRunGeminiEngineering()}
                  disabled={isEngineering}
                  className="h-11 px-5 rounded-xl bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 text-xs font-extrabold hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 transition-all flex items-center gap-2 whitespace-nowrap shadow-[0_8px_24px_rgba(245,158,11,0.22)]"
                >
                  {isEngineering ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال تحلیل ۲۱ پرامپت و قواعد آمارد...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>مهندسی سبک جمینای + ۳ ساختار</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSubTab("gallery")}
                  className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-bold text-slate-200 hover:bg-white/[0.1] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Search className="w-4 h-4 text-cyan-400" />
                  <span>پیدا کردن بهترین پرامپت</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  className="h-11 px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors flex items-center gap-2 whitespace-nowrap mr-auto"
                >
                  <Send className="w-4 h-4" />
                  <span>تأیید و ساخت در Suno</span>
                </button>
              </div>
            </section>
          </div>

          {/* Left Column (5 cols): Style Prompt, Exclude Negative & Sliders */}
          <div className="lg:col-span-5 space-y-4">
            <section className="portal-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  کادر سبک موسیقی (Style Prompt)
                </span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    stylePrompt.length > 980 ? "text-rose-400" : "text-emerald-300"
                  }`}
                  dir="ltr"
                >
                  {stylePrompt.length} / 1000
                </span>
              </div>
              <textarea
                value={stylePrompt}
                onChange={(e) => setStylePrompt(e.target.value.slice(0, 1000))}
                rows={5}
                dir="ltr"
                placeholder="Persian emotional pop ballad, warm male baritone..."
                className="w-full p-3 rounded-xl border border-white/10 bg-[#060D17] text-xs font-mono text-emerald-100 leading-relaxed focus:outline-none focus:border-emerald-400/60"
              />

              {advancedMode && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      موارد حذفی (Exclude Styles — قاعده آ۹۵)
                    </label>
                    <input
                      type="text"
                      value={excludeStyles}
                      onChange={(e) => setExcludeStyles(e.target.value)}
                      dir="ltr"
                      className="w-full h-10 px-3 rounded-xl border border-white/10 bg-[#060D17] text-xs font-mono text-rose-200 focus:outline-none focus:border-rose-400/50"
                    />
                  </div>

                  {/* Quick 4-Take Experiment Presets from Workshop PDF Page 16 */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">
                      آزمون‌های درصد مهندسی (آ۱۴ / آ۱۱۲):
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: "مبنا (سبک ۶۵ / خلاقیت ۵۰)", sw: 65, w: 50, ai: 60 },
                        { label: "ساز دقیق‌تر (۸۰ / ۵۰)", sw: 80, w: 50, ai: 65 },
                        { label: "گذار تازه (۶۵ / ۶۵)", sw: 65, w: 65, ai: 50 },
                        { label: "آزادی بازتنظیم (۳۵ ملودی)", sw: 70, w: 55, ai: 35 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => {
                            setStyleWeight(p.sw);
                            setWeirdness(p.w);
                            setAudioInfluence(p.ai);
                          }}
                          className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#060D17] text-[11px] text-slate-300 hover:text-white hover:border-amber-400/40 transition-colors truncate"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sliders */}
                  <div className="space-y-3 pt-1">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">تأثیر سبک (Style Weight)</span>
                        <span className="font-mono text-emerald-300 tabular-nums">
                          {styleWeight}%
                        </span>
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
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">خلاقیت و ریسک (Weirdness)</span>
                        <span className="font-mono text-cyan-300 tabular-nums">
                          {weirdness}%
                        </span>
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

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">وفاداری ملودی</span>
                          <span className="font-mono text-amber-300 tabular-nums">
                            {audioInfluence}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={90}
                          value={audioInfluence}
                          onChange={(e) =>
                            setAudioInfluence(Number(e.target.value))
                          }
                          className="w-full accent-amber-400"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-300">تمپو (BPM)</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {bpm}
                          </span>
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
                  </div>
                </>
              )}

              {/* Best Prompt Match Summary Card */}
              {engineering?.bestPrompt && (
                <div className="portal-subsurface rounded-xl p-3.5 space-y-2 border border-emerald-400/25">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-300">
                      بهترین پرامپت انتخابی جمینای
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      تطابق {engineering.bestPrompt.score}%
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">
                    {engineering.bestPrompt.titleFa}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {engineering.bestPrompt.reasonFa}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void copySunoReadyPackage()}
                  className="flex-1 h-9 px-3 rounded-lg border border-white/15 bg-white/[0.04] text-xs font-semibold text-white hover:bg-white/[0.1] transition-colors flex items-center justify-center gap-1.5"
                >
                  <ClipboardCopy className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{copySuccess || "کپی بسته آماده Suno"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleGenerateLyriaPreview(false)}
                  disabled={isGeneratingLyria}
                  className="h-9 px-3.5 rounded-lg border border-cyan-400/35 bg-cyan-500/12 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isGeneratingLyria ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>پیش‌شنید Lyria</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: 3 STRUCTURES + LYRICS DIFF GUARDRAIL + 5-BOX ENGINEERING */}
      {subTab === "structures" && (
        <div className="space-y-5">
          {!engineering ? (
            <section className="portal-card rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-bold text-white">
                هنوز تحلیل مهندسی جمینای روی این ترانه اجرا نشده است
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                با زدن دکمه مهندسی سبک جمینای، ۳ چیدمان حرفه‌ای (Verse / Pre-Chorus / Chorus / Bridge / Outro)، جدول ۵-خانه‌ای و پیشنهادهای جداگانه تلفظ و قافیه بدون دستکاری متن اصلی ساخته می‌شود.
              </p>
              <button
                type="button"
                onClick={() => void handleRunGeminiEngineering()}
                disabled={isEngineering}
                className="h-10 px-5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors"
              >
                {isEngineering ? "در حال تحلیل..." : "شروع تحلیل و ساختاردهی جمینای"}
              </button>
            </section>
          ) : (
            <>
              {/* 3 Ranked Structures tagged "پیشنهاد جمینای" */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-white">
                  ۳ ساختار برتر مهندسی‌شده (پیشنهاد جمینای)
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {engineering.structures.map((st, idx) => {
                    const selected = selectedStructureTitle === st.titleFa;
                    return (
                      <article
                        key={st.id || idx}
                        className={`rounded-2xl p-4 space-y-3 flex flex-col justify-between ${
                          selected ? "portal-card-accent" : "portal-card"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-emerald-300">
                              {st.tag || "پیشنهاد جمینای"}
                            </span>
                            <span className="font-mono text-slate-400">
                              گزینه {idx + 1}
                            </span>
                          </div>
                          <h3 className="text-sm font-extrabold text-white">
                            {st.titleFa}
                          </h3>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {st.reasonFa}
                          </p>
                          <div className="text-[11px] font-mono text-cyan-300 leading-relaxed" dir="ltr">
                            {st.sections.join(" → ")}
                          </div>
                          <pre className="p-2.5 rounded-xl bg-[#050A12] border border-white/10 text-[11px] text-slate-200 whitespace-pre-wrap max-h-40 overflow-y-auto font-sans leading-relaxed">
                            {st.structuredLyrics}
                          </pre>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setWorkingLyrics(st.structuredLyrics);
                            setSelectedStructureTitle(st.titleFa);
                            setSubTab("create");
                            setNoticeMsg(`ساختار «${st.titleFa}» در باکس شعر قرار گرفت.`);
                          }}
                          className={`w-full h-9 rounded-xl text-xs font-bold transition-colors ${
                            selected
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-white/[0.06] text-white hover:bg-emerald-500/20"
                          }`}
                        >
                          {selected
                            ? "انتخاب‌شده در پنل ساخت"
                            : "انتخاب و ارسال به باکس Suno"}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* 5-Box Contract + Optional Lyric Diff Guardrail */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="portal-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-white">
                    قرارداد ۵-خانه‌ای مهندسی سبک (قاعده آ۱۱۵)
                  </h2>
                  <div className="space-y-2 text-xs">
                    {[
                      { k: "سبک", v: engineering.fiveBoxes.styleFa },
                      { k: "حس و فضا", v: engineering.fiveBoxes.moodFa },
                      { k: "سازبندی دقیق", v: engineering.fiveBoxes.instrumentsFa },
                      { k: "ریتم و متر", v: engineering.fiveBoxes.rhythmFa },
                      { k: "حرکت و اوج", v: engineering.fiveBoxes.movementFa },
                    ].map((row) => (
                      <div
                        key={row.k}
                        className="p-2.5 rounded-xl bg-[#050A12] border border-white/10 flex gap-3"
                      >
                        <span className="font-bold text-amber-300 w-24 shrink-0">
                          {row.k}
                        </span>
                        <span className="text-slate-200">{row.v}</span>
                      </div>
                    ))}
                  </div>

                  {engineering.pronunciationChecklistFa?.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <div className="text-xs font-bold text-cyan-300">
                        چک‌لیست تلفظ و خوانش فارسی (پیش از تولید):
                      </div>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {engineering.pronunciationChecklistFa.map((item, i) => (
                          <li key={i}>· {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                {/* Separate Optional Lyric Fixes (Original preserved) */}
                <section className="portal-card rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-white">
                    پیشنهادهای اختیاری اصلاح وزن، قافیه و ابهام (متن اصلی محفوظ است)
                  </h2>
                  {lyricFixes.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      شعر شما از نظر وزن، قافیه و وضوح خوانش تمیز است و نیازی به اصلاح ندارد.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {lyricFixes.map((fix) => (
                        <div
                          key={fix.id}
                          className="p-3 rounded-xl bg-[#050A12] border border-white/10 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-amber-300 font-semibold">
                              {fix.category === "ambiguity"
                                ? "ابهام تلفظ (گُل/گِل)"
                                : fix.category === "breath"
                                ? "محل نفس"
                                : fix.category === "rhyme"
                                ? "قافیه"
                                : "وزن و هجا"}
                            </span>
                            <button
                              type="button"
                              disabled={fix.applied}
                              onClick={() => applySingleFix(fix.id)}
                              className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${
                                fix.applied
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                              }`}
                            >
                              {fix.applied ? "اعمال شد" : "تأیید و اعمال"}
                            </button>
                          </div>
                          <div className="text-slate-400 line-through">
                            {fix.lineOriginal}
                          </div>
                          <div className="text-emerald-300 font-semibold">
                            {fix.lineSuggested}
                          </div>
                          <div className="text-slate-300">{fix.reasonFa}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Top Alternatives from Gallery */}
                  {engineering.alternatives?.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <div className="text-xs font-bold text-slate-200">
                        گزینه‌های جایگزین پیشنهادی از گالری پرامپت:
                      </div>
                      {engineering.alternatives.map((alt) => (
                        <div
                          key={alt.promptId}
                          className="p-2.5 rounded-xl bg-[#060D17] border border-white/10 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {alt.titleFa} · {alt.score}%
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {alt.reasonFa}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setStylePrompt(alt.stylePromptEn);
                              setExcludeStyles(alt.excludeStylesEn);
                              setSelectedPromptName(alt.titleFa);
                              setSubTab("create");
                            }}
                            className="h-8 px-3 rounded-lg border border-cyan-400/30 bg-cyan-500/10 text-cyan-200 font-semibold shrink-0"
                          >
                            جایگزین کن
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: PROMPT GALLERY + DASTGAH + INSTRUMENTS + 130 RULES */}
      {subTab === "gallery" && (
        <div className="space-y-4">
          <div className="portal-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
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
                    className="portal-card rounded-2xl p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="text-amber-300 font-semibold">
                          {item.categoryFa}
                        </span>
                        <span className="font-mono">
                          {item.bpm} BPM · {item.meter}
                        </span>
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
                      اعمال در پنل ساخت Suno
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}

          {knowledgeTab === "dastgah" && (
            <div className="portal-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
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
            <div className="portal-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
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
            <div className="portal-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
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

      {/* TAB 4: GEMINI 4 WORD-BY-WORD AUDIO QA & USESUNO DOWNLOADER */}
      {subTab === "qa" && (
        <div className="space-y-5">
          {/* Import Suno Audio Result or Generate Lyria Preview */}
          <section className="portal-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-white">
                ارزیابی شنیداری کلمه‌به‌کلمه جمینای ۴ و آرشیو خروجی‌های آهنگ
              </h2>
              <p className="text-xs text-slate-400">
                فایل خروجی Suno (MP3 یا WAV) را آپلود کنید تا جمینای کلمه‌به‌کلمه گوش دهد و امتیاز ۱۰۰گانه بدهد، یا مستقیم به مسترینگ و ساخت کاور و ویدئو بروید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={audioUploadRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleImportReturnedAudio(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => audioUploadRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>بارگذاری خروجی Suno</span>
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateLyriaPreview(false)}
                disabled={isGeneratingLyria}
                className="h-10 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/12 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 transition-colors flex items-center gap-1.5"
              >
                {isGeneratingLyria ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>ساخت پیش‌شنید Lyria</span>
              </button>
            </div>
          </section>

          {versions.length === 0 ? (
            <div className="portal-card rounded-2xl p-10 text-center text-xs text-slate-400">
              هنوز نسخه‌ای در این پروژه ثبت نشده است. از تب ساخت آهنگ بسته آماده را تأیید کنید یا خروجی صوتی Suno را بارگذاری کنید.
            </div>
          ) : (
            <div className="space-y-4">
              {versions.map((ver) => (
                <article
                  key={ver.id}
                  className="portal-card rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-bold text-white">{ver.title}</span>
                        <span>·</span>
                        <span className="font-mono text-amber-300">
                          نسخه {ver.versionNumber} (Suno {ver.modelVersion})
                        </span>
                        <span>·</span>
                        <span>
                          {ver.sourceEngine === "suno_mcp"
                            ? "Suno MCP"
                            : ver.sourceEngine === "lyria_preview"
                            ? "پیش‌شنید جمینای Lyria"
                            : ver.sourceEngine === "imported_audio"
                            ? "فایل واردشده Suno"
                            : "بسته آماده Suno"}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 truncate max-w-2xl" dir="ltr">
                        {ver.stylePrompt}
                      </p>
                    </div>

                    {/* UseSuno-style Action & Download Strip */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {ver.audioBase64 && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRunGeminiQa(ver)}
                            disabled={isAnalyzingQa && qaVersionId === ver.id}
                            className="h-9 px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {isAnalyzingQa && qaVersionId === ver.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>شنیدن دقیق جمینای ۴</span>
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
                            className="h-9 px-3 rounded-lg border border-cyan-400/35 bg-cyan-500/12 text-cyan-200 text-xs font-bold hover:bg-cyan-500/20 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Wind className="w-3.5 h-3.5" />
                            <span>مسترینگ نهایی</span>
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
                            className="h-9 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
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
                            className="h-9 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] flex items-center gap-1 whitespace-nowrap"
                          >
                            <FileAudio className="w-3.5 h-3.5" />
                            <span>WAV</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `TITLE: ${ver.title}\nMODEL: Suno ${ver.modelVersion}\n\nSTYLE:\n${ver.stylePrompt}\n\nEXCLUDE:\n${ver.excludeStyles}\n\nLYRICS:\n${ver.lyrics}`,
                            `${ver.title}-suno-v${ver.versionNumber}.txt`
                          )
                        }
                        className="h-9 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-slate-200 hover:bg-white/[0.1] whitespace-nowrap"
                      >
                        متن + پرامپت
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void persistProject({ versions }).then((p) =>
                            onOpenMediaStudio(p.id)
                          );
                        }}
                        className="h-9 px-3 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-xs font-bold hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <Film className="w-3.5 h-3.5" />
                        <span>کاور و ویدئو</span>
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

                  {/* Gemini 4 Word-by-Word QA Rubric Report */}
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
                          { label: "تلفظ فارسی", val: ver.qaReport.persianDictionScore, max: 30 },
                          { label: "ملودی و ساختار", val: ver.qaReport.melodyFidelityScore, max: 25 },
                          { label: "اصالت ساز", val: ver.qaReport.instrumentColorScore, max: 20 },
                          { label: "کیفیت وکال", val: ver.qaReport.vocalQualityScore, max: 15 },
                          { label: "میکس و وضوح", val: ver.qaReport.mixClarityScore, max: 10 },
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

                      {ver.qaReport.issues?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-rose-300">
                            نقاط دارای خطا برای ترمیم ۱۰ ثانیه‌ای (قاعده آ۱۸):
                          </div>
                          {ver.qaReport.issues.map((iss, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs flex flex-wrap gap-2"
                            >
                              <span className="font-mono text-amber-300 shrink-0">
                                [{iss.timestamp}]
                              </span>
                              <span className="font-bold text-white">
                                {iss.wordOrSection}
                              </span>
                              <span className="text-slate-300">— {iss.fixAdviceFa}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRE-BUILD CONFIRMATION MODAL (#5) */}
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
                <span className="font-bold text-white">{title}</span>
                <span className="mx-2 text-slate-600">·</span>
                <span className="text-amber-300 font-mono">
                  Suno {sunoVersion} · Style {styleWeight}% · Weirdness {weirdness}% · Audio {audioInfluence}%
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
                onClick={() => void handleGenerateLyriaPreview(false)}
                disabled={isGeneratingLyria || isDispatchingSuno}
                className="h-10 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 flex items-center gap-1.5"
              >
                {isGeneratingLyria ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>پیش‌شنید جمینای Lyria</span>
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
