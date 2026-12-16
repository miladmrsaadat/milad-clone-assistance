import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Check,
  Loader2,
  Mic,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
  Wind,
} from "lucide-react";
import {
  MASTERING_PRESETS,
  masterVoiceAudio,
  type MasteringOptions,
  type MasteringResult,
} from "../utils/mastering.ts";
import { formatDuration } from "../utils/audio.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface AudioMasteringPanelProps {
  incomingBlob: Blob | null;
  incomingMime: string;
  incomingTitle: string;
  onSaveCleanToGallery: (result: MasteringResult, title: string) => Promise<void>;
  onSendCleanToClone: (blob: Blob, mimeType: string, title: string) => void;
}

export function AudioMasteringPanel({
  incomingBlob,
  incomingMime,
  incomingTitle,
  onSaveCleanToGallery,
  onSendCleanToClone,
}: AudioMasteringPanelProps) {
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(incomingBlob);
  const [sourceMime, setSourceMime] = useState<string>(incomingMime || "audio/webm");
  const [title, setTitle] = useState<string>(
    incomingTitle || "صدای ضبط‌شده برای مسترینگ"
  );
  const [activePresetId, setActivePresetId] = useState<string>("outdoor_wind");
  const [options, setOptions] = useState<MasteringOptions>(
    MASTERING_PRESETS[0].options
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<MasteringResult | null>(null);
  const [abView, setAbView] = useState<"after" | "before">("after");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToGallery, setSavedToGallery] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (incomingBlob) {
      setSourceBlob(incomingBlob);
      setSourceMime(incomingMime || "audio/webm");
      setTitle(incomingTitle || "ضبط میکروفون");
      setResult(null);
      setSavedToGallery(false);
    }
  }, [incomingBlob, incomingMime, incomingTitle]);

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    setSavedToGallery(false);
    setSourceBlob(file);
    setSourceMime(file.type || "audio/mp3");
    setTitle(file.name.replace(/\.[^.]+$/, ""));
  };

  const applyPreset = (presetId: string) => {
    const found = MASTERING_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    setOptions(found.options);
  };

  const runMastering = async () => {
    if (!sourceBlob) {
      setErrorMsg("ابتدا یک فایل صوتی ضبط یا آپلود کنید.");
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    setSavedToGallery(false);

    try {
      const mastered = await masterVoiceAudio(sourceBlob, options);
      setResult(mastered);
      setAbView("after");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "خطا در پردازش مسترینگ صوتی. لطفاً فرمت فایل را بررسی کنید."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTransferToGallery = async () => {
    if (!result) return;
    await onSaveCleanToGallery(result, title);
    setSavedToGallery(true);
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
            <Wind className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">
              استودیو مسترینگ و حذف نویز محیطی
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              پاکسازی خودکار صدای باد، ترافیک و ماشین، همهمه هوا و خش‌خش میکروفون؛ سپس انتقال فایل تمیز و استانداردشده به گالری یا استفاده مستقیم برای کلون صدا.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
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
            <span>بارگذاری فایل برای مستر</span>
          </button>
        </div>
      </section>

      {!sourceBlob ? (
        <section className="portal-card rounded-2xl p-12 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
            <Mic className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base font-bold text-white">
              هنوز فایل صوتی برای مسترینگ انتخاب نشده است
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              از بخش «ضبط و پروفایل صدا» صدای خودتان را ضبط کنید تا خودکار به اینجا منتقل شود، یا همین الان یک فایل صوتی خام آپلود نمایید.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>انتخاب فایل صوتی خام</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Right (7 cols): DSP Controls & Presets */}
          <section className="lg:col-span-7 portal-card rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <h2 className="text-base font-bold text-white">
                  تنظیمات حذف نویز و مسترینگ وکال
                </h2>
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="عنوان فایل مسترشده"
                className="h-9 px-3 rounded-lg bg-[#060E18] border border-white/10 text-xs text-white focus:outline-none focus:border-emerald-400 w-56"
              />
            </div>

            {/* Mastering Presets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MASTERING_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`p-3.5 rounded-xl border text-right transition-all ${
                      active
                        ? "bg-emerald-500/15 border-emerald-400/50 text-white"
                        : "bg-[#07101C] border-white/10 text-slate-300 hover:border-emerald-400/30"
                    }`}
                  >
                    <div className="text-xs font-bold text-white">
                      {preset.labelFa}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {preset.descriptionFa}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Real DSP Sliders */}
            <div className="space-y-4 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    فیلتر برش باد و غرش بم (High-Pass)
                  </span>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {options.windCutHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={240}
                  step={5}
                  value={options.windCutHz}
                  onChange={(e) => {
                    setActivePresetId("custom");
                    setOptions({ ...options, windCutHz: Number(e.target.value) });
                  }}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    قدرت حذف صدای ماشین، خیابان و نویز محیط
                  </span>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {options.noiseSuppression}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={options.noiseSuppression}
                  onChange={(e) => {
                    setActivePresetId("custom");
                    setOptions({
                      ...options,
                      noiseSuppression: Number(e.target.value),
                    });
                  }}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    حذف هیس هوا و خش‌خش فرکانس بالا
                  </span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {options.highHissCutHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={6500}
                  max={16000}
                  step={250}
                  value={options.highHissCutHz}
                  onChange={(e) => {
                    setActivePresetId("custom");
                    setOptions({
                      ...options,
                      highHissCutHz: Number(e.target.value),
                    });
                  }}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      وضوح و گرمای وکال
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {options.vocalPresenceBoost}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={options.vocalPresenceBoost}
                    onChange={(e) => {
                      setActivePresetId("custom");
                      setOptions({
                        ...options,
                        vocalPresenceBoost: Number(e.target.value),
                      });
                    }}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      تراز و کمپرسور پخش (Broadcast)
                    </span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      {options.compressionLevel}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={options.compressionLevel}
                    onChange={(e) => {
                      setActivePresetId("custom");
                      setOptions({
                        ...options,
                        compressionLevel: Number(e.target.value),
                      });
                    }}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={runMastering}
              disabled={isProcessing}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-sm font-bold hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال اجرای پردازش حذف نویز و مسترینگ...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>اجرای مسترینگ تمیز و حذف نویزها</span>
                </>
              )}
            </button>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
              >
                {errorMsg}
              </div>
            )}
          </section>

          {/* Left (5 cols): A/B Comparison, Metrics, & Export to Gallery / Clone */}
          <section className="lg:col-span-5 space-y-5">
            <div className="portal-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <h2 className="text-sm font-bold text-white">
                  مقایسه صدای خام و مسترشده (A/B)
                </h2>
                {result && (
                  <div className="flex items-center gap-1 p-0.5 bg-[#060E18] border border-white/10 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAbView("after")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        abView === "after"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      صدای تمیز (مستر)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAbView("before")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        abView === "before"
                          ? "bg-amber-500/20 text-amber-300"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      صدای خام اولیه
                    </button>
                  </div>
                )}
              </div>

              {!result || abView === "before" ? (
                <WaveformPlayer
                  audioSource={sourceBlob}
                  mimeType={sourceMime}
                  title={`خام اولیه · ${title}`}
                  subtitle="نسخه قبل از حذف نویز و مسترینگ"
                  compact
                />
              ) : (
                <WaveformPlayer
                  audioSource={result.masteredBlob}
                  mimeType={result.mimeType}
                  title={`مستر تمیز · ${title}`}
                  subtitle={result.summaryFa}
                  downloadFilename={`mastered-${title.replace(/\s+/g, "-")}.wav`}
                  compact
                />
              )}

              {result && (
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  <div className="portal-subsurface rounded-xl p-3 text-center">
                    <div className="text-[11px] text-slate-400">کاهش نویز</div>
                    <div
                      className="text-sm font-bold font-mono text-emerald-300 tabular-nums mt-1"
                      dir="ltr"
                    >
                      -{result.noiseReductionDb} dB
                    </div>
                  </div>
                  <div className="portal-subsurface rounded-xl p-3 text-center">
                    <div className="text-[11px] text-slate-400">تراز اوج صدا</div>
                    <div
                      className="text-sm font-bold font-mono text-cyan-300 tabular-nums mt-1"
                      dir="ltr"
                    >
                      {result.peakAfterDb} dBFS
                    </div>
                  </div>
                  <div className="portal-subsurface rounded-xl p-3 text-center">
                    <div className="text-[11px] text-slate-400">مدت زمان</div>
                    <div
                      className="text-sm font-bold font-mono text-white tabular-nums mt-1"
                      dir="ltr"
                    >
                      {formatDuration(result.durationSec)}
                    </div>
                  </div>
                </div>
              )}

              {result && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={handleTransferToGallery}
                    disabled={savedToGallery}
                    className={`w-full h-11 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                      savedToGallery
                        ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-300"
                        : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                    }`}
                  >
                    {savedToGallery ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>به گالری (آرشیو تولیدات) منتقل شد</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4" />
                        <span>انتقال صدای تمیز به گالری (آرشیو)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSendCleanToClone(result.masteredBlob, result.mimeType, title)
                    }
                    className="w-full h-10 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 transition-colors flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>ساخت و کلون پروفایل صوتی با همین صدای تمیز</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
