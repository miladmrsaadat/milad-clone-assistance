import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  CloudUpload,
  Download,
  GitCompareArrows,
  Layers,
  Loader2,
  Mic,
  Sliders,
  Sparkles,
  Upload,
  Waves,
  Wind,
} from "lucide-react";
import type {
  StemLayerSet,
  StemMixSettings,
  StudioProject,
  SunoBeforeAfterComparison,
} from "../types/project.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";
import { base64ToBlob, blobToBase64, formatDuration } from "../utils/audio.ts";
import { exportAudioAsFormat } from "../utils/audioExport.ts";
import { uploadAudioToDrive } from "../utils/googleDrive.ts";
import {
  MASTERING_PRESETS,
  masterVoiceAudio,
  type MasteringOptions,
  type MasteringResult,
} from "../utils/mastering.ts";
import {
  DEFAULT_STEM_MIX_SETTINGS,
  mixAndMasterStems,
  separateAudioIntoStems,
} from "../utils/stemSeparator.ts";
import { BeforeAfterCompareCard } from "./BeforeAfterCompareCard.tsx";
import { LiveAbMasteringDeck } from "./LiveAbMasteringDeck.tsx";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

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
  const [abView, setAbView] = useState<"mastered" | "raw" | "stem_mix">(
    "mastered"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToGallery, setSavedToGallery] = useState(false);
  const [isSavingGallery, setIsSavingGallery] = useState(false);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);
  const [driveUploadSuccess, setDriveUploadSuccess] = useState<string | null>(null);

  // 4-Stem Separation & Multi-Layer Mastering Mixer
  const [isSeparatingStems, setIsSeparatingStems] = useState(false);
  const [stems, setStems] = useState<StemLayerSet | null>(null);
  const [stemMix, setStemMix] = useState<StemMixSettings>(
    DEFAULT_STEM_MIX_SETTINGS
  );
  const [isMixingStems, setIsMixingStems] = useState(false);
  const [stemMixedResult, setStemMixedResult] = useState<{
    blob: Blob;
    base64: string;
    durationSec: number;
  } | null>(null);

  // Gemini 4 Before vs After Dual-Color QA Comparison
  const [isComparingQa, setIsComparingQa] = useState(false);
  const [qaComparison, setQaComparison] =
    useState<SunoBeforeAfterComparison | null>(null);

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
    recentClips.slice(0, 12).forEach((c) => {
      items.push({
        id: `clip_${c.id}`,
        label: `صدا: ${c.text.slice(0, 34)}...`,
        audioBase64: c.audioBase64,
        mimeType: c.mimeType || "audio/wav",
        isMusic: false,
      });
    });
    return items;
  }, [projects, recentClips]);

  useEffect(() => {
    if (!incomingAudio) return;
    setSourceAudio(incomingAudio);
    setResult(null);
    setStems(null);
    setStemMixedResult(null);
    setQaComparison(null);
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
    if (
      !file.type.startsWith("audio/") &&
      !file.name.match(/\.(mp3|wav|webm|ogg|m4a)$/i)
    ) {
      setErrorMsg(
        "لطفاً یک فایل صوتی معتبر (WAV, MP3, M4A, WebM, OGG) انتخاب کنید."
      );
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
    setStems(null);
    setStemMixedResult(null);
    setQaComparison(null);
    void runMastering(file, options);
  };

  const handlePickRecentItem = (itemId: string) => {
    const picked = recentMasterChoices.find((x) => x.id === itemId);
    if (!picked) return;
    const blob = base64ToBlob(picked.audioBase64, picked.mimeType);
    const presetToUse = picked.isMusic
      ? MASTERING_PRESETS.find((p) => p.id === "music_vocal_master") ||
        MASTERING_PRESETS[0]
      : MASTERING_PRESETS[0];
    setSelectedPresetId(presetToUse.id);
    setOptions({ ...presetToUse.options });
    setStems(null);
    setStemMixedResult(null);
    setQaComparison(null);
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

  const handleSeparateStems = async () => {
    if (!sourceAudio) return;
    setIsSeparatingStems(true);
    setErrorMsg(null);
    try {
      const separated = await separateAudioIntoStems(sourceAudio.blob);
      setStems(separated);
      setStemMixedResult(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تفکیک ۴ لایه وکال و سازها."
      );
    } finally {
      setIsSeparatingStems(false);
    }
  };

  const handleMixAndMasterStems = async () => {
    if (!stems) return;
    setIsMixingStems(true);
    setErrorMsg(null);
    setSavedToGallery(false);
    try {
      const mixed = await mixAndMasterStems(stems, stemMix);
      setStemMixedResult(mixed);
      setAbView("stem_mix");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در میکس و مسترینگ چندلایه."
      );
    } finally {
      setIsMixingStems(false);
    }
  };

  const handleRunBeforeAfterCompare = async () => {
    if (!sourceAudio) return;
    const processedBase64 = stemMixedResult?.base64 || result?.masteredBase64;
    if (!processedBase64) {
      setErrorMsg("ابتدا مسترینگ یا میکس چندلایه را اجرا کنید تا مقایسه انجام شود.");
      return;
    }

    setIsComparingQa(true);
    setErrorMsg(null);
    try {
      const beforeBase64 = await blobToBase64(sourceAudio.blob);
      const res = await fetch("/api/suno/qa-compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          beforeAudioBase64: beforeBase64,
          beforeMimeType: sourceAudio.mimeType || "audio/wav",
          afterAudioBase64: processedBase64,
          afterMimeType: "audio/wav",
          beforeLabelFa: "نسخه خام ورودی (قرمز)",
          afterLabelFa: stemMixedResult
            ? "میکس و مستر چندلایه (سبز)"
            : "مسترینگ تمیز استودیویی (سبز)",
        }),
      });
      const data = (await res.json()) as SunoBeforeAfterComparison & {
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.criteria)) {
        throw new Error(data.error || "خطا در ارزیابی مقایسه‌ای جمینای ۴.");
      }
      setQaComparison(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در مقایسه قبل و بعد با جمینای ۴."
      );
    } finally {
      setIsComparingQa(false);
    }
  };

  const activeProcessedAudio = useMemo(() => {
    if (abView === "stem_mix" && stemMixedResult) {
      return {
        base64: stemMixedResult.base64,
        blob: stemMixedResult.blob,
        mimeType: "audio/wav",
        durationSec: stemMixedResult.durationSec,
        summaryFa: `میکس ۴ لایه (وکال ${stemMix.vocalGainDb > 0 ? "+" : ""}${stemMix.vocalGainDb}dB · ساز ${stemMix.instrumentsGainDb}dB · ریورب ${Math.round(stemMix.reverbMix * 100)}%)`,
      };
    }
    if (result) {
      return {
        base64: result.masteredBase64,
        blob: result.masteredBlob,
        mimeType: result.mimeType,
        durationSec: result.durationSec,
        summaryFa: `${result.summaryFa} · کاهش نویز ${result.noiseReductionDb}dB`,
      };
    }
    return null;
  }, [abView, stemMixedResult, result, stemMix]);

  const handleSaveMasteredToGallery = async () => {
    if (!activeProcessedAudio || !sourceAudio) return;
    setIsSavingGallery(true);
    setErrorMsg(null);
    try {
      const cleanClip: GeneratedAudioClip = {
        id: crypto.randomUUID ? crypto.randomUUID() : `master_${Date.now()}`,
        createdAt: Date.now(),
        text: `فایل مسترشده تمیز · ${sourceAudio.filename} (${sourceAudio.sourceLabel})`,
        profileId: "mastered_studio",
        profileName: "استودیو مسترینگ و تفکیک میلاد",
        baseVoice: "Charon",
        emotion: "natural",
        pace: "moderate",
        pitchShift: 0,
        speakingRate: 1.0,
        modelMode: "design",
        audioBase64: activeProcessedAudio.base64,
        mimeType: activeProcessedAudio.mimeType,
        durationSec: activeProcessedAudio.durationSec,
        isMastered: true,
        masteringSummary: activeProcessedAudio.summaryFa,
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
    if (!activeProcessedAudio || !sourceAudio) return;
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
        blob: activeProcessedAudio.blob,
        filename: `${cleanName}-mastered-clean.wav`,
      });
      setDriveUploadSuccess(
        `فایل «${uploaded.name}» با موفقیت در گوگل درایو ذخیره شد.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "خطا در آپلود فایل مسترشده به گوگل درایو."
      );
    } finally {
      setIsUploadingDrive(false);
    }
  };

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

  const stemList = useMemo(() => {
    if (!stems) return [];
    return [
      {
        id: "vocal",
        titleFa: "۱. صدای خواننده (Lead Vocal)",
        subtitleFa: "وکال مرکزی جداشده با تاکید وضوح فارسی",
        base64: stems.vocalBase64,
        accent: "text-emerald-300",
      },
      {
        id: "instruments",
        titleFa: "۲. سازهای ملودیک و ایرانی",
        subtitleFa: "تار، کمانچه، پیانو و لایه‌های هارمونی استریو",
        base64: stems.instrumentsBase64,
        accent: "text-amber-300",
      },
      {
        id: "bass_drums",
        titleFa: "۳. بیس و کوبه‌ای (Bass & Drums)",
        subtitleFa: "تنبک، درام و ساب‌بیس تمیز زیر ۲۳۰ هرتز",
        base64: stems.bassDrumsBase64,
        accent: "text-cyan-300",
      },
      {
        id: "instrumental",
        titleFa: "۴. بستر بی‌کلام کامل (Karaoke Bed)",
        subtitleFa: "موسیقی آماده هم‌خوانی و ضبط آواز مجدد",
        base64: stems.instrumentalBase64,
        accent: "text-slate-200",
      },
    ];
  }, [stems]);

  return (
    <div className="space-y-5">
      {/* Top Mastering & Stem Studio Hero Header */}
      <section className="portal-card-accent rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
              <Wind className="w-4 h-4" />
              <span>تفکیک استم‌ها، میکسر چندلایه، حذف نویز و داوری دو رنگ جمینای ۴</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              جداسازی وکال و ساز، میکسر چندلایه مسترینگ و مقایسه قبل و بعد
            </h1>
            <p className="text-xs text-slate-300">
              صدای ضبط‌شده یا خروجی Suno را تصفیه کنید، به ۴ لایه وکال/ساز/کوبه‌ای/بی‌کلام بشکنید، با میکسر چندلایه بالانس بگیرید و جدول مقایسه قرمز/سبز جمینای ۴ را ببینید.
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
              <span>آپلود فایل صوتی</span>
            </button>

            {sourceAudio && (
              <>
                <button
                  type="button"
                  onClick={() => void handleSeparateStems()}
                  disabled={isSeparatingStems}
                  className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  {isSeparatingStems ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Layers className="w-4 h-4" />
                  )}
                  <span>تفکیک ۴ لایه (وکال و سازها)</span>
                </button>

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
                      <span>مسترینگ سریع</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {recentMasterChoices.length > 0 && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-emerald-300 shrink-0">
              انتخاب مستقیم از موزیک‌های Suno و گالری:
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
        <section className="portal-3d-card rounded-2xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center mx-auto">
            <Waves className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-white">
              هنوز فایل صوتی برای تفکیک لایه یا مسترینگ انتخاب نشده است
            </h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              یک فایل موسیقی یا صدای ضبط‌شده را آپلود کنید یا از منوی بالای صفحه یکی از آثار اخیر استودیو سونو را انتخاب نمایید.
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
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Right (7 cols): A/B/StemMix Player, Metrics, EQ Curve, Export Actions */}
            <div className="lg:col-span-7 space-y-5">
              <section className="portal-3d-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">
                      منبع ورودی · {sourceAudio.sourceLabel}
                    </div>
                    <h2 className="text-base font-bold text-white truncate">
                      {sourceAudio.filename}
                    </h2>
                  </div>

                  {/* Before / After / Multi-layer Switcher */}
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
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
                      مستر تمیز
                    </button>
                    {stemMixedResult && (
                      <button
                        type="button"
                        onClick={() => setAbView("stem_mix")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                          abView === "stem_mix"
                            ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                            : "text-slate-400 hover:text-white border border-transparent"
                        }`}
                      >
                        میکس ۴ لایه
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAbView("raw")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        abView === "raw"
                          ? "bg-rose-500/20 text-rose-300 border border-rose-400/40"
                          : "text-slate-400 hover:text-white border border-transparent"
                      }`}
                    >
                      خام اولیه (قبل)
                    </button>
                  </div>
                </div>

                {isProcessing && (
                  <div className="portal-subsurface rounded-xl p-6 flex items-center justify-center gap-3 text-sm text-emerald-300">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>در حال حذف نویز باد، خیابان، هیس هوا و مسترینگ WAV...</span>
                  </div>
                )}

                {!isProcessing && (result || stemMixedResult) && (
                  <LiveAbMasteringDeck
                    rawBlob={sourceAudio.blob}
                    rawMimeType={sourceAudio.mimeType}
                    afterBase64={
                      abView === "stem_mix" && stemMixedResult
                        ? stemMixedResult.base64
                        : stemMixedResult?.base64 || result?.masteredBase64 || ""
                    }
                    afterMimeType={
                      abView === "stem_mix" && stemMixedResult
                        ? "audio/wav"
                        : result?.mimeType || "audio/wav"
                    }
                    activeMode={abView}
                    hasStemMix={Boolean(stemMixedResult)}
                    onChangeMode={(mode) => setAbView(mode)}
                    noiseReductionDb={result?.noiseReductionDb || 12}
                    summaryFa={activeProcessedAudio?.summaryFa || result?.summaryFa}
                  />
                )}

                {!isProcessing && abView === "stem_mix" && stemMixedResult && (
                  <WaveformPlayer
                    audioSource={stemMixedResult.base64}
                    mimeType="audio/wav"
                    title="خروجی نهایی میکسر چندلایه استم"
                    subtitle={activeProcessedAudio?.summaryFa}
                    downloadFilename={`${sourceAudio.filename.replace(/\.[^.]+$/, "")}-stem-master.wav`}
                  />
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

                {result && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="portal-subsurface rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">کاهش نویز محیط</div>
                      <div
                        className="text-base font-extrabold font-mono text-emerald-300 tabular-nums mt-0.5"
                        dir="ltr"
                      >
                        -{result.noiseReductionDb} dB
                      </div>
                    </div>
                    <div className="portal-subsurface rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">پیک ورودی</div>
                      <div
                        className="text-base font-extrabold font-mono text-slate-200 tabular-nums mt-0.5"
                        dir="ltr"
                      >
                        {result.peakBeforeDb} dBFS
                      </div>
                    </div>
                    <div className="portal-subsurface rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">پیک تراز نهایی</div>
                      <div
                        className="text-base font-extrabold font-mono text-cyan-300 tabular-nums mt-0.5"
                        dir="ltr"
                      >
                        {result.peakAfterDb} dBFS
                      </div>
                    </div>
                    <div className="portal-subsurface rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">مدت زمان فایل</div>
                      <div
                        className="text-base font-extrabold font-mono text-amber-300 tabular-nums mt-0.5"
                        dir="ltr"
                      >
                        {formatDuration(
                          stemMixedResult?.durationSec || result.durationSec
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Live DSP Spectral Curve */}
                <div className="portal-subsurface rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      منحنی فیلتر فرکانسی و حذف نویز (EQ & Wind-Cut)
                    </span>
                    <span
                      className="font-mono text-[11px] text-emerald-300 tabular-nums"
                      dir="ltr"
                    >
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
                    <line
                      x1="0"
                      y1="48"
                      x2="300"
                      y2="48"
                      stroke="rgba(148,163,184,0.14)"
                      strokeDasharray="3 3"
                    />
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

                {/* Export, Save, Clone, Drive & Gemini 4 QA Compare Bar */}
                {activeProcessedAudio && (
                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRunBeforeAfterCompare()}
                      disabled={isComparingQa}
                      className="h-10 px-4 rounded-xl bg-gradient-to-l from-rose-500/80 via-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {isComparingQa ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <GitCompareArrows className="w-4 h-4" />
                      )}
                      <span>مقایسه دو رنگ قبل و بعد توسط جمینای ۴</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void exportAudioAsFormat(
                          activeProcessedAudio.base64,
                          activeProcessedAudio.mimeType,
                          "mp3",
                          `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-master`
                        )
                      }
                      className="h-10 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>دانلود MP3</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void exportAudioAsFormat(
                          activeProcessedAudio.base64,
                          activeProcessedAudio.mimeType,
                          "wav",
                          `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-master`
                        )
                      }
                      className="h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/15 text-slate-100 text-xs font-bold hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-300" />
                      <span>دانلود WAV</span>
                    </button>

                    {!savedToGallery ? (
                      <button
                        type="button"
                        onClick={handleSaveMasteredToGallery}
                        disabled={isSavingGallery}
                        className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-all flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {isSavingGallery ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                        <span>ذخیره در گالری</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoToGallery}
                        className="h-10 px-4 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold hover:bg-emerald-500/30 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>مشاهده در گالری</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onSendCleanToClone(
                          activeProcessedAudio.blob,
                          activeProcessedAudio.mimeType,
                          `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-clean.wav`
                        )
                      }
                      className="h-10 px-3.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Mic className="w-4 h-4" />
                      <span>کلون آواز / صدا</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUploadMasteredToDrive}
                      disabled={isUploadingDrive}
                      className="h-10 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 text-xs font-semibold hover:bg-white/[0.1] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {isUploadingDrive ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CloudUpload className="w-4 h-4 text-amber-400" />
                      )}
                      <span>{driveToken ? "درایو" : "اتصال درایو"}</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Gemini 4 Dual-Color Before/After Comparison Table */}
              {qaComparison && (
                <BeforeAfterCompareCard
                  comparison={qaComparison}
                  titleFa="ارزیابی و مقایسه دو رنگ قبل و بعد مسترینگ (جمینای ۴)"
                />
              )}
            </div>

            {/* Left (5 cols): Single-Pass DSP Presets & Multi-Layer Stem Mixer */}
            <aside className="lg:col-span-5 space-y-5">
              {/* DSP Noise & Broadcast Sliders */}
              <section className="portal-3d-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 pb-2.5 border-b border-white/10">
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-base font-bold text-white">
                    پریست‌های حذف نویز و مسترینگ استاندارد
                  </h2>
                </div>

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

                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-white">حذف صدای باد و غرش بم</span>
                      <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                        {options.windCutHz} Hz
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={240}
                      step={5}
                      value={options.windCutHz}
                      onChange={(e) =>
                        setOptions({ ...options, windCutHz: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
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
                        setOptions({
                          ...options,
                          noiseSuppression: Number(e.target.value),
                        })
                      }
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-white">
                        حذف خش‌خش و سوت فرکانس بالا
                      </span>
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
                        setOptions({
                          ...options,
                          highHissCutHz: Number(e.target.value),
                        })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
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
                        setOptions({
                          ...options,
                          vocalPresenceBoost: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-white">
                        کمپرسور و یکنواخت‌سازی صدا
                      </span>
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
                        setOptions({
                          ...options,
                          compressionLevel: Number(e.target.value),
                        })
                      }
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void runMastering(sourceAudio.blob, options)}
                  disabled={isProcessing}
                  className="w-full h-10 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50"
                >
                  {isProcessing ? "در حال اعمال فیلترها..." : "اعمال فیلتر و ساخت خروجی تمیز"}
                </button>
              </section>

              {/* Multi-Layer Mastering Mixer Card */}
              <section className="portal-card-gold rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-amber-400" />
                    <h2 className="text-base font-bold text-white">
                      میکسر چندلایه وکال و سازها (Stem Mastering)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStemMix(DEFAULT_STEM_MIX_SETTINGS)}
                    className="text-[11px] text-amber-300 hover:text-amber-200"
                  >
                    بازنشانی
                  </button>
                </div>

                {!stems ? (
                  <div className="portal-subsurface rounded-xl p-4 text-center space-y-3">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      برای کنترل مستقل صدای خواننده، سازهای ایرانی، کوبه‌ای/بیس و ساخت خروجی واحد، ابتدا فایل را به ۴ لایه جداگانه تفکیک کنید.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleSeparateStems()}
                      disabled={isSeparatingStems}
                      className="w-full h-10 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isSeparatingStems ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Layers className="w-4 h-4" />
                      )}
                      <span>تفکیک ۴ لایه وکال و سازها</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-emerald-200">
                          سطح صدای خواننده (Lead Vocal)
                        </span>
                        <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                          {stemMix.vocalGainDb > 0 ? "+" : ""}
                          {stemMix.vocalGainDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={stemMix.vocalGainDb}
                        onChange={(e) =>
                          setStemMix({ ...stemMix, vocalGainDb: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-amber-200">
                          سطح سازهای ملودیک و ایرانی
                        </span>
                        <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                          {stemMix.instrumentsGainDb > 0 ? "+" : ""}
                          {stemMix.instrumentsGainDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={stemMix.instrumentsGainDb}
                        onChange={(e) =>
                          setStemMix({
                            ...stemMix,
                            instrumentsGainDb: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-cyan-200">
                          سطح بیس و کوبه‌ای (Bass & Drums)
                        </span>
                        <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                          {stemMix.bassDrumsGainDb > 0 ? "+" : ""}
                          {stemMix.bassDrumsGainDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={stemMix.bassDrumsGainDb}
                        onChange={(e) =>
                          setStemMix({
                            ...stemMix,
                            bassDrumsGainDb: Number(e.target.value),
                          })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-300">درخشش وکال</span>
                          <span className="font-mono text-emerald-300" dir="ltr">
                            {stemMix.presenceBoostDb} dB
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-4}
                          max={8}
                          step={0.5}
                          value={stemMix.presenceBoostDb}
                          onChange={(e) =>
                            setStemMix({
                              ...stemMix,
                              presenceBoostDb: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-400"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-300">گرمای بیس</span>
                          <span className="font-mono text-amber-300" dir="ltr">
                            {stemMix.warmthGainDb} dB
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-4}
                          max={8}
                          step={0.5}
                          value={stemMix.warmthGainDb}
                          onChange={(e) =>
                            setStemMix({
                              ...stemMix,
                              warmthGainDb: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-400"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-white">
                          ریورب و فضای سالن (Hall Reverb)
                        </span>
                        <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                          {Math.round(stemMix.reverbMix * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.45}
                        step={0.02}
                        value={stemMix.reverbMix}
                        onChange={(e) =>
                          setStemMix({ ...stemMix, reverbMix: Number(e.target.value) })
                        }
                        className="w-full accent-emerald-400"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleMixAndMasterStems()}
                      disabled={isMixingStems}
                      className="w-full h-11 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isMixingStems ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>میکس و مسترینگ نهایی لایه‌ها (خروجی واحد)</span>
                    </button>
                  </div>
                )}
              </section>
            </aside>
          </div>

          {/* Separated 4 Stems Preview Grid */}
          {stems && (
            <section className="portal-3d-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    لایه‌های جداشده (۴ استم آماده پخش، مسترینگ و دانلود)
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {stems.methodLabelFa} · می‌توانید هر لایه را جداگانه بشنوید یا با فرمت WAV / MP3 دانلود کنید.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stemList.map((st) => (
                  <div key={st.id} className="portal-subsurface rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className={`text-sm font-bold ${st.accent}`}>
                          {st.titleFa}
                        </div>
                        <div className="text-[11px] text-slate-400">{st.subtitleFa}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void exportAudioAsFormat(
                              st.base64,
                              stems.mimeType,
                              "mp3",
                              `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-${st.id}`
                            )
                          }
                          className="h-7 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          MP3
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void exportAudioAsFormat(
                              st.base64,
                              stems.mimeType,
                              "wav",
                              `${sourceAudio.filename.replace(/\.[^.]+$/, "")}-${st.id}`
                            )
                          }
                          className="h-7 px-2.5 rounded-lg bg-white/[0.07] border border-white/15 text-[10px] font-bold text-slate-100 hover:bg-white/[0.15]"
                        >
                          WAV
                        </button>
                      </div>
                    </div>

                    <WaveformPlayer
                      audioSource={st.base64}
                      mimeType={stems.mimeType}
                      title={st.titleFa}
                      compact
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
