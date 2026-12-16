import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sliders,
  Upload,
  Volume2,
  Wind,
} from "lucide-react";
import type { StudioProject } from "../types/project.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";
import { base64ToBlob, blobToBase64, formatDuration } from "../utils/audio.ts";
import { renderEditedAudioTimeline } from "../utils/audioExport.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface AudioEditorPanelProps {
  clips: GeneratedAudioClip[];
  projects: StudioProject[];
  onClipGenerated: (clip: GeneratedAudioClip) => Promise<void>;
  onSendToMastering: (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => void;
}

export function AudioEditorPanel({
  clips,
  projects,
  onClipGenerated,
  onSendToMastering,
}: AudioEditorPanelProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const syncAudioRef = useRef<HTMLAudioElement | null>(null);

  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [sourceMime, setSourceMime] = useState("audio/wav");
  const [sourceName, setSourceName] = useState("نریشن استودیویی");
  const [audioDuration, setAudioDuration] = useState(12);

  // Timeline DSP Params
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(12);
  const [offsetDelaySec, setOffsetDelaySec] = useState(0);
  const [fadeInSec, setFadeInSec] = useState(0.2);
  const [fadeOutSec, setFadeOutSec] = useState(0.35);
  const [enablePauseSplit, setEnablePauseSplit] = useState(false);
  const [insertPauseAtSec, setInsertPauseAtSec] = useState(3);
  const [pauseDurationSec, setPauseDurationSec] = useState(0.8);
  const [gainDb, setGainDb] = useState(0);

  // Video Sync Overlay Preview
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("");
  const [isSyncPlaying, setIsSyncPlaying] = useState(false);

  // Render Output
  const [isRendering, setIsRendering] = useState(false);
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [renderedBase64, setRenderedBase64] = useState<string | null>(null);
  const [renderedDuration, setRenderedDuration] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Build quick picker options from Archive clips + Suno project versions
  const sourceChoices = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      audioBase64: string;
      mimeType: string;
    }> = [];
    projects.forEach((p) => {
      p.versions.forEach((v) => {
        if (v.audioBase64) {
          items.push({
            id: `proj_${v.id}`,
            label: `موزیک: ${p.title} (نسخه ${v.versionNumber})`,
            audioBase64: v.audioBase64,
            mimeType: v.mimeType || "audio/wav",
          });
        }
      });
    });
    clips.slice(0, 12).forEach((c) => {
      items.push({
        id: `clip_${c.id}`,
        label: `گفتار: ${c.text.slice(0, 36)}...`,
        audioBase64: c.audioBase64,
        mimeType: c.mimeType || "audio/wav",
      });
    });
    return items;
  }, [clips, projects]);

  useEffect(() => {
    if (!sourceBlob && sourceChoices.length > 0) {
      const first = sourceChoices[0];
      loadBlobIntoEditor(
        base64ToBlob(first.audioBase64, first.mimeType),
        first.mimeType,
        first.label
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceChoices.length]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const loadBlobIntoEditor = (blob: Blob, mimeType: string, name: string) => {
    setSourceBlob(blob);
    setSourceMime(mimeType);
    setSourceName(name);
    setRenderedBlob(null);
    setRenderedBase64(null);
    setSavedNotice(false);
    setErrorMsg(null);

    const probeUrl = URL.createObjectURL(blob);
    const audio = new Audio(probeUrl);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.max(1, audio.duration) : 10;
      setAudioDuration(dur);
      setTrimStartSec(0);
      setTrimEndSec(Number(dur.toFixed(1)));
      setInsertPauseAtSec(Number((dur / 2).toFixed(1)));
      URL.revokeObjectURL(probeUrl);
    };
    audio.onerror = () => URL.revokeObjectURL(probeUrl);
  };

  const handleRenderTimeline = async () => {
    if (!sourceBlob) {
      setErrorMsg("ابتدا یک فایل صوتی یا دکلمه را انتخاب یا آپلود کنید.");
      return;
    }
    setIsRendering(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const { blob, durationSec } = await renderEditedAudioTimeline(sourceBlob, {
        trimStartSec,
        trimEndSec,
        offsetDelaySec,
        fadeInSec,
        fadeOutSec,
        insertPauseAtSec: enablePauseSplit ? insertPauseAtSec : null,
        pauseDurationSec,
        gainDb,
      });
      const b64 = await blobToBase64(blob);
      setRenderedBlob(blob);
      setRenderedBase64(b64);
      setRenderedDuration(durationSec);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در رندر تایم‌لاین صوتی.");
    } finally {
      setIsRendering(false);
    }
  };

  const handleSaveToGallery = async () => {
    if (!renderedBase64) return;
    await onClipGenerated({
      id: `edit_${Date.now()}`,
      createdAt: Date.now(),
      text: `دوبله و تدوین تایم‌لاین · ${sourceName}`,
      profileId: "timeline_editor",
      profileName: "تدوین و دوبله میلاد",
      baseVoice: "Charon",
      emotion: "natural",
      pace: "moderate",
      pitchShift: 0,
      speakingRate: 1.0,
      modelMode: "design",
      audioBase64: renderedBase64,
      mimeType: "audio/wav",
      durationSec: renderedDuration,
    });
    setSavedNotice(true);
  };

  // Live Synchronized Video + Audio Preview
  const activeAudioUrl = useMemo(() => {
    const target = renderedBlob || sourceBlob;
    return target ? URL.createObjectURL(target) : null;
  }, [renderedBlob, sourceBlob]);

  useEffect(() => {
    return () => {
      if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
    };
  }, [activeAudioUrl]);

  const toggleSyncPreview = async () => {
    const vid = videoElRef.current;
    const aud = syncAudioRef.current;
    if (!aud) return;

    if (isSyncPlaying) {
      vid?.pause();
      aud.pause();
      setIsSyncPlaying(false);
      return;
    }

    if (vid) vid.currentTime = 0;
    aud.currentTime = Math.min(audioDuration, trimStartSec);
    setIsSyncPlaying(true);

    if (vid) {
      await vid.play().catch(() => {});
    }
    const delayMs = renderedBlob ? 0 : Math.max(0, offsetDelaySec * 1000);
    window.setTimeout(() => {
      void aud.play().catch(() => {});
    }, delayMs);
  };

  return (
    <div className="space-y-5">
      {/* Header & Track Selector */}
      <section className="portal-card-accent rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Scissors className="w-4 h-4" />
              <span>دوبله، ویرایش موج صوتی و هماهنگ‌سازی دقیق نریشن با ویدئو</span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              برش ابتدا و انتها، فید نرم، افزودن مکث، جابه‌جایی زمانی و میکس دوبله روی ویدئو
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadBlobIntoEditor(f, f.type || "audio/mp3", f.name);
              }}
            />
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              className="h-10 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-white hover:bg-white/[0.1] flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4 text-cyan-400" />
              <span>آپلود صدا</span>
            </button>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  if (videoUrl) URL.revokeObjectURL(videoUrl);
                  setVideoUrl(URL.createObjectURL(f));
                  setVideoName(f.name);
                }
              }}
            />
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="h-10 px-3.5 rounded-xl border border-amber-400/35 bg-amber-500/12 text-amber-200 text-xs font-bold hover:bg-amber-500/20 flex items-center gap-1.5"
            >
              <Film className="w-4 h-4" />
              <span>آپلود ویدئو برای هماهنگ‌سازی دوبله</span>
            </button>
          </div>
        </div>

        {sourceChoices.length > 0 && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-300 shrink-0">
              یا انتخاب سریع از آرشیو صداها و موزیک‌ها:
            </span>
            <select
              onChange={(e) => {
                const item = sourceChoices.find((s) => s.id === e.target.value);
                if (item) {
                  loadBlobIntoEditor(
                    base64ToBlob(item.audioBase64, item.mimeType),
                    item.mimeType,
                    item.label
                  );
                }
              }}
              className="flex-1 min-w-[220px] max-w-md h-9 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
            >
              {sourceChoices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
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
        {/* Right (7 cols): Waveform Timeline + Video Dubbing Preview */}
        <section className="lg:col-span-7 portal-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white truncate">
              خط زمانی صدا · {sourceName}
            </h2>
            <span className="text-xs font-mono text-emerald-300 tabular-nums" dir="ltr">
              {formatDuration(audioDuration)}
            </span>
          </div>

          {sourceBlob ? (
            <WaveformPlayer
              audioSource={renderedBlob || sourceBlob}
              mimeType={renderedBlob ? "audio/wav" : sourceMime}
              title={renderedBlob ? "پیش‌نمایش تدوین‌شده نهایی" : "فایل اصلی ورودی"}
              subtitle={
                renderedBlob
                  ? `برش از ${trimStartSec}s تا ${trimEndSec}s · تاخیر ${offsetDelaySec}s`
                  : "برای اعمال برش و فید دکمه رندر خروجی را بزنید"
              }
            />
          ) : (
            <div className="portal-subsurface rounded-xl p-10 text-center text-xs text-slate-400">
              یک فایل صوتی یا دکلمه انتخاب یا آپلود کنید تا موج صوتی روی تایم‌لاین باز شود.
            </div>
          )}

          {/* Synchronized Dubbing Video Window */}
          {videoUrl && (
            <div className="portal-subsurface rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-amber-300 truncate">
                  پخش هم‌زمان ویدئو و نریشن ({videoName})
                </div>
                <button
                  type="button"
                  onClick={toggleSyncPreview}
                  className="h-8 px-3 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold hover:bg-amber-300 flex items-center gap-1.5"
                >
                  {isSyncPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>توقف هم‌زمان</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>پخش تست سینک ویدئو و دوبله</span>
                    </>
                  )}
                </button>
              </div>
              <video
                ref={videoElRef}
                src={videoUrl}
                muted
                controls
                onEnded={() => setIsSyncPlaying(false)}
                className="w-full max-h-60 rounded-lg bg-black"
              />
              {activeAudioUrl && (
                <audio
                  ref={syncAudioRef}
                  src={activeAudioUrl}
                  onEnded={() => setIsSyncPlaying(false)}
                  className="hidden"
                />
              )}
            </div>
          )}

          {renderedBlob && renderedBase64 && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveToGallery}
                className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
              >
                {savedNotice ? <Check className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{savedNotice ? "در گالری ذخیره شد" : "ذخیره نسخه تدوین‌شده در گالری"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSendToMastering(
                    renderedBlob,
                    "audio/wav",
                    `${sourceName.slice(0, 24)}-edited.wav`,
                    "ویرایشگر تایم‌لاین"
                  )
                }
                className="h-10 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 flex items-center gap-1.5"
              >
                <Wind className="w-4 h-4" />
                <span>ارسال به مسترینگ تصفیه صدا</span>
              </button>

              <a
                href={URL.createObjectURL(renderedBlob)}
                download={`${sourceName.replace(/\s+/g, "-")}-edited.wav`}
                className="h-10 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 text-xs font-semibold hover:bg-white/[0.08] flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-amber-300" />
                <span>دانلود WAV</span>
              </a>
            </div>
          )}
        </section>

        {/* Left (5 cols): Precision Cut, Offset Delay, Fade In/Out, Pause Insertion & Gain */}
        <aside className="lg:col-span-5 portal-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">ابزارهای دقیق تایم‌لاین</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setTrimStartSec(0);
                setTrimEndSec(Number(audioDuration.toFixed(1)));
                setOffsetDelaySec(0);
                setFadeInSec(0.2);
                setFadeOutSec(0.35);
                setEnablePauseSplit(false);
                setGainDb(0);
              }}
              className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>بازنشانی</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">برش ابتدا (Start)</span>
                <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                  {trimStartSec.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, trimEndSec - 0.5)}
                step={0.1}
                value={trimStartSec}
                onChange={(e) => setTrimStartSec(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">برش انتها (End)</span>
                <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                  {trimEndSec.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={Math.min(audioDuration, trimStartSec + 0.5)}
                max={audioDuration}
                step={0.1}
                value={trimEndSec}
                onChange={(e) => setTrimEndSec(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-200 font-semibold">
                جابه‌جایی ورود نریشن روی ویدئو (Offset Delay)
              </span>
              <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                +{offsetDelaySec.toFixed(1)}s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={15}
              step={0.2}
              value={offsetDelaySec}
              onChange={(e) => setOffsetDelaySec(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">فید ورود (Fade In)</span>
                <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                  {fadeInSec.toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.05}
                value={fadeInSec}
                onChange={(e) => setFadeInSec(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">فید خروج (Fade Out)</span>
                <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                  {fadeOutSec.toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.05}
                value={fadeOutSec}
                onChange={(e) => setFadeOutSec(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Insert Silence / Pause Mid-Clip */}
          <div className="portal-subsurface rounded-xl p-3 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={enablePauseSplit}
                onChange={(e) => setEnablePauseSplit(e.target.checked)}
                className="accent-emerald-400 w-4 h-4"
              />
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>افزودن مکث سکوت در میانه گفتار</span>
            </label>
            {enablePauseSplit && (
              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <span className="text-slate-400 block mb-1">زمان درج مکث (ثانیه)</span>
                  <input
                    type="number"
                    step={0.2}
                    min={0.2}
                    max={audioDuration}
                    value={insertPauseAtSec}
                    onChange={(e) => setInsertPauseAtSec(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 font-mono text-white"
                    dir="ltr"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">مدت سکوت (ثانیه)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    max={5}
                    value={pauseDurationSec}
                    onChange={(e) => setPauseDurationSec(Number(e.target.value))}
                    className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 font-mono text-white"
                    dir="ltr"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-200 font-semibold">تنظیم بلندی صدا (Gain)</span>
              <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                {gainDb > 0 ? `+${gainDb}` : gainDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={gainDb}
              onChange={(e) => setGainDb(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={handleRenderTimeline}
            disabled={isRendering || !sourceBlob}
            className="w-full h-11 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isRendering ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال پردازش و رندر تایم‌لاین...</span>
              </>
            ) : (
              <>
                <Scissors className="w-4 h-4" />
                <span>اعمال ویرایش و ساخت خروجی WAV تمیز</span>
              </>
            )}
          </button>
        </aside>
      </div>
    </div>
  );
}
