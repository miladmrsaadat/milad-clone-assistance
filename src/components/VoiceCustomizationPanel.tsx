import { RotateCcw } from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  EMOTION_OPTIONS,
  VOICE_AGE_OPTIONS,
} from "../data/presets.ts";
import type {
  BaseVoiceId,
  EmotionIntensity,
  EmotionPreset,
  VoiceAgeTone,
  VoiceWarmth,
} from "../types/voice.ts";

export interface VoiceCustomizationValues {
  baseVoice: BaseVoiceId;
  pitchShift: number;
  speakingRate: number;
  voiceAge: VoiceAgeTone;
  raspyTexture: number;
  breathiness: number;
  emotion: EmotionPreset;
  emotionIntensity: EmotionIntensity;
  warmth: VoiceWarmth;
  customStyleNote: string;
}

interface VoiceCustomizationPanelProps {
  values: VoiceCustomizationValues;
  onChange: (next: VoiceCustomizationValues) => void;
  onResetToProfile?: () => void;
  hasActiveProfile: boolean;
}

function getPitchLabel(shift: number): string {
  if (shift <= -3) return "بسیار بم";
  if (shift === -2) return "بم‌تر";
  if (shift === -1) return "کمی بم";
  if (shift === 0) return "طبیعی";
  if (shift === 1) return "کمی زیر";
  if (shift === 2) return "زیرتر";
  return "بسیار زیر";
}

function getSpeedLabel(rate: number): string {
  if (rate <= 0.85) return "آهسته و شمرده";
  if (rate < 0.96) return "کمی آرام";
  if (rate <= 1.05) return "سرعت طبیعی";
  if (rate <= 1.18) return "کمی تند";
  return "سریع و پرشتاب";
}

const INTENSITY_OPTIONS: Array<{ id: EmotionIntensity; label: string }> = [
  { id: "subtle", label: "ملایم" },
  { id: "balanced", label: "متعادل" },
  { id: "expressive", label: "پرشور" },
];

const WARMTH_OPTIONS: Array<{ id: VoiceWarmth; label: string }> = [
  { id: "warm", label: "گرم و صمیمی" },
  { id: "neutral", label: "طبیعی" },
  { id: "crisp", label: "شفاف و رسا" },
];

