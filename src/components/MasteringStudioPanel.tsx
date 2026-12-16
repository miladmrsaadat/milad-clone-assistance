import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  CloudUpload,
  Loader2,
  Mic,
  Sliders,
  Sparkles,
  Upload,
  Waves,
  Wind,
} from "lucide-react";
import {
  MASTERING_PRESETS,
  masterVoiceAudio,
  type MasteringOptions,
  type MasteringResult,
} from "../utils/mastering.ts";
import { base64ToBlob, formatDuration } from "../utils/audio.ts";
import { uploadAudioToDrive } from "../utils/googleDrive.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";
import type { StudioProject } from "../types/project.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";

export interface MasteringInputAudio {
  id: string;
  blob: Blob;
  mimeType: string;
  filename: string;
  sourceLabel: string;
}

interface MasteringStudioPanelProps {
  incomingAudio: MasteringInputAudio | null;
  recentClips?: GeneratedAudioClip[];
  projects?: StudioProject[];
  onSaveToGallery: (clip: GeneratedAudioClip) => Promise<void>;
  onSendCleanToClone: (blob: Blob, mimeType: string, filename: string) => void;
  onGoToGallery: () => void;
  driveToken: string | null;
  onRequestDriveConnect: () => void;
}

export function MasteringStudioPanel({
  incomingAudio,
  recentClips = [],
  projects = [],
  onSaveToGallery,
  onSendCleanToClone,
  onGoToGallery,
  driveToken,
  onRequestDriveConnect,
}: MasteringStudioPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceAudio, setSourceAudio] = useState<MasteringInputAudio | null>(
    incomingAudio
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    MASTERING_PRESETS[0].id
  );
  const [options, setOptions] = useState<MasteringOptions>(
    MASTERING_PRESETS[0].options
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<MasteringResult | null>(null);
  const [abView, setAbView] = useState<"mastered" | "raw">("mastered");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToGallery, setSavedToGallery] = useState(false);
  const [isSavingGallery, setIsSavingGallery] = useState(false);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);
  const [driveUploadSuccess, setDriveUploadSuccess] = useState<string | null>(null);

  // Quick picker items from Suno music tracks and recent speech clips
  const recentMasterChoices = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      audioBase64: string;
      mimeType: string;
      isMusic: boolean;
    }> = [];
    projects.forEach((p) => {
      p.versions.forEach((v) => {
        if (v.audioBase64) {
          items.push({
            id: `suno_${v.id}`,
            label: `موزیک ${p.title} · نسخه ${v.versionNumber}`,
            audioBase64: v.audioBase64,
            mimeType: v.mimeType || "audio/wav",
            isMusic: true,
          });
        }
      });
    });
    recentClips.slice(0, 10).forEach((c) => {
      items.push({
        id: `clip_${c.id}`,
        label: `صدا: ${c.text.slice(0, 32)}...`,
        audioBase64: c.audioBase64,
        mimeType: c.mimeType || "audio/wav",
        isMusic: false,
      });
    });
    return items;
  }, [projects, recentClips]);

  // When a new recording/file is handed off from Recorder, Gallery, or Drive, auto-process it!
  useEffect(() => {
    if (!incomingAudio) return;
    setSourceAudio(incomingAudio);
    setResult(null);
    setSavedToGallery(false);
    setDriveUploadSuccess(null);
    void runMastering(incomingAudio.blob, options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingAudio?.id]);

  const runMastering = async (
    targetBlob: Blob,
    customOpts: MasteringOptions = options
  ) => {
    setIsProcessing(true);
    setErrorMsg(null);
    setSavedToGallery(false);
    setDriveUploadSuccess(null);
    try {
      const mastered = await masterVoiceAudio(targetBlob, customOpts);
      setResult(mastered);
      setAbView("mastered");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "پردازش مسترینگ روی این فایل صوتی با خطا مواجه شد."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (!file.type.startsWith("audio/") && !file.name.match(/\.(mp3|wav|webm|ogg|m4a)$/i)) {
      setErrorMsg("لطفاً یک فایل صوتی معتبر (WAV, MP3, M4A, WebM, OGG) انتخاب کنید.");
      return;
    }
    const input: MasteringInputAudio = {
      id: `upload_${Date.now()}`,
      blob: file,
      mimeType: file.type || "audio/mp3",
      filename: file.name,
      sourceLabel: "فایل آپلودشده",
    };
    setSourceAudio(input);
    void runMastering(file, options);
  };

  const handlePickRecentItem = (itemId: string) => {
    const picked = recentMasterChoices.find((x) => x.id === itemId);
    if (!picked) return;
    const blob = base64ToBlob(picked.audioBase64, picked.mimeType);
    const presetToUse = picked.isMusic
      ? MASTERING_PRESETS.find((p) => p.id === "music_vocal_master") || MASTERING_PRESETS[0]
      : MASTERING_PRESETS[0];
    setSelectedPresetId(presetToUse.id);
    setOptions({ ...presetToUse.options });
    setSourceAudio({
      id: picked.id,
      blob,
      mimeType: picked.mimeType,
      filename: `${picked.label}.wav`,
      sourceLabel: picked.isMusic ? "استودیو سونو" : "گالری استودیو",
    });
    void runMastering(blob, presetToUse.options);
  };

  const applyPreset = (presetId: string) => {
    const preset = MASTERING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setOptions({ ...preset.options });
    if (sourceAudio) {
      void runMastering(sourceAudio.blob, preset.options);
    }
  };

  const handleSaveMasteredToGallery = async () => {
    if (!result || !sourceAudio) return;
    setIsSavingGallery(true);
    setErrorMsg(null);
    try {
      const cleanClip: GeneratedAudioClip = {
        id: crypto.randomUUID ? crypto.randomUUID() : `master_${Date.now()}`,
        createdAt: Date.now(),
        text: `فایل مسترشده تمیز · ${sourceAudio.filename} (${sourceAudio.sourceLabel})`,
        profileId: "mastered_studio",
        profileName: "استودیو مسترینگ میلاد",
        baseVoice: "Charon",
        emotion: "natural",
        pace: "moderate",
        pitchShift: 0,
        speakingRate: 1.0,
        modelMode: "design",
        audioBase64: result.masteredBase64,
        mimeType: result.mimeType,
        durationSec: result.durationSec,
        isMastered: true,
        masteringSummary: `${result.summaryFa} · کاهش نویز ${result.noiseReductionDb}dB`,
      };
      await onSaveToGallery(cleanClip);
      setSavedToGallery(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ذخیره فایل در گالری."
      );
    } finally {
      setIsSavingGallery(false);
    }
  };

  const handleUploadMasteredToDrive = async () => {
    if (!result || !sourceAudio) return;
    if (!driveToken) {
      onRequestDriveConnect();
      return;
    }
    setIsUploadingDrive(true);
    setErrorMsg(null);
    setDriveUploadSuccess(null);
    try {
      const cleanName = sourceAudio.filename.replace(/\.[^.]+$/, "");
      const uploaded = await uploadAudioToDrive({
        token: driveToken,
        blob: result.masteredBlob,
        filename: `${cleanName}-mastered-clean.wav`,
      });
      setDriveUploadSuccess(`فایل «${uploaded.name}» با موفقیت در گوگل درایو ذخیره شد.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در آپلود فایل مسترشده به گوگل درایو."
      );
    } finally {
      setIsUploadingDrive(false);
    }
  };

  // Interactive SVG Frequency Response curve reacting live to DSP sliders
  const eqCurvePath = useMemo(() => {
    const hpfX = Math.round(((options.windCutHz - 60) / 180) * 65) + 12;
    const lpfX = Math.round(((options.highHissCutHz - 6500) / 9500) * 70) + 210;
    const presenceLift = Math.round((options.vocalPresenceBoost / 100) * 20);
    const mudDip = Math.round((options.vocalPresenceBoost / 100) * 14);
    const hissDip = Math.round((options.noiseSuppression / 100) * 16);

    return `M 0 92 Q ${Math.max(8, hpfX - 8)} 88 ${hpfX} 48 C ${hpfX + 20} ${
      42 - Math.round(presenceLift * 0.4)
    }, 115 ${52 + mudDip}, 135 ${50 + mudDip} C 160 48, 175 ${
      42 - presenceLift
    }, 195 ${40 - presenceLift} C 210 ${48 + hissDip}, ${lpfX} 54, 300 90`;
  }, [options]);

  return (
    <div className="space-y-5">
      {/* Top Mastering Hero Header */}
      <section className="portal-card-accent rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
              <Wind className="w-4 h-4" />
              <span>پردازشگر حرفه‌ای تصفیه و مسترینگ صدا و موزیک</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              حذف صدای باد، ترافیک ماشین، خش‌خش هوا و مسترینگ موزیک بدون نیاز به ابزار بیرونی
            </h1>
            <p className="text-xs text-slate-300">
              هر صدایی که ضبط، در Suno تولید یا آپلود می‌کنید با زنجیره فیلتر ۲۴ دسی‌بل، حذف نویز، درخشش وکال و کمپرسور سافت‌نی مستر و آماده انتشار می‌شود.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-white hover:bg-white/[0.1] transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-cyan-400" />
              <span>آپلود فایل صوتی برای مستر</span>
            </button>

            {sourceAudio && (
              <button
                type="button"
                onClick={() => void runMastering(sourceAudio.blob, options)}
                disabled={isProcessing}
                className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال مسترینگ...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>اجرای مجدد مستر با تنظیمات فعلی</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {recentMasterChoices.length > 0 && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-emerald-300 shrink-0">
              انتخاب مستقیم از ساخته‌های اخیر (موزیک‌های Suno و گالری):
            </span>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handlePickRecentItem(e.target.value);
              }}
              className="flex-1 min-w-[240px] max-w-md h-9 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
            >
              <option value="" disabled>
                یک آهنگ یا ویس از ساخته‌های اخیر انتخاب کنید...
              </option>
              {recentMasterChoices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {!sourceAudio ? (
        <section className="portal-card rounded-2xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center mx-auto">
            <Waves className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-white">
              هنوز فایل صوتی برای مسترینگ انتخاب نشده است
            </h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              به محض اینکه در بخش «ضبط و تحلیل صدا» صدایی ضبط کنید به‌صورت خودکار به این بخش می‌آید، یا همین الان یک فایل ویس را آپلود کنید تا تمیز و بدون نویز شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>انتخاب فایل صوتی از دستگاه</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Right (7 cols): A/B Comparison, Telemetry Metrics, EQ Curve, Export Actions */}
          <div className="lg:col-span-7 space-y-5">
            {/* A/B Player & Result Card */}
            <section className="portal-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-400">
                    منبع ورودی · {sourceAudio.sourceLabel}
                  </div>
                  <h2 className="text-base font-bold text-white truncate">
                    {sourceAudio.filename}
                  </h2>
                </div>

                {/* Before / After A-B Switcher */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
                  <button
                    type="button"
                    disabled={!result}
                    onClick={() => setAbView("mastered")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      abView === "mastered" && result
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                        : "text-slate-400 hover:text-white border border-transparent disabled:opacity-40"
                    }`}
                  >
                    صدای مسترشده (تمیز)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAbView("raw")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      abView === "raw"
                        ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                        : "text-slate-400 hover:text-white border border-transparent"
                    }`}
                  >
                    نسخه خام (قبل از تصفیه)
                  </button>
                </div>
              </div>

              {isProcessing && (
                <div className="portal-subsurface rounded-xl p-6 flex items-center justify-center gap-3 text-sm text-emerald-300">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>در حال حذف نویز باد، خیابان، هیس هوا و مسترینگ WAV...</span>
                </div>
              )}

              {!isProcessing && abView === "mastered" && result && (
                <WaveformPlayer
                  audioSource={result.masteredBase64}
                  mimeType={result.mimeType}
                  title="خروجی مسترشده و تصفیه‌شده"
                  subtitle={result.summaryFa}
                  downloadFilename={`${sourceAudio.filename.replace(/\.[^.]+$/, "")}-clean.wav`}
                />
              )}

              {!isProcessing && abView === "raw" && (
                <WaveformPlayer
                  audioSource={sourceAudio.blob}
                  mimeType={sourceAudio.mimeType}
                  title="فایل خام اولیه (پیش از پردازش)"
                  subtitle="برای مقایسه کیفیت پاکسازی با نسخه مسترشده"
                />
              )}

              {/* Mastering dB Telemetry Grid */}
              {result && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="portal-subsurface rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">کاهش نویز محیط</div>
                    <div className="text-base font-extrabold font-mono text-emerald-300 tabular-nums mt-0.5" dir="ltr">
                      -{result.noiseReductionDb} dB
                    </div>
                  </div>
                  <div className="portal-subsurface rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">پیک ورودی</div>
                    <div className="text-base font-extrabold font-mono text-slate-200 tabular-nums mt-0.5" dir="ltr">
                      {result.peakBeforeDb} dBFS
                    </div>
                  </div>
                  <div className="portal-subsurface rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">پیک تراز نهایی</div>
                    <div className="text-base font-extrabold font-mono text-cyan-300 tabular-nums mt-0.5" dir="ltr">
                      {result.peakAfterDb} dBFS
                    </div>
                  </div>
                  <div className="portal-subsurface rounded-xl p-3">
                    <div className="text-[11px] text-slate-400">مدت زمان فایل</div>
                    <div className="text-base font-extrabold font-mono text-amber-300 tabular-nums mt-0.5" dir="ltr">
                      {formatDuration(result.durationSec)}
                    </div>
                  </div>
                </div>
              )}

              {/* Live DSP Spectral Curve Visualizer */}
              <div className="portal-subsurface rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    منحنی فیلتر فرکانسی و حذف نویز (EQ & Wind-Cut)
                  </span>
                  <span className="font-mono text-[11px] text-emerald-300 tabular-nums" dir="ltr">
                    HPF {options.windCutHz}Hz · LPF {options.highHissCutHz}Hz
                  </span>
                </div>
                <svg
                  viewBox="0 0 300 96"
                  className="w-full h-24 rounded-lg bg-[#040911]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="eqCurveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(16, 185, 129, 0.36)" />
                      <stop offset="100%" stopColor="rgba(16, 185, 129, 0.02)" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1="48" x2="300" y2="48" stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
                  <path d={`${eqCurvePath} L 300 96 L 0 96 Z`} fill="url(#eqCurveFill)" />
                  <path
                    d={eqCurvePath}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              {driveUploadSuccess && (
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-200">
                  {driveUploadSuccess}
                </div>
              )}

              {/* Primary Transfer & Export Buttons */}
              {result && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2.5">
                  {!savedToGallery ? (
                    <button
                      type="button"
                      onClick={handleSaveMasteredToGallery}
                      disabled={isSavingGallery}
                      className="h-11 px-5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 text-slate-950 text-xs font-extrabold hover:from-emerald-400 hover:to-teal-400 transition-all flex items-center gap-2 whitespace-nowrap"
                    >
                      {isSavingGallery ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Archive className="w-4 h-4" />
                      )}
                      <span>انتقال صدای تمیز به گالری (آرشیو)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToGallery}
                      className="h-11 px-5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold hover:bg-emerald-500/30 transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                      <Check className="w-4 h-4" />
                      <span>به گالری منتقل شد · مشاهده در گالری</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onSendCleanToClone(
                        result.masteredBlob,
                        result.mimeType,
                        `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-clean.wav`
                      )
                    }
                    className="h-11 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    <Mic className="w-4 h-4" />
                    <span>کلون صدا با این فایل تمیز</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUploadMasteredToDrive}
                    disabled={isUploadingDrive}
                    className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 text-xs font-semibold hover:bg-white/[0.1] transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    {isUploadingDrive ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CloudUpload className="w-4 h-4 text-amber-400" />
                    )}
                    <span>{driveToken ? "ذخیره در گوگل درایو" : "اتصال و ارسال به درایو"}</span>
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Left (5 cols): Mastering Presets & Fine DSP Sliders */}
          <aside className="lg:col-span-5 portal-card rounded-2xl p-5 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-white/10">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-bold text-white">
                تنظیمات تخصصی حذف نویز و مسترینگ
              </h2>
            </div>

            {/* 4 Environment Presets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MASTERING_PRESETS.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`p-3 rounded-xl border text-right transition-all ${
                      active
                        ? "bg-emerald-500/15 border-emerald-400/50 text-white"
                        : "bg-[#060D17] border-white/10 text-slate-300 hover:border-emerald-400/30"
                    }`}
                  >
                    <div className="text-xs font-bold">{preset.labelFa}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {preset.descriptionFa}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 5 Fine Sliders */}
            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">حذف صدای باد و غرش بم</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {options.windCutHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={240}
                  step={5}
                  value={options.windCutHz}
                  onChange={(e) =>
                    setOptions({ ...options, windCutHz: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">حذف نویز ماشین، هوا و فن</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {options.noiseSuppression}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={options.noiseSuppression}
                  onChange={(e) =>
                    setOptions({ ...options, noiseSuppression: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">حذف خش‌خش و سوت فرکانس بالا</span>
                  <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                    {options.highHissCutHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={6500}
                  max={16000}
                  step={250}
                  value={options.highHissCutHz}
                  onChange={(e) =>
                    setOptions({ ...options, highHissCutHz: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">وضوح و گرمای وکال</span>
                  <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                    {options.vocalPresenceBoost}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={options.vocalPresenceBoost}
                  onChange={(e) =>
                    setOptions({ ...options, vocalPresenceBoost: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">کمپرسور و یکنواخت‌سازی صدا</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {options.compressionLevel}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={options.compressionLevel}
                  onChange={(e) =>
                    setOptions({ ...options, compressionLevel: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void runMastering(sourceAudio.blob, options)}
              disabled={isProcessing}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 transition-all"
            >
              {isProcessing ? "در حال اعمال فیلترها..." : "اعمال تنظیمات و ساخت خروجی تمیز"}
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
