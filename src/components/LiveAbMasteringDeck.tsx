import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";
import { base64ToBlob } from "../utils/audio.ts";

interface LiveAbMasteringDeckProps {
  rawBlob: Blob;
  rawMimeType: string;
  afterBase64: string;
  afterMimeType: string;
  activeMode: "mastered" | "raw" | "stem_mix";
  hasStemMix: boolean;
  onChangeMode: (mode: "mastered" | "raw" | "stem_mix") => void;
  noiseReductionDb?: number;
  summaryFa?: string;
}

export function LiveAbMasteringDeck({
  rawBlob,
  rawMimeType,
  afterBase64,
  afterMimeType,
  activeMode,
  hasStemMix,
  onChangeMode,
  noiseReductionDb = 12,
  summaryFa,
}: LiveAbMasteringDeckProps) {
  const rawAudioRef = useRef<HTMLAudioElement | null>(null);
  const afterAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const rawUrl = useMemo(() => URL.createObjectURL(rawBlob), [rawBlob]);
  const afterUrl = useMemo(() => {
    const blob = base64ToBlob(afterBase64, afterMimeType || "audio/wav");
    return URL.createObjectURL(blob);
  }, [afterBase64, afterMimeType]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(rawUrl);
    };
  }, [rawUrl]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(afterUrl);
    };
  }, [afterUrl]);

  // Keep both tracks strictly muted/unmuted in sync so switching A/B is zero-latency at exact timestamp
  useEffect(() => {
    const rawEl = rawAudioRef.current;
    const afterEl = afterAudioRef.current;
    if (!rawEl || !afterEl) return;
    const isRaw = activeMode === "raw";
    rawEl.muted = !isRaw;
    afterEl.muted = isRaw;
  }, [activeMode]);

  const togglePlay = async () => {
    const rawEl = rawAudioRef.current;
    const afterEl = afterAudioRef.current;
    if (!rawEl || !afterEl) return;

    if (isPlaying) {
      rawEl.pause();
      afterEl.pause();
      setIsPlaying(false);
    } else {
      const targetTime = Math.max(rawEl.currentTime, afterEl.currentTime);
      rawEl.currentTime = targetTime;
      afterEl.currentTime = targetTime;
      rawEl.muted = activeMode !== "raw";
      afterEl.muted = activeMode === "raw";
      try {
        await Promise.all([rawEl.play(), afterEl.play()]);
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (pct: number) => {
    const rawEl = rawAudioRef.current;
    const afterEl = afterAudioRef.current;
    if (!rawEl || !afterEl || !duration) return;
    const nextTime = (pct / 100) * duration;
    rawEl.currentTime = nextTime;
    afterEl.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const fmt = (sec: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const isAfterOn = activeMode !== "raw";

  const pluginBars = [
    {
      label: "کاهش نویز",
      pct: Math.min(100, Math.round((noiseReductionDb / 24) * 100)),
      valText: `-${noiseReductionDb} dB`,
      color: "glow-rail-lime",
    },
    {
      label: "شفافیت وکال",
      pct: isAfterOn ? 88 : 42,
      valText: isAfterOn ? "88%" : "42%",
      color: isAfterOn ? "glow-rail-lime" : "glow-rail-amber",
    },
    {
      label: "گرمای آنالوگ",
      pct: activeMode === "stem_mix" ? 84 : isAfterOn ? 74 : 36,
      valText: activeMode === "stem_mix" ? "84%" : isAfterOn ? "74%" : "36%",
      color: activeMode === "stem_mix" ? "glow-rail-amber" : "glow-rail-lime",
    },
  ];

  return (
    <div className="ustuwar-chassis rounded-3xl p-5 space-y-5">
      <audio
        ref={rawAudioRef}
        src={rawUrl}
        preload="auto"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
      />
      <audio ref={afterAudioRef} src={afterUrl} preload="auto" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Glowing Speaker Play Ring (Reference #2 USTUWAR 2) */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? "توقف پخش زنده" : "پخش زنده مقایسه"}
            className="ustuwar-speaker-ring w-16 h-16 rounded-full flex items-center justify-center text-cyan-300 hover:scale-105 transition-transform shrink-0"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6" />
            ) : (
              <Play className="w-6 h-6 mr-0.5" />
            )}
          </button>

          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white">
              <Volume2 className="w-3.5 h-3.5 text-violet-400" />
              <span>مقایسه زنده قبل و بعد (هم‌زمان در یک تایم‌کد)</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-xs">
              {summaryFa || "با کلید راکر بدون قطع موزیک بین اصلی و مسترشده جابه‌جا شو"}
            </div>
          </div>
        </div>

        {/* Tactile ON / OFF Hardware Rocker Switch (Reference #2) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onChangeMode(isAfterOn ? "raw" : hasStemMix ? "stem_mix" : "mastered")}
            className="ustuwar-rocker-track rounded-full p-1.5 flex items-center gap-2 w-48 h-12 relative transition-all"
            title="جابه‌جایی لحظه‌ای بین اصلی و مسترشده"
          >
            <div
              className={`absolute inset-1 rounded-full transition-colors duration-300 ${
                isAfterOn
                  ? "bg-gradient-to-l from-violet-500/80 via-indigo-500/70 to-transparent"
                  : "bg-gradient-to-r from-sky-500/80 via-cyan-600/70 to-transparent"
              }`}
            />
            <span
              className={`relative z-10 flex-1 text-center text-[11px] font-black tracking-wide transition-opacity ${
                isAfterOn ? "text-white opacity-100" : "text-slate-400 opacity-50"
              }`}
            >
              بعد (مستر)
            </span>
            <span
              className={`relative z-10 flex-1 text-center text-[11px] font-black tracking-wide transition-opacity ${
                !isAfterOn ? "text-white opacity-100" : "text-slate-400 opacity-50"
              }`}
            >
              قبل (اصلی)
            </span>
            <span
              className={`ustuwar-rocker-thumb absolute top-1 bottom-1 w-[84px] rounded-full transition-transform duration-300 pointer-events-none flex items-center justify-center gap-1 ${
                isAfterOn ? "translate-x-[-96px]" : "translate-x-0"
              }`}
            >
              <span className="w-1 h-4 rounded-full bg-white/20" />
              <span className="w-1 h-4 rounded-full bg-white/20" />
              <span className="w-1 h-4 rounded-full bg-white/20" />
            </span>
          </button>

          {hasStemMix && (
            <button
              type="button"
              onClick={() =>
                onChangeMode(activeMode === "stem_mix" ? "mastered" : "stem_mix")
              }
              className={`h-10 px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                activeMode === "stem_mix"
                  ? "bg-amber-400/20 border-amber-400 text-amber-200"
                  : "bg-white/5 border-white/15 text-slate-300"
              }`}
            >
              میکس ۴ لایه
            </button>
          )}
        </div>
      </div>

      {/* Synchronized Timeline Scrubber */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={0}
          max={100}
          step={0.1}
          value={progressPct}
          onChange={(e) => handleSeek(Number(e.target.value))}
          className="w-full accent-violet-400 cursor-pointer h-1.5"
        />
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
          <span>{fmt(currentTime)}</span>
          <span
            className={`font-bold ${
              isAfterOn ? "text-emerald-300" : "text-rose-300"
            }`}
          >
            {activeMode === "stem_mix"
              ? "خروجی فعال: میکس ۴ لایه"
              : isAfterOn
              ? "خروجی فعال: مسترشده تمیز"
              : "خروجی فعال: فایل خام اصلی"}
          </span>
          <span>{fmt(duration)}</span>
        </div>
      </div>

      {/* Plugin Percentage Rails (Reference #3 glowing capsule style) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/[0.08]">
        {pluginBars.map((bar) => (
          <div key={bar.label} className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-200">{bar.label}</span>
              <span className="font-mono font-bold text-white tabular-nums" dir="ltr">
                {bar.valText}
              </span>
            </div>
            <div className="glow-rail-track">
              <div
                className={`glow-rail-fill ${bar.color}`}
                style={{ width: `${Math.max(8, bar.pct)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