export function VoiceCustomizationPanel({
  values,
  onChange,
  onResetToProfile,
  hasActiveProfile,
}: VoiceCustomizationPanelProps) {
  const update = <K extends keyof VoiceCustomizationValues>(
    key: K,
    val: VoiceCustomizationValues[K]
  ) => {
    onChange({ ...values, [key]: val });
  };

  return (
    <section
      aria-label="تنظیمات شخصی‌سازی صدا"
      className="portal-card rounded-2xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <h2 className="text-base font-bold text-white">
            تنظیمات شخصی‌سازی صدا
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            بم‌تر، خش‌دارتر، جوون‌تر و لحن احساسی صدا را پیش از تولید تنظیم کنید.
          </p>
        </div>

        {hasActiveProfile && onResetToProfile && (
          <button
            type="button"
            onClick={onResetToProfile}
            className="h-9 px-3 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازنشانی</span>
          </button>
        )}
      </div>

      {/* Pitch Control */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="pitch-slider" className="text-xs font-semibold text-white">
            زیر و بمی صدا (Pitch)
          </label>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{getPitchLabel(values.pitchShift)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-300" dir="ltr">
              {values.pitchShift > 0 ? `+${values.pitchShift}` : values.pitchShift} st
            </span>
          </div>
        </div>
        <input
          id="pitch-slider"
          type="range"
          min={-4}
          max={4}
          step={1}
          value={values.pitchShift}
          onChange={(e) => update("pitchShift", Number(e.target.value))}
          className="w-full accent-emerald-400 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
          <span>بم‌تر (-4)</span>
          <span>طبیعی (0)</span>
          <span>زیرتر (+4)</span>
        </div>
      </div>

      {/* Raspy & Breathiness */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2.5 border-t border-white/10">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="raspy-slider" className="font-semibold text-white">
              خش‌دار بودن صدا
            </label>
            <span className="font-mono text-amber-300 tabular-nums">
              {values.raspyTexture}%
            </span>
          </div>
          <input
            id="raspy-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={values.raspyTexture}
            onChange={(e) => update("raspyTexture", Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <label htmlFor="breath-slider" className="font-semibold text-white">
              نفس‌دار و صمیمی
            </label>
            <span className="font-mono text-cyan-300 tabular-nums">
              {values.breathiness}%
            </span>
          </div>
          <input
            id="breath-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={values.breathiness}
            onChange={(e) => update("breathiness", Number(e.target.value))}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Voice Age Tone */}
      <div className="space-y-2 pt-2.5 border-t border-white/10">
        <span className="block text-xs font-semibold text-white">
          سن و طراوت صدا (جوون‌تر تا پخته)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {VOICE_AGE_OPTIONS.map((age) => {
            const active = values.voiceAge === age.id;
            return (
              <button
                key={age.id}
                type="button"
                onClick={() => update("voiceAge", age.id)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors text-center truncate ${
                  active
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50"
                    : "bg-[#060D17] text-slate-300 border-white/10 hover:text-white"
                }`}
              >
                {age.labelFa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Speed Control */}
      <div className="space-y-1.5 pt-2.5 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="speed-slider" className="text-xs font-semibold text-white">
            سرعت گفتار (Speed)
          </label>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{getSpeedLabel(values.speakingRate)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-300" dir="ltr">
              {values.speakingRate.toFixed(2)}x
            </span>
          </div>
        </div>
        <input
          id="speed-slider"
          type="range"
          min={0.75}
          max={1.35}
          step={0.05}
          value={values.speakingRate}
          onChange={(e) => update("speakingRate", Number(e.target.value))}
          className="w-full accent-emerald-400 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
          <span>آهسته (0.75x)</span>
          <span>متعادل (1.00x)</span>
          <span>سریع (1.35x)</span>
        </div>
      </div>

      {/* Emotional Tone */}
      <div className="space-y-2 pt-2.5 border-t border-white/10">
        <span className="block text-xs font-semibold text-white">
          لحن و حس احساسی (Emotional Tone)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {EMOTION_OPTIONS.map((opt) => {
            const active = values.emotion === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update("emotion", opt.id)}
                className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors text-center whitespace-nowrap truncate ${
                  active
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/50"
                    : "bg-[#060D17] text-slate-300 border-white/10 hover:border-emerald-400/30 hover:text-white"
                }`}
              >
                {opt.labelFa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Intensity & Timbre Warmth */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2.5 border-t border-white/10">
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-300">
            شدت بیان احساس
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#060D17] border border-white/10 rounded-lg">
            {INTENSITY_OPTIONS.map((opt) => {
              const active = values.emotionIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update("emotionIntensity", opt.id)}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-300">
            بافت و گرمای صدا
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#060D17] border border-white/10 rounded-lg">
            {WARMTH_OPTIONS.map((opt) => {
              const active = values.warmth === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update("warmth", opt.id)}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Base Voice Selector */}
      <div className="space-y-1.5 pt-2.5 border-t border-white/10">
        <label htmlFor="base-voice-select" className="block text-xs font-semibold text-slate-300">
          هسته صدای پایه
        </label>
        <select
          id="base-voice-select"
          value={values.baseVoice}
          onChange={(e) => update("baseVoice", e.target.value as BaseVoiceId)}
          className="w-full h-10 px-3 rounded-lg border border-white/10 bg-[#060D17] text-xs text-slate-100 focus:outline-none focus:border-emerald-400/60"
        >
          {BASE_VOICE_OPTIONS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.labelFa} — {v.personaTitleFa}
            </option>
          ))}
        </select>
      </div>

      {/* Custom Style Direction */}
      <div className="space-y-1.5 pt-2.5 border-t border-white/10">
        <label htmlFor="custom-style-note" className="block text-xs font-semibold text-slate-300">
          توضیح دلخواه لحن (اختیاری)
        </label>
        <input
          id="custom-style-note"
          type="text"
          value={values.customStyleNote}
          onChange={(e) => update("customStyleNote", e.target.value)}
          placeholder="مثال: با مکث‌های کوتاه و لحن صمیمی رادیویی بخواند..."
          className="w-full h-10 px-3 rounded-lg border border-white/10 bg-[#060D17] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
        />
      </div>
    </section>
  );
}
