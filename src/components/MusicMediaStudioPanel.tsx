import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clapperboard,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music2,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wand2,
} from "lucide-react";
import { CONTACT_SHEET_REFERENCE_URL } from "../data/sunoKnowledge.ts";
import type { StoryboardFrame, StudioProject } from "../types/project.ts";
import { base64ToBlob } from "../utils/audio.ts";
import {
  composeCoverWithCredits,
  createProceduralCoverArt,
  downloadDataUrl,
  renderCleanMontageVideo,
} from "../utils/audioExport.ts";

interface MusicMediaStudioPanelProps {
  projects: StudioProject[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: StudioProject) => Promise<void>;
}

type MediaSubTab = "cover" | "storyboard" | "montage";

export function MusicMediaStudioPanel({
  projects,
  activeProjectId,
  onSelectProject,
  onSaveProject,
}: MusicMediaStudioPanelProps) {
  const customCoverUploadRef = useRef<HTMLInputElement | null>(null);
  const montageVideosInputRef = useRef<HTMLInputElement | null>(null);
  const montageAudioInputRef = useRef<HTMLInputElement | null>(null);

  const selectedProject = useMemo(
    () =>
      projects.find((p) => p.id === activeProjectId) ||
      projects.find((p) => p.category === "suno_music") ||
      projects[0] ||
      null,
    [projects, activeProjectId]
  );

  const [subTab, setSubTab] = useState<MediaSubTab>("cover");
  const [songTitle, setSongTitle] = useState(selectedProject?.title || "مرا نترسانید");
  const [lyricsHint, setLyricsHint] = useState(
    selectedProject?.lyricsApproved || selectedProject?.lyricsOriginal || ""
  );
  const [styleHint, setStyleHint] = useState(
    selectedProject?.stylePrompt || "Persian acoustic orchestral ballad"
  );
  const [bpmHint, setBpmHint] = useState(selectedProject?.bpm || 80);

  // Cover Art & Persian Credits Overlay
  const [visualMood, setVisualMood] = useState(
    "بارانی، نورپردازی سینمایی گرم طلایی و زمردی در شب، عمق میدان بالا، حال و هوای شاعرانه"
  );
  const [artistCredit, setArtistCredit] = useState("ترانه، ملودی و اجرا: میلاد سعادت");
  const [masterCredit, setMasterCredit] = useState(
    "مستر و تنظیم: بردیا کیارس · استودیو هفت"
  );
  const [coverTheme, setCoverTheme] = useState<
    "gold_cinema" | "emerald_portal" | "minimal_dark"
  >("gold_cinema");
  const [titleScale, setTitleScale] = useState(1.0);
  const [rawCoverUrl, setRawCoverUrl] = useState<string>("");
  const [finalCoverUrl, setFinalCoverUrl] = useState<string>(
    selectedProject?.coverImageDataUrl || ""
  );
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [coverSavedToast, setCoverSavedToast] = useState(false);

  // Storyboard 8 Frames (4 x 15s)
  const [scenarioFa, setScenarioFa] = useState(
    selectedProject?.storyboardScenarioFa || ""
  );
  const [frames, setFrames] = useState<StoryboardFrame[]>(
    selectedProject?.storyboardFrames || []
  );
  const [showRefSheet, setShowRefSheet] = useState(false);
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [generatingFrameIdx, setGeneratingFrameIdx] = useState<number | null>(null);
  const [isGeneratingAllFrames, setIsGeneratingAllFrames] = useState(false);

  // 4-Video Clean Montage Mixer
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [selectedAudioVersionId, setSelectedAudioVersionId] = useState<string>("");
  const [customAudioFile, setCustomAudioFile] = useState<File | null>(null);
  const [closingQuote, setClosingQuote] = useState(
    selectedProject?.closingVideoQuote || "تا نفس هست، چراغ این خانه روشن است"
  );
  const [quotePlacement, setQuotePlacement] = useState<"center" | "bottom">("center");
  const [isRenderingMontage, setIsRenderingMontage] = useState(false);
  const [montageProgress, setMontageProgress] = useState(0);
  const [montageStageFa, setMontageStageFa] = useState("");
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProject) return;
    setSongTitle(selectedProject.title);
    setLyricsHint(selectedProject.lyricsApproved || selectedProject.lyricsOriginal || "");
    setStyleHint(selectedProject.stylePrompt || "");
    setBpmHint(selectedProject.bpm || 80);
    setFinalCoverUrl(selectedProject.coverImageDataUrl || "");
    setScenarioFa(selectedProject.storyboardScenarioFa || "");
    setFrames(selectedProject.storyboardFrames || []);
    if (selectedProject.closingVideoQuote) {
      setClosingQuote(selectedProject.closingVideoQuote);
    }
    const playableVersion = selectedProject.versions.find((v) => v.audioBase64);
    if (playableVersion) {
      setSelectedAudioVersionId(playableVersion.id);
    }
  }, [selectedProject?.id]);

  useEffect(() => {
    return () => {
      if (renderedVideoUrl) {
        URL.revokeObjectURL(renderedVideoUrl);
      }
    };
  }, [renderedVideoUrl]);

  const playableVersions = useMemo(
    () => (selectedProject?.versions || []).filter((v) => Boolean(v.audioBase64)),
    [selectedProject]
  );

  const persistMediaToProject = async (patch: Partial<StudioProject>) => {
    const now = Date.now();
    const base: StudioProject = selectedProject
      ? { ...selectedProject, ...patch, updatedAt: now }
      : {
          id: `proj_${now}`,
          title: songTitle || "موزیک جدید میلاد",
          category: "cover_video",
          status: "in_progress",
          progressPercent: 75,
          createdAt: now,
          updatedAt: now,
          lyricsOriginal: lyricsHint,
          lyricsApproved: lyricsHint,
          preventFinalChorusRepeat: true,
          sunoVersion: "v6",
          isInstrumental: false,
          stylePrompt: styleHint,
          excludeStyles: "",
          styleWeight: 65,
          weirdness: 50,
          audioInfluence: 60,
          bpm: bpmHint,
          versions: [],
          linkedClipIds: [],
          ...patch,
        };
    await onSaveProject(base);
  };

  const applyCoverComposition = async (baseImage: string) => {
    const composed = await composeCoverWithCredits({
      baseImageUrl: baseImage,
      songTitle: songTitle.trim() || "ترانه جدید",
      artistCredit: artistCredit.trim(),
      masterCredit: masterCredit.trim(),
      themeStyle: coverTheme,
      titleScale,
    });
    setFinalCoverUrl(composed);
    return composed;
  };

  const handleGenerateCover = async () => {
    setIsGeneratingCover(true);
    setErrorMsg(null);
    setCoverSavedToast(false);
    try {
      const res = await fetch("/api/media/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songTitle,
          lyrics: lyricsHint,
          stylePrompt: styleHint,
          visualMood,
        }),
      });
      const data = (await res.json()) as { imageDataUrl?: string; error?: string };
      const baseImg =
        res.ok && data.imageDataUrl
          ? data.imageDataUrl
          : createProceduralCoverArt(coverTheme);
      setRawCoverUrl(baseImg);
      const composed = await applyCoverComposition(baseImg);
      await persistMediaToProject({
        coverImageDataUrl: composed,
        progressPercent: Math.max(selectedProject?.progressPercent || 60, 88),
      });
      setCoverSavedToast(true);
      if (!res.ok) {
        setErrorMsg(
          "تصویر با موتور گرافیکی استودیو ساخته شد؛ برای نقاشی تصویری جمینای می‌توانید عکس دلخواه آپلود کنید یا کلید API پولی پروژه را فعال نمایید."
        );
      }
    } catch {
      const fallbackImg = createProceduralCoverArt(coverTheme);
      setRawCoverUrl(fallbackImg);
      const composed = await applyCoverComposition(fallbackImg);
      await persistMediaToProject({
        coverImageDataUrl: composed,
        progressPercent: Math.max(selectedProject?.progressPercent || 60, 88),
      });
      setCoverSavedToast(true);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const handleRefreshOverlayOnly = async () => {
    const base = rawCoverUrl || finalCoverUrl;
    if (!base) return;
    setErrorMsg(null);
    try {
      const composed = await applyCoverComposition(base);
      await persistMediaToProject({ coverImageDataUrl: composed });
      setCoverSavedToast(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در بازچینی متن کاور.");
    }
  };

  const handleCustomBaseCoverUpload = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        setRawCoverUrl(reader.result);
        const composed = await applyCoverComposition(reader.result);
        await persistMediaToProject({ coverImageDataUrl: composed });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateStoryboard = async () => {
    setIsGeneratingStoryboard(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/media/storyboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songTitle,
          lyrics: lyricsHint || songTitle,
          stylePrompt: styleHint,
          bpm: bpmHint,
        }),
      });
      const data = (await res.json()) as {
        scenarioFa?: string;
        frames?: StoryboardFrame[];
        error?: string;
      };
      if (!res.ok || !data.frames) {
        throw new Error(data.error || "خطا در طراحی سناریو و استوری‌بورد ۸ فریمی.");
      }
      setScenarioFa(data.scenarioFa || "");
      setFrames(data.frames);
      await persistMediaToProject({
        storyboardScenarioFa: data.scenarioFa || "",
        storyboardFrames: data.frames,
        progressPercent: Math.max(selectedProject?.progressPercent || 70, 92),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید استوری‌بورد.");
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const generateSingleFrameImage = async (frameIndex: number) => {
    const target = frames.find((f) => f.index === frameIndex);
    if (!target) return;
    setGeneratingFrameIdx(frameIndex);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/media/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptEn: target.promptEn }),
      });
      const data = (await res.json()) as { imageDataUrl?: string; error?: string };
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || `خطا در تولید تصویر فریم ${frameIndex}`);
      }
      const nextFrames = frames.map((f) =>
        f.index === frameIndex ? { ...f, imageDataUrl: data.imageDataUrl } : f
      );
      setFrames(nextFrames);
      await persistMediaToProject({ storyboardFrames: nextFrames });
      return nextFrames;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `خطا در تولید فریم ${frameIndex}`
      );
      return null;
    } finally {
      setGeneratingFrameIdx(null);
    }
  };

  const handleGenerateAllEightFrames = async () => {
    if (frames.length === 0) return;
    setIsGeneratingAllFrames(true);
    setErrorMsg(null);
    let working = [...frames];
    try {
      for (const frame of frames) {
        if (frame.imageDataUrl) continue;
        setGeneratingFrameIdx(frame.index);
        const res = await fetch("/api/media/frame", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promptEn: frame.promptEn }),
        });
        const data = (await res.json()) as { imageDataUrl?: string; error?: string };
        if (res.ok && data.imageDataUrl) {
          working = working.map((f) =>
            f.index === frame.index ? { ...f, imageDataUrl: data.imageDataUrl } : f
          );
          setFrames(working);
        }
      }
      await persistMediaToProject({
        storyboardFrames: working,
        progressPercent: 96,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید دسته‌ای فریم‌ها.");
    } finally {
      setGeneratingFrameIdx(null);
      setIsGeneratingAllFrames(false);
    }
  };

  const handleMontageVideosSelect = (fileList: FileList | null) => {
    if (!fileList) return;
    const picked = Array.from(fileList)
      .filter((f) => f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name))
      .slice(0, 4);
    if (picked.length === 0) {
      setErrorMsg("لطفاً ۱ تا ۴ فایل ویدئویی معتبر (MP4 / WebM / MOV) انتخاب کنید.");
      return;
    }
    setErrorMsg(null);
    setVideoFiles((prev) => [...prev, ...picked].slice(0, 4));
  };

  const handleRenderMontage = async () => {
    if (videoFiles.length === 0) {
      setErrorMsg("ابتدا بین ۱ تا ۴ فایل ویدئو برای میکس آپلود کنید.");
      return;
    }
    setIsRenderingMontage(true);
    setMontageProgress(5);
    setMontageStageFa("آماده‌سازی تیتراژ و جریان ویدئوها...");
    setErrorMsg(null);

    try {
      let audioInput: Blob | null = customAudioFile;
      if (!audioInput && selectedAudioVersionId) {
        const ver = playableVersions.find((v) => v.id === selectedAudioVersionId);
        if (ver?.audioBase64) {
          audioInput = base64ToBlob(ver.audioBase64, ver.mimeType || "audio/wav");
        }
      }

      const blob = await renderCleanMontageVideo({
        videoFiles,
        audioFileOrUrl: audioInput,
        songTitle,
        artistCredit,
        masterCredit,
        closingQuote,
        quotePlacement,
        onProgress: (pct, stage) => {
          setMontageProgress(pct);
          setMontageStageFa(stage);
        },
      });

      if (renderedVideoUrl) URL.revokeObjectURL(renderedVideoUrl);
      const url = URL.createObjectURL(blob);
      setRenderedVideoUrl(url);
      setMontageProgress(100);
      setMontageStageFa("موزیک‌ویدئوی نهایی با تیتراژ و فید تمیز آماده دانلود است!");

      await persistMediaToProject({
        closingVideoQuote: closingQuote,
        status: "completed",
        progressPercent: 100,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در رندر موزیک‌ویدئوی ۴ تایی."
      );
    } finally {
      setIsRenderingMontage(false);
    }
  };

  const framePairs = useMemo(() => {
    const pairs: Array<{ clipIndex: number; start?: StoryboardFrame; end?: StoryboardFrame }> = [];
    for (let c = 1; c <= 4; c++) {
      pairs.push({
        clipIndex: c,
        start: frames.find((f) => f.clipIndex === c && f.role === "start"),
        end: frames.find((f) => f.clipIndex === c && f.role === "end"),
      });
    }
    return pairs;
  }, [frames]);

  return (
    <div className="space-y-5">
      {/* Top Hero & Song Selector */}
      <section className="portal-card-gold rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Clapperboard className="w-4 h-4" />
              <span>استودیو کاور موزیک، استوری‌بورد ۸ فریمی و تدوین موزیک‌ویدئو</span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              از ترانه و قطعه تاییدشده تا کاور با تیتراژ فارسی و ویدئوی ۴ تایی پیوسته
            </h1>
            <p className="text-xs text-slate-300">
              طبق قاعده <span className="font-mono text-amber-300">آ۸۹</span> و <span className="font-mono text-emerald-300">آ۱۱۹</span>: اول قطعه را انتخاب کنید، کاور را با تایپوگرافی دقیق فارسی بسازید، ۸ تصویر شروع/پایان ۴ کلیپ ۱۵ ثانیه‌ای را طراحی کنید و ۴ ویدئو را با جمله پایانی دلخواهتان تمیز میکس کنید.
            </p>
          </div>

          {/* Sub-navigation */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10 shrink-0">
            {[
              { id: "cover", label: "۱. کاور و تیتراژ", icon: ImageIcon },
              { id: "storyboard", label: "۲. استوری‌بورد ۸ فریم", icon: Layers },
              { id: "montage", label: "۳. میکس ۴ ویدئو", icon: Film },
            ].map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id as MediaSubTab)}
                  className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-amber-400 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Project / Song Picker Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-white/10">
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              انتخاب قطعه از پروژه‌ها و گالری Suno
            </label>
            <select
              value={selectedProject?.id || ""}
              onChange={(e) => onSelectProject(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              {projects.length === 0 && <option value="">پروژه جدید (ورود دستی)</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.versions.length} نسخه · {p.progressPercent}%)
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              نام ترانه روی کاور و تیتراژ
            </label>
            <input
              type="text"
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              سرعت (BPM)
            </label>
            <input
              type="number"
              min={50}
              max={180}
              value={bpmHint}
              onChange={(e) => setBpmHint(Number(e.target.value) || 80)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs font-mono text-white tabular-nums"
              dir="ltr"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <div className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/10 flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span>۵ میزان (۱۵ث):</span>
              <span className="font-mono text-emerald-300 font-bold" dir="ltr">
                {((240 / Math.max(40, bpmHint)) * 5).toFixed(1)}s
              </span>
            </div>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {/* TAB 1: COVER ART + PERSIAN TYPOGRAPHY CREDITS */}
      {subTab === "cover" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 portal-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                تولید کاور هنری توسط جمینای + تیتراژ دقیق فارسی
              </h2>
              {coverSavedToast && (
                <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>در پروژه ذخیره شد</span>
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                فضای بصری و حال‌وهوای تصویر کاور
              </label>
              <textarea
                rows={2}
                value={visualMood}
                onChange={(e) => setVisualMood(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white leading-6 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  خط بالای کاور (نام ترانه‌سرا / خواننده)
                </label>
                <input
                  type="text"
                  value={artistCredit}
                  onChange={(e) => setArtistCredit(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  خط پایین کاور (مستر و استودیو)
                </label>
                <input
                  type="text"
                  value={masterCredit}
                  onChange={(e) => setMasterCredit(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-300">
                  تم رنگی تایپوگرافی روی کاور
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
                  {[
                    { id: "gold_cinema", label: "طلایی سینمایی" },
                    { id: "emerald_portal", label: "زمرد پورتال" },
                    { id: "minimal_dark", label: "سفید مینیمال" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setCoverTheme(
                          t.id as "gold_cinema" | "emerald_portal" | "minimal_dark"
                        )
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                        coverTheme === t.id
                          ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                          : "text-slate-400 hover:text-white border border-transparent"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">اندازه قلم عنوان</span>
                  <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                    {Math.round(titleScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  value={titleScale}
                  onChange={(e) => setTitleScale(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleGenerateCover}
                disabled={isGeneratingCover}
                className="h-11 px-5 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
              >
                {isGeneratingCover ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال نقاشی کاور با جمینای...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>ساخت کاور حرفه‌ای جمینای + تیتراژ</span>
                  </>
                )}
              </button>

              {(rawCoverUrl || finalCoverUrl) && (
                <button
                  type="button"
                  onClick={handleRefreshOverlayOnly}
                  className="h-11 px-4 rounded-xl border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-xs font-bold hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>اعمال دوباره متن روی همین تصویر</span>
                </button>
              )}

              <input
                ref={customCoverUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleCustomBaseCoverUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => customCoverUploadRef.current?.click()}
                className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 text-xs font-semibold hover:bg-white/[0.09] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-cyan-400" />
                <span>آپلود عکس دلخواه</span>
              </button>
            </div>
          </section>

          {/* Right Cover Preview */}
          <aside className="lg:col-span-5 portal-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">پیش‌نمایش کاور ۱۲۰۰×۱۲۰۰</span>
              {finalCoverUrl && (
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(finalCoverUrl, `${songTitle || "cover"}-milad.png`)
                  }
                  className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود PNG</span>
                </button>
              )}
            </div>

            {finalCoverUrl ? (
              <img
                src={finalCoverUrl}
                alt={`کاور ${songTitle}`}
                className="w-full aspect-square rounded-2xl object-cover border border-white/10 shadow-2xl"
              />
            ) : (
              <div className="w-full aspect-square rounded-2xl portal-subsurface flex flex-col items-center justify-center text-center p-6 space-y-2">
                <ImageIcon className="w-10 h-10 text-amber-400/70" />
                <p className="text-xs text-slate-300 font-semibold">
                  هنوز کاوری ساخته نشده است
                </p>
                <p className="text-[11px] text-slate-400">
                  جمینای تصویر هنری بدون غلط نوشتاری می‌سازد و تیتراژ استاندارد میلاد سعادت با قلم نستعلیق/وزیرمتن رویش می‌نشیند.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: 60s STORYBOARD & 8 CONTINUOUS FRAMES */}
      {subTab === "storyboard" && (
        <div className="space-y-5">
          <section className="portal-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  سناریوی ۶۰ ثانیه‌ای موزیک‌ویدئو و ۸ فریم پیوسته (۴ کلیپ ۱۵ ثانیه‌ای)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  برای هر کلیپ ۱۵ ثانیه‌ای، یک تصویر «فریم آغاز» و یک تصویر «فریم پایان» ساخته می‌شود تا پیوستگی نور، باران، لباس و حرکت دوربین کاملاً حفظ شود.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRefSheet((s) => !s)}
                  className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.04] text-xs text-slate-200 hover:text-white"
                >
                  {showRefSheet ? "بستن الگوی رفرنس ۸ فریم" : "مشاهده الگوی مرجع ۸ فریمی"}
                </button>

                <button
                  type="button"
                  onClick={handleGenerateStoryboard}
                  disabled={isGeneratingStoryboard}
                  className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                >
                  {isGeneratingStoryboard ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال طراحی سناریو...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>طراحی سناریو و ۸ پرامپت فریم با جمینای</span>
                    </>
                  )}
                </button>

                {frames.length > 0 && (
                  <button
                    type="button"
                    onClick={handleGenerateAllEightFrames}
                    disabled={isGeneratingAllFrames}
                    className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                  >
                    {isGeneratingAllFrames ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال تولید فریم {generatingFrameIdx || ""}...</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" />
                        <span>تولید همه ۸ تصویر ۱۶:۹</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {showRefSheet && (
              <div className="portal-subsurface rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold text-amber-300">
                  الگوی پیوستگی بصری (فریم‌های ۱ تا ۸ بدون کات‌های ناهماهنگ)
                </div>
                <img
                  src={CONTACT_SHEET_REFERENCE_URL}
                  alt="الگوی مرجع استوری‌بورد ۸ فریمی"
                  className="w-full max-h-[420px] object-contain rounded-xl bg-[#040810]"
                />
              </div>
            )}

            {scenarioFa && (
              <div className="portal-subsurface rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-bold text-emerald-300">سناریوی ۶۰ ثانیه‌ای پیشنهادی:</div>
                <p className="text-xs text-slate-200 leading-7 whitespace-pre-line">
                  {scenarioFa}
                </p>
              </div>
            )}
          </section>

          {frames.length > 0 && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {framePairs.map((pair) => (
                <section
                  key={pair.clipIndex}
                  className="portal-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="text-sm font-bold text-white">
                      کلیپ {pair.clipIndex.toLocaleString("fa-IR")} (۱۵ ثانیه)
                    </div>
                    <span className="text-xs font-mono text-cyan-300 tabular-nums" dir="ltr">
                      {pair.start?.timeRange || `Clip ${pair.clipIndex}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[pair.start, pair.end].map(
                      (frame) =>
                        frame && (
                          <div
                            key={frame.index}
                            className="portal-subsurface rounded-xl p-3 space-y-2.5 flex flex-col justify-between"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-amber-300">
                                  فریم {frame.index.toLocaleString("fa-IR")} ·{" "}
                                  {frame.role === "start" ? "شروع کلیپ" : "پایان کلیپ"}
                                </span>
                                {frame.imageDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadDataUrl(
                                        frame.imageDataUrl!,
                                        `frame-${frame.index}-${frame.role}.png`
                                      )
                                    }
                                    className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>دانلود</span>
                                  </button>
                                )}
                              </div>

                              <div className="text-xs font-bold text-white">
                                {frame.sceneTitleFa}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                {frame.cameraNoteFa}
                              </p>

                              {frame.imageDataUrl ? (
                                <img
                                  src={frame.imageDataUrl}
                                  alt={frame.sceneTitleFa}
                                  className="w-full aspect-video object-cover rounded-lg border border-white/10"
                                />
                              ) : (
                                <div className="w-full aspect-video rounded-lg bg-[#040911] border border-dashed border-white/10 flex items-center justify-center text-[11px] text-slate-500">
                                  تصویر ۱۶:۹ آماده تولید
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void generateSingleFrameImage(frame.index)}
                              disabled={generatingFrameIdx === frame.index}
                              className="w-full h-8 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-[11px] font-bold hover:bg-emerald-500/22 disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                              {generatingFrameIdx === frame.index ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>در حال ساخت...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>
                                    {frame.imageDataUrl ? "بازتولید تصویر" : "ساخت تصویر فریم"}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        )
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 4-VIDEO CLEAN MONTAGE MIXER */}
      {subTab === "montage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 portal-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div>
                <h2 className="text-base font-bold text-white">
                  میکسر تمیز ۴ ویدئوی کلیپ + موسیقی و جمله ماندگار پایانی
                </h2>
                <p className="text-xs text-slate-400">
                  هر ۴ کلیپ با فید نرم به هم وصل می‌شوند، روی کلیپ اول نام ترانه و «میلاد سعادت» می‌آید و روی کلیپ آخر جمله دلخواه شما نقش می‌بندد.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={montageVideosInputRef}
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                onChange={(e) => handleMontageVideosSelect(e.target.files)}
              />
              <button
                type="button"
                onClick={() => montageVideosInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>انتخاب ۱ تا ۴ ویدئو (۰ تا ۶۰ ثانیه)</span>
              </button>

              {videoFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setVideoFiles([])}
                  className="h-10 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 text-xs font-semibold hover:bg-rose-500/20"
                >
                  پاک‌کردن لیست ویدئوها
                </button>
              )}
            </div>

            {videoFiles.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {videoFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="portal-subsurface rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {file.name}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {(file.size / (1024 * 1024)).toFixed(1)} MB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setVideoFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Background Music Audio Selection */}
            <div className="portal-subsurface rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <Music2 className="w-4 h-4" />
                  <span>موسیقی متن موزیک‌ویدئو</span>
                </div>
                <input
                  ref={montageAudioInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setCustomAudioFile(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => montageAudioInputRef.current?.click()}
                  className="h-8 px-3 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] text-slate-200 hover:text-white"
                >
                  {customAudioFile
                    ? `آپلودشده: ${customAudioFile.name}`
                    : "آپلود فایل آهنگ (MP3 / WAV)"}
                </button>
              </div>

              {playableVersions.length > 0 && !customAudioFile && (
                <select
                  value={selectedAudioVersionId}
                  onChange={(e) => setSelectedAudioVersionId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#050A12] border border-white/10 text-xs text-white"
                >
                  {playableVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      نسخه {v.versionNumber} · {v.title} ({v.sourceEngine})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Closing Quote & Placement */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  جمله یا ۱ بیت شعر ماندگار در پایان ویدئو
                </label>
                <input
                  type="text"
                  value={closingQuote}
                  onChange={(e) => setClosingQuote(e.target.value)}
                  placeholder="مثلاً: مرا از حبس و از زندان نترسانید..."
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-300 font-semibold">محل قرارگیری جمله پایانی:</span>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
                    {[
                      { id: "center", label: "وسط تصویر (سینمایی)" },
                      { id: "bottom", label: "پایین تصویر (زیرنویس)" },
                    ].map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setQuotePlacement(pos.id as "center" | "bottom")}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                          quotePlacement === pos.id
                            ? "bg-amber-400/20 text-amber-300"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRenderMontage}
                  disabled={isRenderingMontage || videoFiles.length === 0}
                  className="h-11 px-5 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                >
                  {isRenderingMontage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال رندر ({montageProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />
                      <span>ساخت ویدئو کلیپ نهایی بدون برش زشت</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isRenderingMontage && (
              <div className="portal-subsurface rounded-xl p-3 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-emerald-300 font-semibold">{montageStageFa}</span>
                  <span className="font-mono text-white tabular-nums">{montageProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${montageProgress}%` }}
                    className="h-full bg-gradient-to-l from-emerald-400 to-amber-400 transition-all"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Montage Preview Result */}
          <aside className="lg:col-span-5 portal-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">پیش‌نمایش موزیک‌ویدئوی نهایی</span>
              {renderedVideoUrl && (
                <a
                  href={renderedVideoUrl}
                  download={`${songTitle || "music-video"}-milad.webm`}
                  className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود ویدئو</span>
                </a>
              )}
            </div>

            {renderedVideoUrl ? (
              <video
                src={renderedVideoUrl}
                controls
                className="w-full aspect-video rounded-xl bg-black border border-white/10"
              />
            ) : (
              <div className="w-full aspect-video rounded-xl portal-subsurface flex flex-col items-center justify-center text-center p-6 space-y-2">
                <Film className="w-9 h-9 text-cyan-400/70" />
                <p className="text-xs text-slate-300 font-semibold">
                  کلیپ‌های ۴ گانه را اضافه کرده و دکمه ساخت را بزنید
                </p>
                <p className="text-[11px] text-slate-400">
                  تیتراژ آغازین «{songTitle}»، «{artistCredit}» و جمله پایانی شما با فید مشکی سینمایی و بدون کات خشن روی خروجی رندر می‌شوند.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
