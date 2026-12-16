import { useEffect, useState } from "react";
import { Loader2, Mic, Trash2, Volume2 } from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  MILAD_PORTRAIT_URL,
  PITCH_LABELS,
  SAMPLE_TTS_TEXTS,
} from "../data/presets.ts";
import type {
  GeneratedAudioClip,
  SynthesizeSpeechResponse,
  TtsModelMode,
  VoiceProfile,
} from "../types/voice.ts";
import type { VoiceOverrideConfig } from "./CommandCenterPanel.tsx";
import { SmartToneTextarea } from "./SmartToneTextarea.tsx";
import {
  VoiceCustomizationPanel,
  type VoiceCustomizationValues,
} from "./VoiceCustomizationPanel.tsx";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface SpeechStudioPanelProps {
  profiles: VoiceProfile[];
  activeProfile: VoiceProfile | null;
  onSelectProfile: (id: string) => void;
  onGoToRecorder: () => void;
  onClipGenerated: (clip: GeneratedAudioClip) => Promise<void>;
  externalScript?: string | null;
  externalVoiceOverride?: VoiceOverrideConfig | null;
  onExternalScriptConsumed?: () => void;
}

export function SpeechStudioPanel({
  profiles,
  activeProfile,
  onSelectProfile,
  onGoToRecorder,
  onClipGenerated,
  externalScript,
  externalVoiceOverride,
  onExternalScriptConsumed,
}: SpeechStudioPanelProps) {
  const [text, setText] = useState<string>(SAMPLE_TTS_TEXTS[0].text);
  const [modelMode, setModelMode] = useState<TtsModelMode>("design");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestClip, setLatestClip] = useState<GeneratedAudioClip | null>(null);

  const [customization, setCustomization] = useState<VoiceCustomizationValues>(() => ({
    baseVoice: activeProfile?.baseVoice || "Charon",
    pitchShift: activeProfile?.pitchShift ?? 0,
    speakingRate: activeProfile?.speakingRate ?? 1.0,
    voiceAge: activeProfile?.voiceAge || "adult",
    raspyTexture: activeProfile?.raspyTexture ?? 20,
    breathiness: activeProfile?.breathiness ?? 20,
    emotion: activeProfile?.emotion || "natural",
    emotionIntensity: activeProfile?.emotionIntensity || "balanced",
    warmth: activeProfile?.warmth || "warm",
    customStyleNote: activeProfile?.customStyleNote || "",
  }));

  useEffect(() => {
    if (externalScript || externalVoiceOverride) {
      if (externalScript) {
        setText(externalScript);
      }
      if (externalVoiceOverride) {
        setCustomization((prev) => ({
          ...prev,
          baseVoice: externalVoiceOverride.baseVoice,
          pitchShift: externalVoiceOverride.pitchShift,
          speakingRate: externalVoiceOverride.speakingRate,
          voiceAge: externalVoiceOverride.voiceAge,
          raspyTexture: externalVoiceOverride.raspyTexture,
          breathiness: externalVoiceOverride.breathiness,
          warmth: externalVoiceOverride.warmth,
          emotion: externalVoiceOverride.emotion,
        }));
      }
      onExternalScriptConsumed?.();
    }
  }, [externalScript, externalVoiceOverride, onExternalScriptConsumed]);

  useEffect(() => {
    if (activeProfile) {
      setCustomization({
        baseVoice: activeProfile.baseVoice,
        pitchShift: activeProfile.pitchShift ?? 0,
        speakingRate: activeProfile.speakingRate ?? 1.0,
        voiceAge: activeProfile.voiceAge || "adult",
        raspyTexture: activeProfile.raspyTexture ?? 20,
        breathiness: activeProfile.breathiness ?? 20,
        emotion: activeProfile.emotion || "natural",
        emotionIntensity: activeProfile.emotionIntensity || "balanced",
        warmth: activeProfile.warmth || "warm",
        customStyleNote: activeProfile.customStyleNote || "",
      });
    }
  }, [activeProfile]);

  const resetCustomizationToProfile = () => {
    if (!activeProfile) return;
    setCustomization({
      baseVoice: activeProfile.baseVoice,
      pitchShift: activeProfile.pitchShift ?? 0,
      speakingRate: activeProfile.speakingRate ?? 1.0,
      voiceAge: activeProfile.voiceAge || "adult",
      raspyTexture: activeProfile.raspyTexture ?? 20,
      breathiness: activeProfile.breathiness ?? 20,
      emotion: activeProfile.emotion || "natural",
      emotionIntensity: activeProfile.emotionIntensity || "balanced",
      warmth: activeProfile.warmth || "warm",
      customStyleNote: activeProfile.customStyleNote || "",
    });
  };

  const handleGenerate = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setErrorMsg("لطفاً متنی را برای تبدیل به گفتار بنویسید.");
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);

    const paceCategory =
      customization.speakingRate <= 0.88
        ? "slow"
        : customization.speakingRate >= 1.15
        ? "fast"
        : "moderate";

    try {
      const res = await fetch("/api/voice/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          baseVoice: customization.baseVoice,
          voiceDesignPrompt:
            activeProfile?.voiceDesignPrompt ||
            "Warm, expressive, natural human voice with clear Persian articulation.",
          emotion: customization.emotion,
          emotionIntensity: customization.emotionIntensity,
          pace: paceCategory,
          pitchShift: customization.pitchShift,
          speakingRate: customization.speakingRate,
          warmth: customization.warmth,
          voiceAge: customization.voiceAge,
          raspyTexture: customization.raspyTexture,
          breathiness: customization.breathiness,
          language: "auto",
          modelMode,
          customStyleNote: customization.customStyleNote,
        }),
      });

      const data = (await res.json()) as SynthesizeSpeechResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "خطا در تولید فایل صوتی.");
      }

      const clip: GeneratedAudioClip = {
        id: crypto.randomUUID ? crypto.randomUUID() : `clip_${Date.now()}`,
        createdAt: Date.now(),
        text: trimmed,
        profileId: activeProfile?.id || "custom",
        profileName:
          activeProfile?.name ||
          BASE_VOICE_OPTIONS.find((v) => v.id === customization.baseVoice)?.labelFa ||
          customization.baseVoice,
        baseVoice: customization.baseVoice,
        emotion: customization.emotion,
        pace: paceCategory,
        pitchShift: customization.pitchShift,
        speakingRate: customization.speakingRate,
        modelMode,
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
      };

      setLatestClip(clip);
      await onClipGenerated(clip);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ارتباط با سرور.");
    } finally {
      setIsGenerating(false);
    }
  };

  const activePortrait = activeProfile
    ? activeProfile.avatarDataUrl || MILAD_PORTRAIT_URL
    : BASE_VOICE_OPTIONS.find((v) => v.id === customization.baseVoice)?.portraitUrl ||
      MILAD_PORTRAIT_URL;

  return (
    <div className="space-y-5">
      {/* Active Voice Profile Banner with Seamless Portrait */}
      <div className="portal-card-accent rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={activePortrait}
            alt={activeProfile?.name || customization.baseVoice}
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover portrait-fade-mask shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>صدای فعال استودیو</span>
              {activeProfile && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{PITCH_LABELS[activeProfile.pitch]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-emerald-300">
                    {activeProfile.baseVoice}
                  </span>
                </>
              )}
            </div>
            {activeProfile ? (
              <p className="text-sm font-bold text-white truncate">
                {activeProfile.name}
              </p>
            ) : (
              <p className="text-sm font-semibold text-slate-200">
                صدای پایه:{" "}
                {BASE_VOICE_OPTIONS.find((v) => v.id === customization.baseVoice)
                  ?.labelFa || customization.baseVoice}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {profiles.length > 0 && (
            <select
              aria-label="انتخاب پروفایل صوتی"
              value={activeProfile?.id || ""}
              onChange={(e) => onSelectProfile(e.target.value)}
              className="h-9 px-3 rounded-lg border border-white/15 bg-[#060D17] text-xs font-medium text-slate-100 focus:outline-none focus:border-emerald-400"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onGoToRecorder}
            className="h-9 px-3.5 rounded-lg border border-white/15 bg-white/[0.05] text-xs font-semibold text-white hover:bg-white/[0.1] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5 text-emerald-400" />
            <span>{activeProfile ? "کلون صدای جدید" : "ضبط یا کلون صدای من"}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right (7 cols): Smart Tone Script Editor & Output */}
        <div className="lg:col-span-7 space-y-5">
          <section className="portal-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white">
                  ویرایشگر هوشمند متن و لحن‌های لحظه‌ای
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  هنگام تایپ کلید <code className="text-emerald-300 font-mono">/</code> یا{" "}
                  <code className="text-emerald-300 font-mono">[</code> را بزنید یا هر بخش از متن را انتخاب کنید تا لحن دقیقاً روی همان کلام بنشیند.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {SAMPLE_TTS_TEXTS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => setText(s.text)}
                    className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#060D17] text-xs font-medium text-slate-300 hover:text-white hover:border-emerald-400/40 transition-colors whitespace-nowrap"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </div>

            <SmartToneTextarea
              value={text}
              onChange={setText}
              rows={8}
              placeholder="متن فارسی یا انگلیسی خود را بنویسید... هر زمان خواستید لحن عوض شود / یا [ بزنید یا کلمه/جمله مورد نظر را انتخاب کنید."
            />

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <span className="tabular-nums">
                {text.length.toLocaleString("fa-IR")} / ۴٬۰۰۰ کاراکتر
              </span>
              <button
                type="button"
                onClick={() => setText("")}
                disabled={!text}
                className="text-xs text-slate-400 hover:text-rose-400 disabled:opacity-40 flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>پاک کردن متن</span>
              </button>
            </div>

            {/* Model Engine & Primary Synthesize Button */}
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1 p-1 bg-[#060D17] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => setModelMode("design")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    modelMode === "design"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  طراحی صدای اختصاصی (تگ‌های لحن فعال)
                </button>
                <button
                  type="button"
                  onClick={() => setModelMode("fast")}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    modelMode === "fast"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  خوانش سریع و روان
                </button>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || !text.trim()}
                className="h-11 px-6 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 text-slate-950 text-sm font-extrabold hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 transition-all flex items-center gap-2 whitespace-nowrap shadow-[0_8px_24px_rgba(16,185,129,0.28)]"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال ساخت فایل صوتی...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>ساخت صدا با تنظیمات من</span>
                  </>
                )}
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-200"
              >
                {errorMsg}
              </div>
            )}
          </section>

          {latestClip && (
            <WaveformPlayer
              key={latestClip.id}
              audioSource={latestClip.audioBase64}
              mimeType={latestClip.mimeType}
              title={`خروجی گفتار · ${latestClip.profileName}`}
              subtitle={
                latestClip.text.slice(0, 90) +
                (latestClip.text.length > 90 ? "..." : "")
              }
              downloadFilename={`avasaz-${latestClip.id.slice(0, 8)}.wav`}
              accentVariant="emerald"
              showVisualizerToggle
              showSkipButtons
            />
          )}
        </div>

        {/* Left (5 cols): Voice Customization Settings Panel */}
        <div className="lg:col-span-5">
          <VoiceCustomizationPanel
            values={customization}
            onChange={setCustomization}
            onResetToProfile={resetCustomizationToProfile}
            hasActiveProfile={Boolean(activeProfile)}
          />
        </div>
      </div>
    </div>
  );
}
