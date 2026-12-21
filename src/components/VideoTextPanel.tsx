import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  ClipboardCopy,
  Download,
  FileText,
  Film,
  Loader2,
  Mic,
  Plus,
  Save,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import type {
  StudioProject,
  TranscriptSegment,
  VideoScriptResult,
} from "../types/project.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";
import { base64ToBlob, blobToBase64 } from "../utils/audio.ts";
import {
  buildSrtFromSegments,
  downloadBlobFile,
  downloadTextFile,
  parseSrtToSegments,
  renderVideoWithSubtitlesAndAudio,
} from "../utils/audioExport.ts";

interface VideoTextPanelProps {
  activeProject: StudioProject | null;
  clips?: GeneratedAudioClip[];
  onSaveProject: (project: StudioProject) => Promise<void>;
  onSendNarrationToStudio: (scriptText: string) => void;
}

export function VideoTextPanel({
  activeProject,
  clips = [],
  onSaveProject,
  onSendNarrationToStudio,
}: VideoTextPanelProps) {
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const srtImportRef = useRef<HTMLInputElement | null>(null);
  const customAudioInputRef = useRef<HTMLInputElement | null>(null);

  const [projectTitle, setProjectTitle] = useState(
    activeProject?.category === "video_text"
      ? activeProject.title
      : "پروژه متن و زیرنویس ویدئو"
  );
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);

  const [segments, setSegments] = useState<TranscriptSegment[]>(
    activeProject?.transcriptSegments || []
  );
  const [isTranscribing, setIsTranscribing] = useState(false);

  // Script Generator State
  const [topicOrSample, setTopicOrSample] = useState("");
  const [durationSec, setDurationSec] = useState(60);
  const [tone, setTone] = useState("صمیمی، حرفه‌ای و جذاب برای مخاطب ایرانی");
  const [scriptResult, setScriptResult] = useState<VideoScriptResult | null>(
    activeProject?.videoScript || null
  );
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);

  // Hardsub Video Burn + Audio Timeline Sync State
  const [selectedClipId, setSelectedClipId] = useState<string>("");
  const [customAudioFile, setCustomAudioFile] = useState<File | null>(null);
  const [audioOffsetSec, setAudioOffsetSec] = useState<number>(0);
  const [subtitleOffsetSec, setSubtitleOffsetSec] = useState<number>(0);
  const [subtitlePlacement, setSubtitlePlacement] = useState<"bottom" | "center">(
    "bottom"
  );
  const [isBurningHardsub, setIsBurningHardsub] = useState(false);
  const [burnProgress, setBurnProgress] = useState(0);
  const [burnStageFa, setBurnStageFa] = useState("");
  const [burnedVideoBlob, setBurnedVideoBlob] = useState<Blob | null>(null);
  const [burnedVideoUrl, setBurnedVideoUrl] = useState<string | null>(null);

  const [copiedSrt, setCopiedSrt] = useState(false);
  const [savedProjectBadge, setSavedProjectBadge] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
      if (burnedVideoUrl) URL.revokeObjectURL(burnedVideoUrl);
    };
  }, [mediaPreviewUrl, burnedVideoUrl]);

  const srtPreview = useMemo(() => buildSrtFromSegments(segments), [segments]);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (file.size > 40 * 1024 * 1024) {
      setErrorMsg(
        "حجم فایل نباید بیشتر از ۴۰ مگابایت باشد."
      );
      return;
    }
    if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
  };

  const handleImportSrtFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = parseSrtToSegments(txt);
      if (parsed.length === 0) {
        setErrorMsg("فایل SRT معتبر نبود یا هیچ سطر زمان‌بندی در آن پیدا نشد.");
        return;
      }
      setSegments(parsed);
      setErrorMsg(null);
    } catch {
      setErrorMsg("خطا در خواندن فایل زیرنویس SRT.");
    }
  };

  // Button 1: «رونویسی»
  const handleTranscribe = async () => {
    if (!mediaFile) {
      setErrorMsg("ابتدا یک فایل ویدئو یا صوتی را آپلود کنید.");
      return;
    }
    if (mediaFile.size > 16 * 1024 * 1024) {
      setErrorMsg("برای رونویسی خودکار جمینای حجم فایل باید کمتر از ۱۶ مگابایت باشد.");
      return;
    }
    setIsTranscribing(true);
    setErrorMsg(null);
    try {
      const mediaBase64 = await blobToBase64(mediaFile);
      const res = await fetch("/api/video/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaBase64,
          mimeType: mediaFile.type || "video/mp4",
        }),
      });
      const data = (await res.json()) as {
        segments?: TranscriptSegment[];
        error?: string;
      };
      if (!res.ok || !data.segments) {
        throw new Error(data.error || "خطا در پیاده‌سازی گفتار ویدئو.");
      }
      setSegments(data.segments);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در رونویسی فایل.");
    } finally {
      setIsTranscribing(false);
    }
  };

  // Button 2: «ساخت متن»
  const handleGenerateScript = async () => {
    if (!topicOrSample.trim()) {
      setErrorMsg("لطفاً موضوع یا نمونه ایده ویدئو را بنویسید.");
      return;
    }
    setIsGeneratingScript(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/video/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicOrSample,
          durationSec,
          tone,
        }),
      });
      const data = (await res.json()) as VideoScriptResult & { error?: string };
      if (!res.ok || !data.hookFa) {
        throw new Error(data.error || "خطا در ساخت متن و هوک ویدئو.");
      }
      setScriptResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید متن ویدئو.");
    } finally {
      setIsGeneratingScript(false);
    }
  };

  // Button 3: «خروجی زیرنویس SRT»
  const handleDownloadSrt = () => {
    if (segments.length === 0) {
      setErrorMsg("ابتدا رونویسی ویدئو را انجام دهید یا یک سطر زیرنویس اضافه کنید.");
      return;
    }
    downloadTextFile(
      srtPreview,
      `${projectTitle.replace(/\s+/g, "-") || "subtitles"}.srt`,
      "application/x-subrip;charset=utf-8"
    );
  };

  // Burn Hardsub + Synced Cloned Voice into downloadable MP4/WebM
  const handleBurnHardsubVideo = async () => {
    if (!mediaFile || !mediaFile.type.startsWith("video/")) {
      setErrorMsg("برای چاپ زیرنویس روی ویدئو، لطفاً یک فایل ویدئو (MP4/WebM) آپلود کنید.");
      return;
    }
    if (segments.length === 0) {
      setErrorMsg("ابتدا زیرنویس را رونویسی یا وارد کنید تا روی ویدئو چاپ شود.");
      return;
    }

    setIsBurningHardsub(true);
    setBurnProgress(4);
    setBurnStageFa("آماده‌سازی فریم‌ها و لایه زیرنویس فارسی...");
    setErrorMsg(null);

    try {
      let audioBlob: Blob | null = customAudioFile;
      if (!audioBlob && selectedClipId) {
        const picked = clips.find((c) => c.id === selectedClipId);
        if (picked) {
          audioBlob = base64ToBlob(picked.audioBase64, picked.mimeType || "audio/wav");
        }
      }

      const blob = await renderVideoWithSubtitlesAndAudio({
        videoFile: mediaFile,
        audioBlob,
        audioOffsetSec,
        segments,
        subtitleOffsetSec,
        subtitlePlacement,
        onProgress: (pct, stage) => {
          setBurnProgress(pct);
          setBurnStageFa(stage);
        },
      });

      if (burnedVideoUrl) URL.revokeObjectURL(burnedVideoUrl);
      setBurnedVideoBlob(blob);
      setBurnedVideoUrl(URL.createObjectURL(blob));
      setBurnProgress(100);
      setBurnStageFa("ویدئو با زیرنویس فارسی چسبیده (Hardsub) آماده دانلود است!");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در رندر ویدئو با زیرنویس فارسی."
      );
    } finally {
      setIsBurningHardsub(false);
    }
  };

  const handleSaveToLibrary = async () => {
    const now = Date.now();
    const project: StudioProject = {
      id:
        activeProject?.category === "video_text"
          ? activeProject.id
          : `vtxt_${now}`,
      title: projectTitle.trim() || "پروژه متن و زیرنویس ویدئو",
      category: "video_text",
      status: segments.length > 0 && scriptResult ? "completed" : "in_progress",
      progressPercent: segments.length > 0 || scriptResult ? 85 : 30,
      createdAt:
        activeProject?.category === "video_text" ? activeProject.createdAt : now,
      updatedAt: now,
      lyricsOriginal: scriptResult
        ? scriptResult.narrationLines.map((l) => l.text).join("\n")
        : "",
      lyricsApproved: scriptResult
        ? scriptResult.narrationLines.map((l) => l.text).join("\n")
        : "",
      preventFinalChorusRepeat: true,
      sunoVersion: "v6",
      isInstrumental: false,
      stylePrompt: "",
      excludeStyles: "",
      styleWeight: 65,
      weirdness: 50,
      audioInfluence: 60,
      bpm: 80,
      versions: [],
      linkedClipIds: [],
      transcriptSegments: segments,
      srtText: srtPreview,
      videoScript: scriptResult || undefined,
    };
    await onSaveProject(project);
    setSavedProjectBadge(true);
    setTimeout(() => setSavedProjectBadge(false), 2200);
  };

  return (
    <div className="space-y-5">
      {/* Header & Core Action Buttons */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
            <Subtitles className="w-4 h-4" />
            <span>رونویسی با تفکیک گوینده + زیرنویس Hardsub روی ویدئو + سناریونویس</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-white">
            پیاده‌سازی گفتار و زیرنویس SRT · چاپ زیرنویس و صدای همگام روی ویدئو
          </h1>
          <p className="text-xs text-slate-300">
            ویدئو یا فایل SRT بدهید، صدای دکلمه/کلون‌شده را با دقت ۵۰ میلی‌ثانیه روی تایم‌لاین هماهنگ کنید و خروجی ویدئوی زیرنویس‌دار بگیرید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTranscribe}
            disabled={isTranscribing || !mediaFile}
            className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
          >
            {isTranscribing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>رونویسی</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateScript}
            disabled={isGeneratingScript || !topicOrSample.trim()}
            className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
          >
            {isGeneratingScript ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>ساخت متن</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSrt}
            disabled={segments.length === 0}
            className="h-10 px-4 rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>خروجی زیرنویس SRT</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToLibrary}
            className="h-10 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-slate-100 text-xs font-semibold hover:bg-white/[0.08] flex items-center gap-1.5 whitespace-nowrap"
          >
            {savedProjectBadge ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Save className="w-4 h-4 text-amber-300" />
            )}
            <span>{savedProjectBadge ? "ذخیره شد" : "ذخیره در کتابخانه"}</span>
          </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right (6 cols): Video/Audio Upload + Speaker-Diarized Segments + Hardsub Burner */}
        <section className="lg:col-span-6 space-y-5">
          <div className="portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-bold text-white">
                  تبدیل ویدئو و صوت به متن و زیرنویس SRT
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  ref={srtImportRef}
                  type="file"
                  accept=".srt,text/plain"
                  className="hidden"
                  onChange={(e) => void handleImportSrtFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => srtImportRef.current?.click()}
                  className="h-9 px-3 rounded-xl border border-amber-400/30 bg-amber-400/10 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
                >
                  بارگذاری SRT
                </button>

                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="video/*,audio/*"
                  className="hidden"
                  onChange={(e) => handleFilePick(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-white hover:bg-white/[0.1] flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>آپلود ویدئو/صدا</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="نام پروژه ویدئویی..."
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
            />

            {mediaPreviewUrl && (
              <div className="portal-subsurface rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="truncate font-semibold">{mediaFile?.name}</span>
                  <button
                    type="button"
                    onClick={handleTranscribe}
                    disabled={isTranscribing}
                    className="text-emerald-300 hover:text-emerald-200 font-bold"
                  >
                    {isTranscribing ? "در حال پیاده‌سازی..." : "شروع رونویسی الان"}
                  </button>
                </div>
                {mediaFile?.type.startsWith("video/") ? (
                  <video
                    src={mediaPreviewUrl}
                    controls
                    className="w-full max-h-56 rounded-lg bg-black"
                  />
                ) : (
                  <audio src={mediaPreviewUrl} controls className="w-full" />
                )}
              </div>
            )}

            {/* Segments Editor */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">
                  بخش‌های زمان‌بندی و تشخیص گوینده ({segments.length.toLocaleString("fa-IR")})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSegments((prev) => [
                        ...prev,
                        {
                          id: `seg_${Date.now()}`,
                          speaker: "گوینده ۱",
                          startSec: prev.length > 0 ? prev[prev.length - 1].endSec : 0,
                          endSec:
                            prev.length > 0 ? prev[prev.length - 1].endSec + 3 : 3,
                          text: "",
                        },
                      ])
                    }
                    className="text-[11px] text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>افزودن خط</span>
                  </button>
                  {segments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(srtPreview);
                        setCopiedSrt(true);
                        setTimeout(() => setCopiedSrt(false), 1800);
                      }}
                      className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
                    >
                      {copiedSrt ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <ClipboardCopy className="w-3 h-3" />
                      )}
                      <span>{copiedSrt ? "کپی شد" : "کپی SRT"}</span>
                    </button>
                  )}
                </div>
              </div>

              {segments.length === 0 ? (
                <div className="portal-subsurface rounded-xl p-6 text-center text-xs text-slate-400">
                  پس از آپلود ویدئو و زدن دکمه «رونویسی» یا «بارگذاری SRT»، سطرهای زیرنویس اینجا آماده ویرایش و چاپ روی ویدئو می‌شوند.
                </div>
              ) : (
                <div className="space-y-2 max-h-[320px] overflow-y-auto pl-1">
                  {segments.map((seg, idx) => (
                    <div
                      key={seg.id}
                      className="portal-subsurface rounded-xl p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={seg.speaker}
                          onChange={(e) =>
                            setSegments((prev) =>
                              prev.map((s) =>
                                s.id === seg.id ? { ...s, speaker: e.target.value } : s
                              )
                            )
                          }
                          className="w-28 h-7 px-2 rounded-lg bg-[#040911] border border-white/10 text-[11px] font-bold text-amber-300"
                        />
                        <div className="flex items-center gap-1 text-[11px] font-mono" dir="ltr">
                          <input
                            type="number"
                            step="0.2"
                            value={seg.startSec}
                            onChange={(e) =>
                              setSegments((prev) =>
                                prev.map((s) =>
                                  s.id === seg.id
                                    ? { ...s, startSec: Number(e.target.value) }
                                    : s
                                )
                              )
                            }
                            className="w-16 h-7 px-2 rounded-lg bg-[#040911] border border-white/10 text-emerald-300 tabular-nums"
                          />
                          <span className="text-slate-500">→</span>
                          <input
                            type="number"
                            step="0.2"
                            value={seg.endSec}
                            onChange={(e) =>
                              setSegments((prev) =>
                                prev.map((s) =>
                                  s.id === seg.id
                                    ? { ...s, endSec: Number(e.target.value) }
                                    : s
                                )
                              )
                            }
                            className="w-16 h-7 px-2 rounded-lg bg-[#040911] border border-white/10 text-cyan-300 tabular-nums"
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 mr-auto">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSegments((prev) => prev.filter((s) => s.id !== seg.id))
                          }
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={seg.text}
                        onChange={(e) =>
                          setSegments((prev) =>
                            prev.map((s) =>
                              s.id === seg.id ? { ...s, text: e.target.value } : s
                            )
                          )
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-[#040911] border border-white/10 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Hardsub Video Burn + Cloned Voice Timeline Sync */}
          <div className="portal-card-gold rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-amber-400" />
                <h2 className="text-base font-bold text-white">
                  چاپ زیرنویس فارسی (Hardsub) و سینک صدای گالری روی ویدئو
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-300">
                  صدای جایگزین یا نریشن روی ویدئو (اختیاری)
                </span>
                <select
                  value={selectedClipId}
                  onChange={(e) => {
                    setSelectedClipId(e.target.value);
                    setCustomAudioFile(null);
                  }}
                  className="w-full h-9 px-2.5 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                >
                  <option value="">حفظ صدای اصلی ویدئو</option>
                  {clips.slice(0, 15).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.profileName}: {c.text.slice(0, 30)}...
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <input
                  ref={customAudioInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setCustomAudioFile(f);
                      setSelectedClipId("");
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => customAudioInputRef.current?.click()}
                  className="w-full h-9 px-3 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-slate-200 hover:bg-white/[0.1] truncate"
                >
                  {customAudioFile
                    ? `فایل صدا: ${customAudioFile.name}`
                    : "یا آپلود فایل صدا (MP3 / WAV)"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">تاخیر/تقدم صدا</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {audioOffsetSec > 0 ? `+${audioOffsetSec.toFixed(2)}` : audioOffsetSec.toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={audioOffsetSec}
                  onChange={(e) => setAudioOffsetSec(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">تاخیر/تقدم زیرنویس</span>
                  <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                    {subtitleOffsetSec > 0
                      ? `+${subtitleOffsetSec.toFixed(2)}`
                      : subtitleOffsetSec.toFixed(2)}
                    s
                  </span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={subtitleOffsetSec}
                  onChange={(e) => setSubtitleOffsetSec(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] text-slate-300">محل زیرنویس</span>
                <select
                  value={subtitlePlacement}
                  onChange={(e) =>
                    setSubtitlePlacement(e.target.value as "bottom" | "center")
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#060D17] border border-white/15 text-xs text-white"
                >
                  <option value="bottom">پایین تصویر (استاندارد)</option>
                  <option value="center">وسط تصویر (ریلز/شورت)</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleBurnHardsubVideo()}
              disabled={isBurningHardsub || !mediaFile || segments.length === 0}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isBurningHardsub ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال چاپ زیرنویس ({burnProgress}%)...</span>
                </>
              ) : (
                <>
                  <Subtitles className="w-4 h-4" />
                  <span>رندر ویدئو با زیرنویس فارسی چسبیده (Hardsub MP4/WebM)</span>
                </>
              )}
            </button>

            {isBurningHardsub && (
              <div className="portal-subsurface rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-amber-300">{burnStageFa}</span>
                  <span className="font-mono text-white">{burnProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${burnProgress}%` }}
                    className="h-full bg-gradient-to-l from-amber-400 to-emerald-400"
                  />
                </div>
              </div>
            )}

            {burnedVideoUrl && burnedVideoBlob && (
              <div className="portal-subsurface rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">
                    خروجی ویدئوی زیرنویس‌دار آماده شد!
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const ext = burnedVideoBlob.type.includes("mp4") ? "mp4" : "webm";
                      downloadBlobFile(
                        burnedVideoBlob,
                        `${projectTitle.replace(/\s+/g, "-") || "hardsub"}.${ext}`
                      );
                    }}
                    className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      دانلود {burnedVideoBlob.type.includes("mp4") ? "MP4" : "WebM"}
                    </span>
                  </button>
                </div>
                <video
                  src={burnedVideoUrl}
                  controls
                  className="w-full max-h-60 rounded-lg bg-black"
                />
              </div>
            )}
          </div>
        </section>

        {/* Left (6 cols): Video Script Builder (Hook + Timed Narration + Caption + Outro) */}
        <section className="lg:col-span-6 portal-3d-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <FileText className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              ساخت متن ویدئو (هوک شروع، نریشن زمان‌بندی‌شده، کپشن و پایان‌بندی)
            </h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                موضوع ویدئو یا نمونه ایده / رفرنس
              </label>
              <textarea
                rows={3}
                value={topicOrSample}
                onChange={(e) => setTopicOrSample(e.target.value)}
                placeholder="مثلاً: معرفی پشت‌صحنه ساخت آهنگ «مرا نترسانید» و چطور با هوش مصنوعی بدون از دست‌دادن لحن ایرانی موزیک بسازیم..."
                className="w-full p-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white leading-6 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  مدت زمان هدف ویدئو (ثانیه)
                </label>
                <input
                  type="number"
                  min={15}
                  max={600}
                  step={5}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs font-mono text-white tabular-nums"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  لحن بیان نریشن
                </label>
                <input
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateScript}
              disabled={isGeneratingScript || !topicOrSample.trim()}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isGeneratingScript ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال نگارش هوک، نریشن و کپشن...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>ساخت متن کامل ویدئو</span>
                </>
              )}
            </button>
          </div>

          {scriptResult && (
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="portal-subsurface rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-amber-300">
                  هوک شروع (۳ ثانیه طلایی جذب مخاطب):
                </span>
                <p className="text-xs font-bold text-white leading-6">
                  {scriptResult.hookFa}
                </p>
              </div>

              <div className="portal-subsurface rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-300">
                    متن نریشن زمان‌بندی‌شده:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const fullNarration = [
                        scriptResult.hookFa,
                        ...scriptResult.narrationLines.map((l) => l.text),
                        scriptResult.outroFa,
                      ].join("\n");
                      onSendNarrationToStudio(fullNarration);
                    }}
                    className="h-7 px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold hover:bg-emerald-500/30 flex items-center gap-1"
                  >
                    <AudioLines className="w-3 h-3" />
                    <span>ارسال مستقیم به استودیو گفتار</span>
                  </button>
                </div>

                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {scriptResult.narrationLines.map((line, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2.5 text-xs bg-[#040911] p-2 rounded-lg"
                    >
                      <span
                        className="font-mono text-[10px] text-cyan-300 shrink-0 mt-0.5 tabular-nums"
                        dir="ltr"
                      >
                        {line.timeRange}
                      </span>
                      <span className="text-slate-200 leading-relaxed">{line.text}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="portal-subsurface rounded-xl p-3.5 space-y-1.5">
                <span className="text-[11px] font-bold text-cyan-300">کپشن و هشتگ‌ها:</span>
                <p className="text-xs text-slate-200 leading-6 whitespace-pre-line">
                  {scriptResult.captionFa}
                </p>
                <div className="text-[11px] text-emerald-300/90">
                  {scriptResult.hashtags.join(" ")}
                </div>
              </div>

              <div className="portal-subsurface rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-amber-300">
                  پایان‌بندی و دعوت به اقدام:
                </span>
                <p className="text-xs text-slate-100 leading-6">{scriptResult.outroFa}</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
