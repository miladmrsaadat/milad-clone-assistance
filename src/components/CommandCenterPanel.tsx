import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  AudioLines,
  Check,
  Clapperboard,
  Disc3,
  FolderKanban,
  FolderOpen,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Subtitles,
  Tag,
  Volume2,
  Wind,
  Zap,
} from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  EMOTION_OPTIONS,
  MILAD_PORTRAIT_URL,
  PERSIAN_INLINE_TAGS,
  VOICE_AGE_OPTIONS,
  VOICE_CUSTOMIZATION_PRESETS,
  WARMTH_LABELS,
} from "../data/presets.ts";
import type { StudioProject } from "../types/project.ts";
import type {
  BaseVoiceId,
  EmotionPreset,
  GeneratedAudioClip,
  SynthesizeSpeechResponse,
  VoiceAgeTone,
  VoiceProfile,
  VoiceWarmth,
} from "../types/voice.ts";
import { base64ToBlob } from "../utils/audio.ts";
import { SmartToneTextarea } from "./SmartToneTextarea.tsx";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

export type PortalTab =
  | "dashboard"
  | "suno"
  | "media_studio"
  | "studio"
  | "recorder"
  | "video_text"
  | "audio_editor"
  | "mastering"
  | "library"
  | "drive"
  | "archive"
  | "tags"
  | "settings";

interface CommandCenterPanelProps {
  profiles: VoiceProfile[];
  activeProfile: VoiceProfile | null;
  clips: GeneratedAudioClip[];
  projects?: StudioProject[];
  onSelectProfile: (id: string | null) => void;
  onUpdateProfile: (profile: VoiceProfile) => Promise<void>;
  onNavigate: (tab: PortalTab) => void;
  onOpenNewProjectWizard?: () => void;
  onContinueProject?: (project: StudioProject) => void;
  onClipGenerated: (clip: GeneratedAudioClip) => Promise<void>;
  onUseScriptInStudio: (
    script: string,
    override?: VoiceOverrideConfig
  ) => void;
}

export interface VoiceOverrideConfig {
  baseVoice: BaseVoiceId;
  pitchShift: number;
  speakingRate: number;
  voiceAge: VoiceAgeTone;
  raspyTexture: number;
  breathiness: number;
  warmth: VoiceWarmth;
  emotion: EmotionPreset;
}

const QUICK_EMOTIONS: Array<{ id: EmotionPreset; label: string }> = [
  { id: "natural", label: "طبیعی" },
  { id: "warm_story", label: "قصه‌گو" },
  { id: "news", label: "خبری" },
  { id: "energetic", label: "پرانرژی" },
];

export function CommandCenterPanel({
  profiles,
  activeProfile,
  clips,
  projects = [],
  onSelectProfile,
  onUpdateProfile,
  onNavigate,
  onOpenNewProjectWizard,
  onContinueProject,
  onClipGenerated,
  onUseScriptInStudio,
}: CommandCenterPanelProps) {
  // Selected voice target can be either a cloned profile ID (`profile:<id>`) or a base persona (`base:<BaseVoiceId>`)
  const [selectedTargetKey, setSelectedTargetKey] = useState<string>(() =>
    activeProfile ? `profile:${activeProfile.id}` : "base:Charon"
  );

  useEffect(() => {
    if (activeProfile) {
      setSelectedTargetKey(`profile:${activeProfile.id}`);
    }
  }, [activeProfile?.id]);

  const selectedClonedProfile = useMemo(() => {
    if (!selectedTargetKey.startsWith("profile:")) return null;
    const id = selectedTargetKey.slice("profile:".length);
    return profiles.find((p) => p.id === id) || null;
  }, [selectedTargetKey, profiles]);

  const selectedBaseVoiceOption = useMemo(() => {
    if (selectedClonedProfile) {
      return (
        BASE_VOICE_OPTIONS.find((v) => v.id === selectedClonedProfile.baseVoice) ||
        BASE_VOICE_OPTIONS[0]
      );
    }
    const baseId = selectedTargetKey.startsWith("base:")
      ? (selectedTargetKey.slice("base:".length) as BaseVoiceId)
      : "Charon";
    return (
      BASE_VOICE_OPTIONS.find((v) => v.id === baseId) || BASE_VOICE_OPTIONS[0]
    );
  }, [selectedTargetKey, selectedClonedProfile]);

  // Per-voice acoustic customization state
  const [customConfig, setCustomConfig] = useState<VoiceOverrideConfig>(() => ({
    baseVoice: activeProfile?.baseVoice || "Charon",
    pitchShift: activeProfile?.pitchShift ?? -2,
    speakingRate: activeProfile?.speakingRate ?? 1.0,
    voiceAge: activeProfile?.voiceAge || "mature",
    raspyTexture: activeProfile?.raspyTexture ?? 28,
    breathiness: activeProfile?.breathiness ?? 20,
    warmth: activeProfile?.warmth || "warm",
    emotion: activeProfile?.emotion || "natural",
  }));

  useEffect(() => {
    if (selectedClonedProfile) {
      setCustomConfig({
        baseVoice: selectedClonedProfile.baseVoice,
        pitchShift: selectedClonedProfile.pitchShift ?? 0,
        speakingRate: selectedClonedProfile.speakingRate ?? 1.0,
        voiceAge: selectedClonedProfile.voiceAge || "adult",
        raspyTexture: selectedClonedProfile.raspyTexture ?? 20,
        breathiness: selectedClonedProfile.breathiness ?? 20,
        warmth: selectedClonedProfile.warmth || "warm",
        emotion: selectedClonedProfile.emotion || "natural",
      });
    } else {
      setCustomConfig({
        baseVoice: selectedBaseVoiceOption.id,
        pitchShift: selectedBaseVoiceOption.defaultPitch,
        speakingRate: 1.0,
        voiceAge: selectedBaseVoiceOption.defaultAge,
        raspyTexture: selectedBaseVoiceOption.defaultRaspy,
        breathiness: 20,
        warmth: "warm",
        emotion: "natural",
      });
    }
  }, [selectedTargetKey, selectedClonedProfile, selectedBaseVoiceOption]);

  // Sample Preview Audio Playback (with in-memory cache so re-playing is instant)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const [playingSampleKey, setPlayingSampleKey] = useState<string | null>(null);
  const [loadingSampleKey, setLoadingSampleKey] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [savedProfileBadge, setSavedProfileBadge] = useState(false);

  // Quick TTS Panel state
  const [quickText, setQuickText] = useState(
    "[خوشحال] سلام! امروز می‌خواهم یک پیام کوتاه را با صدای اختصاصی و لحن طبیعی بسازم."
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickClip, setQuickClip] = useState<GeneratedAudioClip | null>(null);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      previewCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPlayingSampleKey(null);
  };

  const playVoiceSample = async (
    targetKey: string,
    useCurrentCustomization = false
  ) => {
    setSampleError(null);
    if (playingSampleKey === targetKey) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();

    const isProfile = targetKey.startsWith("profile:");
    const prof = isProfile
      ? profiles.find((p) => p.id === targetKey.slice("profile:".length)) || null
      : null;
    const baseOpt = prof
      ? BASE_VOICE_OPTIONS.find((b) => b.id === prof.baseVoice) || BASE_VOICE_OPTIONS[0]
      : BASE_VOICE_OPTIONS.find(
          (b) => b.id === targetKey.slice("base:".length)
        ) || BASE_VOICE_OPTIONS[0];

    const cfg = useCurrentCustomization
      ? customConfig
      : prof
      ? {
          baseVoice: prof.baseVoice,
          pitchShift: prof.pitchShift ?? 0,
          speakingRate: prof.speakingRate ?? 1.0,
          voiceAge: prof.voiceAge || "adult",
          raspyTexture: prof.raspyTexture ?? 20,
          breathiness: prof.breathiness ?? 20,
          warmth: prof.warmth || "warm",
          emotion: prof.emotion || "natural",
        }
      : {
          baseVoice: baseOpt.id,
          pitchShift: baseOpt.defaultPitch,
          speakingRate: 1.0,
          voiceAge: baseOpt.defaultAge,
          raspyTexture: baseOpt.defaultRaspy,
          breathiness: 20,
          warmth: "warm" as VoiceWarmth,
          emotion: "natural" as EmotionPreset,
        };

    const cacheKey = `${targetKey}|${cfg.pitchShift}|${cfg.raspyTexture}|${cfg.voiceAge}|${cfg.breathiness}|${cfg.speakingRate}|${cfg.warmth}|${cfg.emotion}`;
    const cachedUrl = previewCacheRef.current.get(cacheKey);
    if (cachedUrl) {
      const audio = new Audio(cachedUrl);
      previewAudioRef.current = audio;
      setPlayingSampleKey(targetKey);
      audio.onended = () => setPlayingSampleKey(null);
      audio.onerror = () => setPlayingSampleKey(null);
      await audio.play().catch(() => setPlayingSampleKey(null));
      return;
    }

    setLoadingSampleKey(targetKey);
    try {
      const sampleScript = prof
        ? `سلام میلاد جان، من ${prof.name} هستم. این نمونه صدای کلون‌شده و تنظیم‌شده شما برای استودیوی آواساز است.`
        : baseOpt.sampleSentenceFa;

      const paceCategory =
        cfg.speakingRate <= 0.88
          ? "slow"
          : cfg.speakingRate >= 1.15
          ? "fast"
          : "moderate";

      const res = await fetch("/api/voice/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleScript,
          baseVoice: cfg.baseVoice,
          voiceDesignPrompt:
            prof?.voiceDesignPrompt ||
            `${baseOpt.personaTitleFa}. ${baseOpt.characterFa}. Clear natural Persian studio articulation.`,
          emotion: cfg.emotion,
          emotionIntensity: prof?.emotionIntensity || "balanced",
          pace: paceCategory,
          pitchShift: cfg.pitchShift,
          speakingRate: cfg.speakingRate,
          warmth: cfg.warmth,
          voiceAge: cfg.voiceAge,
          raspyTexture: cfg.raspyTexture,
          breathiness: cfg.breathiness,
          language: "fa-IR",
          modelMode: "design",
        }),
      });

      const data = (await res.json()) as SynthesizeSpeechResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "خطا در پخش نمونه صدا.");
      }

      const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);
      previewCacheRef.current.set(cacheKey, url);

      const audio = new Audio(url);
      previewAudioRef.current = audio;
      setPlayingSampleKey(targetKey);
      audio.onended = () => setPlayingSampleKey(null);
      audio.onerror = () => setPlayingSampleKey(null);
      await audio.play();
    } catch (err) {
      setSampleError(
        err instanceof Error ? err.message : "خطا در دریافت نمونه صوتی."
      );
      setPlayingSampleKey(null);
    } finally {
      setLoadingSampleKey(null);
    }
  };

  const handleSelectPersona = (key: string) => {
    setSelectedTargetKey(key);
    setSavedProfileBadge(false);
    if (key.startsWith("profile:")) {
      onSelectProfile(key.slice("profile:".length));
    } else {
      onSelectProfile(null);
    }
  };

  const handleSaveCustomToProfile = async () => {
    if (!selectedClonedProfile) return;
    const paceCategory =
      customConfig.speakingRate <= 0.88
        ? "slow"
        : customConfig.speakingRate >= 1.15
        ? "fast"
        : "moderate";
    await onUpdateProfile({
      ...selectedClonedProfile,
      pitchShift: customConfig.pitchShift,
      speakingRate: customConfig.speakingRate,
      voiceAge: customConfig.voiceAge,
      raspyTexture: customConfig.raspyTexture,
      breathiness: customConfig.breathiness,
      warmth: customConfig.warmth,
      emotion: customConfig.emotion,
      pace: paceCategory,
    });
    setSavedProfileBadge(true);
    setTimeout(() => setSavedProfileBadge(false), 2000);
  };

  const handleQuickGenerate = async () => {
    const trimmed = quickText.trim();
    if (!trimmed) {
      setQuickError("لطفاً متنی برای تبدیل سریع به گفتار بنویسید.");
      return;
    }

    setIsGenerating(true);
    setQuickError(null);

    const paceCategory =
      customConfig.speakingRate <= 0.88
        ? "slow"
        : customConfig.speakingRate >= 1.15
        ? "fast"
        : "moderate";

    try {
      const res = await fetch("/api/voice/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          baseVoice: customConfig.baseVoice,
          voiceDesignPrompt:
            selectedClonedProfile?.voiceDesignPrompt ||
            `${selectedBaseVoiceOption.personaTitleFa}. ${selectedBaseVoiceOption.characterFa}. Natural Persian studio articulation.`,
          emotion: customConfig.emotion,
          emotionIntensity: selectedClonedProfile?.emotionIntensity || "balanced",
          pace: paceCategory,
          pitchShift: customConfig.pitchShift,
          speakingRate: customConfig.speakingRate,
          warmth: customConfig.warmth,
          voiceAge: customConfig.voiceAge,
          raspyTexture: customConfig.raspyTexture,
          breathiness: customConfig.breathiness,
          language: "auto",
          modelMode: "design",
          customStyleNote: selectedClonedProfile?.customStyleNote || "",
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
        profileId: selectedClonedProfile?.id || `base_${customConfig.baseVoice}`,
        profileName:
          selectedClonedProfile?.name || selectedBaseVoiceOption.labelFa,
        baseVoice: customConfig.baseVoice,
        emotion: customConfig.emotion,
        pace: paceCategory,
        pitchShift: customConfig.pitchShift,
        speakingRate: customConfig.speakingRate,
        modelMode: "design",
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
      };

      setQuickClip(clip);
      await onClipGenerated(clip);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : "خطا در ارتباط با سرور.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Core centerpiece portrait (Milad's cloned voice or selected persona)
  const centerpiecePortrait = selectedClonedProfile
    ? selectedClonedProfile.avatarDataUrl || MILAD_PORTRAIT_URL
    : selectedBaseVoiceOption.portraitUrl;

  const centerpieceTitle = selectedClonedProfile
    ? selectedClonedProfile.name
    : selectedBaseVoiceOption.labelFa.split(" (")[0];

  const centerpieceSubtitle = selectedClonedProfile
    ? `صدای کلون‌شده اختصاصی · ${selectedBaseVoiceOption.labelFa.split(" (")[0]}`
    : selectedBaseVoiceOption.personaTitleFa;

  // Analytics 1: Emotion distribution donut
  const emotionDistribution = useMemo(() => {
    const palette = ["#10B981", "#06B6D4", "#F59E0B", "#38BDF8"];
    const counts = new Map<string, number>();
    clips.forEach((c) => {
      counts.set(c.emotion, (counts.get(c.emotion) || 0) + 1);
    });

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([emotionId, count], idx) => ({
        id: emotionId,
        label:
          EMOTION_OPTIONS.find((e) => e.id === emotionId)?.labelFa.split(" و ")[0] ||
          emotionId,
        count,
        pct: clips.length > 0 ? Math.round((count / clips.length) * 100) : 0,
        color: palette[idx % palette.length],
      }));
  }, [clips]);

  // Analytics 2: 7-Day Activity & Characters Area Spline
  const weeklyActivity = useMemo(() => {
    const days: Array<{ label: string; count: number; chars: number }> = [];
    const now = new Date();
    const weekdayFmt = new Intl.DateTimeFormat("fa-IR", { weekday: "short" });

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const startMs = d.getTime();
      const endMs = startMs + 86_400_000;

      const dayClips = clips.filter(
        (c) => c.createdAt >= startMs && c.createdAt < endMs
      );
      days.push({
        label: weekdayFmt.format(d),
        count: dayClips.length,
        chars: dayClips.reduce((acc, c) => acc + c.text.length, 0),
      });
    }
    return days;
  }, [clips]);

  const maxWeeklyCount = Math.max(1, ...weeklyActivity.map((d) => d.count));
  const maxWeeklyChars = Math.max(120, ...weeklyActivity.map((d) => d.chars));

  // Build glowing spline SVG path for 7-day character/production trend
  const splinePaths = useMemo(() => {
    const w = 260;
    const h = 84;
    const padX = 12;
    const padY = 12;
    const pts = weeklyActivity.map((d, i) => {
      const x = padX + (i * (w - padX * 2)) / Math.max(1, weeklyActivity.length - 1);
      const ratio = d.chars > 0 ? d.chars / maxWeeklyChars : d.count > 0 ? 0.35 : 0.06;
      const y = h - padY - ratio * (h - padY * 2);
      return { x, y, label: d.label, chars: d.chars, count: d.count };
    });

    if (pts.length === 0) return { line: "", area: "", pts: [] };
    let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      line += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(
        1
      )}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(
      1
    )} ${h} Z`;
    return { line, area, pts };
  }, [weeklyActivity, maxWeeklyChars]);

  // Analytics 3: Active Voice Acoustic Calibration Bars
  const acousticBars = useMemo(() => {
    const pitchNorm = Math.round(((customConfig.pitchShift + 4) / 8) * 100);
    const speedNorm = Math.round(((customConfig.speakingRate - 0.75) / 0.6) * 100);
    const raspyNorm = Math.max(8, customConfig.raspyTexture);
    const breathNorm = Math.max(8, customConfig.breathiness);

    return [
      {
        label: "عمق و زیر و بمی",
        valueText: `${customConfig.pitchShift > 0 ? "+" : ""}${customConfig.pitchShift} st`,
        pct: Math.max(12, Math.min(100, pitchNorm)),
        color: "from-emerald-500 to-teal-400",
      },
      {
        label: "بافت خش‌دار و رادیویی",
        valueText: `${customConfig.raspyTexture}%`,
        pct: raspyNorm,
        color: "from-amber-500 to-yellow-400",
      },
      {
        label: "نفس‌دار و صمیمی",
        valueText: `${customConfig.breathiness}%`,
        pct: breathNorm,
        color: "from-cyan-500 to-sky-400",
      },
      {
        label: "سرعت و ریتم اجرا",
        valueText: `${customConfig.speakingRate.toFixed(2)}x`,
        pct: Math.max(12, Math.min(100, speedNorm)),
        color: "from-emerald-400 to-cyan-400",
      },
    ];
  }, [customConfig]);

  const moduleCards: Array<{
    title: string;
    subtitle: string;
    stat: string;
    tab: PortalTab;
    icon: typeof AudioLines;
    accent: string;
  }> = [
    {
      title: "ساخت آهنگ با Suno",
      subtitle: "مهندسی سبک و ساختار v6/v6.1",
      stat: `${projects.filter((p) => p.category === "suno_music").length.toLocaleString("fa-IR")} پروژه`,
      tab: "suno",
      icon: Disc3,
      accent: "text-amber-400 border-amber-500/30 bg-amber-500/12",
    },
    {
      title: "کاور و استوری‌بورد ۸ فریم",
      subtitle: "تیتراژ فارسی + میکس ۴ ویدئو",
      stat: "۶۰ث پیوسته",
      tab: "media_studio",
      icon: Clapperboard,
      accent: "text-amber-300 border-amber-400/30 bg-amber-500/12",
    },
    {
      title: "استودیو گفتار و دکلمه",
      subtitle: "کلون صدا و تگ‌های لحن",
      stat: `${profiles.length.toLocaleString("fa-IR")} کلون فعال`,
      tab: "studio",
      icon: AudioLines,
      accent: "text-emerald-400 border-emerald-500/30 bg-emerald-500/12",
    },
    {
      title: "متن و زیرنویس SRT ویدئو",
      subtitle: "رونویسی گوینده + ساخت هوک",
      stat: "SRT آماده",
      tab: "video_text",
      icon: Subtitles,
      accent: "text-cyan-400 border-cyan-500/30 bg-cyan-500/12",
    },
    {
      title: "دوبله و تایم‌لاین صدا",
      subtitle: "برش، فید، مکث و سینک ویدئو",
      stat: "WAV تایم‌لاین",
      tab: "audio_editor",
      icon: Scissors,
      accent: "text-sky-400 border-sky-500/30 bg-sky-500/12",
    },
    {
      title: "مسترینگ و تصفیه ویس",
      subtitle: "حذف باد، ماشین و مستر موزیک",
      stat: "۲۴dB فیلتر",
      tab: "mastering",
      icon: Wind,
      accent: "text-teal-400 border-teal-500/30 bg-teal-500/12",
    },
  ];

  // Donut SVG math
  const donutRadius = 38;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;

  return (
    <div className="space-y-5">
      {/* Row 0: Home Shortcuts & New Project Action Strip */}
      <section className="portal-card-gold rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onOpenNewProjectWizard && (
            <button
              type="button"
              onClick={onOpenNewProjectWizard}
              className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center gap-1.5 shadow-[0_6px_18px_rgba(245,158,11,0.3)] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>پروژهٔ جدید</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate("suno")}
            className="h-10 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Disc3 className="w-4 h-4" />
            <span>ساخت آهنگ با Suno</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("recorder")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-100 text-xs font-semibold hover:bg-white/[0.1] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-amber-300" />
            <span>کلون صدا و دکلمه</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("video_text")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-100 text-xs font-semibold hover:bg-white/[0.1] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Subtitles className="w-4 h-4 text-cyan-400" />
            <span>متن و زیرنویس ویدئو</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("library")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-100 text-xs font-semibold hover:bg-white/[0.1] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderKanban className="w-4 h-4 text-emerald-300" />
            <span>پروژه‌های اخیر ({projects.length.toLocaleString("fa-IR")})</span>
          </button>
        </div>

        {projects.length > 0 && onContinueProject && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] text-slate-400">ادامه سریع:</span>
            {projects.slice(0, 2).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onContinueProject(p)}
                className="h-8 px-3 rounded-lg bg-[#060D17] border border-white/15 text-[11px] font-bold text-white hover:border-amber-400/50 flex items-center gap-2 whitespace-nowrap"
              >
                <span className="truncate max-w-[130px]">{p.title}</span>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {p.progressPercent}%
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Row 1: Acoustic Command Center (7 cols) + Quick Synthesis Command (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Central Voice Command Hub (7 cols) */}
        <section className="lg:col-span-7 portal-card-accent rounded-2xl p-5 flex flex-col justify-between gap-5 relative overflow-hidden">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-white">
                مرکز فرماندهی آکوستیک و چهره‌های صدا
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                روی هر چهره کلیک کنید، نمونه صدا را بشنوید و زیر همان صدا را دقیقاً بم‌تر، خش‌دارتر یا جوون‌تر تنظیم کنید.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("recorder")}
              className="h-9 px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold hover:bg-amber-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>کلون صدای میلاد</span>
            </button>
          </div>

          {/* Centerpiece Acoustic Core with Seamless Faded Portrait + Aura */}
          <div className="relative rounded-2xl border border-emerald-500/20 bg-[#050C15]/80 p-4 overflow-hidden">
            {/* Ambient radial spotlight behind centerpiece portrait */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle at 50% 42%, rgba(16,185,129,0.22) 0%, rgba(6,182,212,0.08) 42%, transparent 72%)",
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col sm:flex-row items-center gap-5">
              {/* Seamless Faded Centerpiece Portrait */}
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <div
                  className={`absolute inset-1 rounded-full border border-emerald-400/35 ${
                    playingSampleKey === selectedTargetKey
                      ? "command-speak-wave border-amber-400/70"
                      : "command-pulse-ring"
                  }`}
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-3 rounded-full border border-cyan-400/25"
                  aria-hidden="true"
                />
                <img
                  src={centerpiecePortrait}
                  alt={centerpieceTitle}
                  referrerPolicy="no-referrer"
                  className="w-32 h-32 object-cover rounded-full portrait-fade-mask select-none"
                />
                <button
                  type="button"
                  onClick={() => void playVoiceSample(selectedTargetKey, true)}
                  disabled={loadingSampleKey === selectedTargetKey}
                  aria-label="پخش نمونه صدای انتخاب‌شده با تنظیمات فعلی"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-8 px-3 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-extrabold shadow-[0_6px_20px_rgba(16,185,129,0.45)] hover:bg-emerald-400 transition-all flex items-center gap-1 whitespace-nowrap"
                >
                  {loadingSampleKey === selectedTargetKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : playingSampleKey === selectedTargetKey ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {playingSampleKey === selectedTargetKey ? "توقف" : "شنیدن صدا"}
                  </span>
                </button>
              </div>

              {/* Active Voice Metadata & Quick Telemetry */}
              <div className="flex-1 min-w-0 text-center sm:text-right space-y-2">
                <div className="text-xs font-semibold text-emerald-300">
                  {centerpieceSubtitle}
                </div>
                <div className="text-xl font-extrabold text-white truncate">
                  {centerpieceTitle}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs text-slate-300">
                  <span>
                    زیر و بمی:{" "}
                    <strong className="font-mono text-emerald-300" dir="ltr">
                      {customConfig.pitchShift > 0
                        ? `+${customConfig.pitchShift}`
                        : customConfig.pitchShift}{" "}
                      st
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    خش‌دار:{" "}
                    <strong className="font-mono text-amber-300">
                      {customConfig.raspyTexture}%
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    سن صدا:{" "}
                    <strong className="text-cyan-300">
                      {VOICE_AGE_OPTIONS.find((a) => a.id === customConfig.voiceAge)
                        ?.labelFa || "میانسال"}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    سرعت:{" "}
                    <strong className="font-mono text-white" dir="ltr">
                      {customConfig.speakingRate.toFixed(2)}x
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Seamless Portrait Voice Roster (Cloned Voices + 5 Base Personas) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">
                صداهای مرکز فرماندهی (پخش نمونه و انتخاب)
              </span>
              <span className="text-[11px] text-slate-400">
                {profiles.length > 0
                  ? `${profiles.length.toLocaleString("fa-IR")} صدای کلون‌شده + ۵ هسته آکوستیک`
                  : "۵ هسته آکوستیک آماده (صدای خودتان را کلون کنید)"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {/* Cloned User Voice Cards (e.g., Milad's cloned voice with Milad's face!) */}
              {profiles.map((prof) => {
                const key = `profile:${prof.id}`;
                const isSelected = selectedTargetKey === key;
                const isPlaying = playingSampleKey === key;
                const isLoading = loadingSampleKey === key;
                return (
                  <div
                    key={key}
                    className={`group relative rounded-2xl p-2.5 transition-all duration-150 flex flex-col items-center text-center ${
                      isSelected
                        ? "bg-gradient-to-b from-amber-500/18 via-[#0B1B28] to-[#060E18] border border-amber-400/60 shadow-[0_0_24px_rgba(245,158,11,0.22)]"
                        : "bg-[#07101C]/80 border border-white/10 hover:border-amber-400/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPersona(key)}
                      className="w-full flex flex-col items-center text-center focus:outline-none"
                    >
                      <div className="relative w-16 h-16 mb-1.5">
                        {isPlaying && (
                          <span
                            className="absolute -inset-1 rounded-full border border-amber-400 command-speak-wave"
                            aria-hidden="true"
                          />
                        )}
                        <img
                          src={prof.avatarDataUrl || MILAD_PORTRAIT_URL}
                          alt={prof.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 object-cover rounded-full portrait-fade-mask"
                        />
                      </div>
                      <span className="text-xs font-extrabold text-amber-200 truncate w-full">
                        {prof.name}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate w-full mt-0.5">
                        کلون اختصاصی · {prof.baseVoice}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void playVoiceSample(key, isSelected)}
                      disabled={isLoading}
                      className={`mt-2 w-full h-7 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                        isPlaying
                          ? "bg-amber-400 text-slate-950"
                          : "bg-white/[0.06] text-amber-200 hover:bg-amber-500/20"
                      }`}
                    >
                      {isLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>{isPlaying ? "توقف" : "نمونه صدا"}</span>
                    </button>
                  </div>
                );
              })}

              {/* 5 Base Voice Persona Cards with Seamless Faded Portraits */}
              {BASE_VOICE_OPTIONS.map((voice) => {
                const key = `base:${voice.id}`;
                const isSelected = selectedTargetKey === key;
                const isPlaying = playingSampleKey === key;
                const isLoading = loadingSampleKey === key;

                return (
                  <div
                    key={voice.id}
                    className={`group relative rounded-2xl p-2.5 transition-all duration-150 flex flex-col items-center text-center ${
                      isSelected
                        ? "bg-gradient-to-b from-emerald-500/18 via-[#0B1E28] to-[#060E18] border border-emerald-400/60 shadow-[0_0_24px_rgba(16,185,129,0.22)]"
                        : "bg-[#07101C]/80 border border-white/10 hover:border-emerald-400/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPersona(key)}
                      className="w-full flex flex-col items-center text-center focus:outline-none"
                    >
                      <div className="relative w-16 h-16 mb-1.5">
                        {isPlaying && (
                          <span
                            className="absolute -inset-1 rounded-full border border-emerald-400 command-speak-wave"
                            aria-hidden="true"
                          />
                        )}
                        <img
                          src={voice.portraitUrl}
                          alt={voice.personaTitleFa}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 object-cover rounded-full portrait-fade-mask"
                        />
                      </div>
                      <span className="text-xs font-bold text-white truncate w-full">
                        {voice.labelFa.split(" (")[0]}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate w-full mt-0.5">
                        {voice.personaTitleFa}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void playVoiceSample(key, isSelected)}
                      disabled={isLoading}
                      className={`mt-2 w-full h-7 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                        isPlaying
                          ? "bg-emerald-400 text-slate-950"
                          : "bg-white/[0.06] text-slate-200 hover:bg-emerald-500/20 hover:text-emerald-300"
                      }`}
                    >
                      {isLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>{isPlaying ? "توقف" : "نمونه صدا"}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {sampleError && (
              <div
                role="alert"
                className="p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
              >
                {sampleError}
              </div>
            )}
          </div>

          {/* Inline Deep Voice Customization Dock directly under the Command Voices */}
          <div className="portal-subsurface rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  شخصی‌سازی دقیق صدای «{centerpieceTitle}»
                </span>
              </div>

              {/* Quick Acoustic Action Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {VOICE_CUSTOMIZATION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setCustomConfig((prev) => ({
                        ...prev,
                        pitchShift: preset.pitchShift,
                        raspyTexture: preset.raspyTexture,
                        breathiness: preset.breathiness,
                        speakingRate: preset.speakingRate,
                        voiceAge: preset.voiceAge,
                        warmth: preset.warmth,
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#0A1624] border border-white/10 text-[11px] font-medium text-slate-200 hover:border-emerald-400/50 hover:text-emerald-300 transition-colors whitespace-nowrap"
                  >
                    {preset.labelFa}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Precision Acoustic Sliders + Age / Warmth */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Pitch: بم‌تر تا زیرتر */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200 font-semibold">بم‌تر / زیرتر (Pitch)</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {customConfig.pitchShift > 0
                      ? `+${customConfig.pitchShift}`
                      : customConfig.pitchShift}{" "}
                    st
                  </span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={4}
                  step={1}
                  value={customConfig.pitchShift}
                  onChange={(e) =>
                    setCustomConfig({
                      ...customConfig,
                      pitchShift: Number(e.target.value),
                    })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>خیلی بم</span>
                  <span>طبیعی</span>
                  <span>زیرتر</span>
                </div>
              </div>

              {/* Raspy Texture: صاف تا خش‌دار */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200 font-semibold">خش‌دار و سینمایی (Raspy)</span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {customConfig.raspyTexture}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={customConfig.raspyTexture}
                  onChange={(e) =>
                    setCustomConfig({
                      ...customConfig,
                      raspyTexture: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>صاف و نرم</span>
                  <span>نیمه‌خش</span>
                  <span>بسیار خش‌دار</span>
                </div>
              </div>

              {/* Breathiness: شفاف تا نفس‌دار */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200 font-semibold">نفس‌دار و صمیمی (Breath)</span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {customConfig.breathiness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={customConfig.breathiness}
                  onChange={(e) =>
                    setCustomConfig({
                      ...customConfig,
                      breathiness: Number(e.target.value),
                    })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>قاطع و بدون هوا</span>
                  <span>متعادل</span>
                  <span>زمزمه و نفس‌دار</span>
                </div>
              </div>

              {/* Speaking Rate */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-200 font-semibold">سرعت گفتار (Speed)</span>
                  <span className="font-mono text-emerald-300 tabular-nums" dir="ltr">
                    {customConfig.speakingRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={customConfig.speakingRate}
                  onChange={(e) =>
                    setCustomConfig({
                      ...customConfig,
                      speakingRate: Number(e.target.value),
                    })
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>آهسته</span>
                  <span>طبیعی</span>
                  <span>سریع</span>
                </div>
              </div>
            </div>

            {/* Age Tone & Warmth Segmented Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-300">
                  سن و طراوت صدا (جوون‌تر تا پخته)
                </span>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#040911] border border-white/10">
                  {VOICE_AGE_OPTIONS.map((age) => (
                    <button
                      key={age.id}
                      type="button"
                      onClick={() =>
                        setCustomConfig({ ...customConfig, voiceAge: age.id })
                      }
                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-colors truncate ${
                        customConfig.voiceAge === age.id
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {age.labelFa.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-300">
                  بافت و گرمای طنین
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#040911] border border-white/10">
                  {(["warm", "neutral", "crisp"] as VoiceWarmth[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setCustomConfig({ ...customConfig, warmth: w })}
                      className={`py-1 px-2 rounded-md text-[10px] font-semibold transition-colors ${
                        customConfig.warmth === w
                          ? "bg-amber-500/20 text-amber-300"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {WARMTH_LABELS[w]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Bar under Customization */}
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void playVoiceSample(selectedTargetKey, true)}
                  disabled={loadingSampleKey === selectedTargetKey}
                  className="h-9 px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {loadingSampleKey === selectedTargetKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>تست و شنیدن با تنظیمات جدید</span>
                </button>

                {selectedClonedProfile && (
                  <button
                    type="button"
                    onClick={handleSaveCustomToProfile}
                    className="h-9 px-3.5 rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-200 text-xs font-bold hover:bg-amber-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {savedProfileBadge ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>ذخیره شد</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>ذخیره روی پروفایل</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setCustomConfig({
                      baseVoice: selectedBaseVoiceOption.id,
                      pitchShift: selectedBaseVoiceOption.defaultPitch,
                      speakingRate: 1.0,
                      voiceAge: selectedBaseVoiceOption.defaultAge,
                      raspyTexture: selectedBaseVoiceOption.defaultRaspy,
                      breathiness: 20,
                      warmth: "warm",
                      emotion: "natural",
                    })
                  }
                  className="h-9 px-3 rounded-xl border border-white/10 bg-white/[0.04] text-xs text-slate-300 hover:text-white transition-colors flex items-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازنشانی</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onUseScriptInStudio(quickText, customConfig)}
                className="h-9 px-3.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 text-xs font-bold hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
              >
                ورود به استودیو با این صدا
              </button>
            </div>
          </div>
        </section>

        {/* Quick Text-to-Speech Command Panel (5 cols) */}
        <section className="lg:col-span-5 portal-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-400">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">تبدیل سریع گفتار</h2>
                  <p className="text-[11px] text-slate-400">
                    متن بنویسید، با <code className="text-emerald-300 font-mono">/</code> لحن انتخاب کنید و بشنوید
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUseScriptInStudio(quickText, customConfig)}
                className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold whitespace-nowrap"
              >
                باز کردن در ویرایشگر
              </button>
            </div>

            {/* Emotion Segmented Control */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
              {QUICK_EMOTIONS.map((item) => {
                const active = customConfig.emotion === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setCustomConfig({ ...customConfig, emotion: item.id })
                    }
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                        : "text-slate-400 hover:text-slate-200 border border-transparent"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Smart Inline Tone Editor */}
            <SmartToneTextarea
              value={quickText}
              onChange={setQuickText}
              rows={5}
              compact
              placeholder="متن خود را بنویسید... با تایپ / یا [ فهرست تمام لحن‌ها باز می‌شود یا هر کلمه‌ای را انتخاب کنید."
            />
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleQuickGenerate}
              disabled={isGenerating || !quickText.trim()}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 text-slate-950 text-sm font-extrabold hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(16,185,129,0.28)]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال تولید صدا...</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>تولید و پخش فوری با صدای «{centerpieceTitle}»</span>
                </>
              )}
            </button>

            {quickError && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
              >
                {quickError}
              </div>
            )}

            {quickClip && (
              <WaveformPlayer
                audioSource={quickClip.audioBase64}
                mimeType={quickClip.mimeType}
                downloadFilename={`avasaz-quick-${quickClip.id.slice(0, 6)}.wav`}
                compact
              />
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Portal Modules Action Strip (6 Cards matching Milad Portal) */}
      <section aria-label="ماژول‌های پورتال آواساز">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {moduleCards.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.title}
                type="button"
                onClick={() => onNavigate(mod.tab)}
                className="portal-card rounded-2xl p-4 text-right hover:border-emerald-400/45 hover:-translate-y-0.5 transition-all duration-150 flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${mod.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-400 tabular-nums truncate">
                    {mod.stat}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors truncate">
                    {mod.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {mod.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Row 3: 4 Modern Animated Charts (matching bottom analytics of Milad Portal) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5">
        {/* 1. Glowing Radial Donut Chart: Emotion Distribution */}
        <section className="xl:col-span-3 portal-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">توزیع لحن تولیدات</h2>
            <span className="text-xs text-emerald-300 tabular-nums">
              {clips.length.toLocaleString("fa-IR")} فایل
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <defs>
                  <filter id="donutGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r={donutRadius}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeWidth="10"
                />
                {emotionDistribution.map((seg) => {
                  const dashLen = (seg.pct / 100) * donutCircumference;
                  const offset = -runningOffset;
                  runningOffset += dashLen;
                  return (
                    <circle
                      key={seg.id}
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="10"
                      strokeDasharray={`${dashLen} ${donutCircumference}`}
                      strokeDashoffset={offset}
                      strokeLinecap="round"
                      filter="url(#donutGlow)"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-extrabold text-white tabular-nums">
                  {clips.length.toLocaleString("fa-IR")}
                </span>
                <span className="text-[10px] text-slate-400">خروجی</span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              {emotionDistribution.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  پس از ساخت اولین فایل، سهم هر لحن با نمودار درخشان نمایش داده می‌شود.
                </p>
              ) : (
                emotionDistribution.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-slate-300 truncate">{seg.label}</span>
                    </div>
                    <span className="font-mono text-slate-300 tabular-nums shrink-0">
                      {seg.pct}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* 2. Glowing Area Spline Chart (matching green curve chart in Milad Command) */}
        <section className="xl:col-span-3 portal-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">روند حجم تولید گفتار</h2>
            <span className="text-xs font-mono text-cyan-300 tabular-nums">
              {weeklyActivity
                .reduce((a, b) => a + b.chars, 0)
                .toLocaleString("fa-IR")}{" "}
              کاراکتر
            </span>
          </div>

          <div className="relative h-24 w-full" dir="ltr">
            <svg viewBox="0 0 260 84" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="splineAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(16, 185, 129, 0.42)" />
                  <stop offset="100%" stopColor="rgba(16, 185, 129, 0.0)" />
                </linearGradient>
                <filter id="splineLineGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <line
                x1="12"
                y1="42"
                x2="248"
                y2="42"
                stroke="rgba(148,163,184,0.12)"
                strokeDasharray="3 3"
              />
              {splinePaths.area && (
                <path d={splinePaths.area} fill="url(#splineAreaGrad)" />
              )}
              {splinePaths.line && (
                <path
                  d={splinePaths.line}
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  filter="url(#splineLineGlow)"
                />
              )}
              {splinePaths.pts.map((pt, i) => (
                <circle
                  key={`${pt.label}-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.count > 0 ? 3.5 : 2}
                  fill={pt.count > 0 ? "#FBBF24" : "#34D399"}
                  stroke="#050911"
                  strokeWidth="1.2"
                >
                  <title>{`${pt.label}: ${pt.count} فایل (${pt.chars} کاراکتر)`}</title>
                </circle>
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400" dir="ltr">
            {weeklyActivity.map((d, i) => (
              <span key={`${d.label}-lbl-${i}`}>{d.label}</span>
            ))}
          </div>
        </section>

        {/* 3. Modern Vertical Gradient Bar Chart: Weekly Activity */}
        <section className="xl:col-span-3 portal-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">تولید ۷ روز اخیر</h2>
            <span className="text-xs text-emerald-400 tabular-nums">
              {weeklyActivity.reduce((a, b) => a + b.count, 0).toLocaleString("fa-IR")}{" "}
              مورد
            </span>
          </div>

          <div className="h-28 flex items-end gap-2 pt-3" dir="ltr">
            {weeklyActivity.map((day, idx) => {
              const heightPct =
                day.count === 0
                  ? 12
                  : Math.max(22, Math.round((day.count / maxWeeklyCount) * 100));
              return (
                <div
                  key={`${day.label}-${idx}`}
                  className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      style={{ height: `${heightPct}%` }}
                      title={`${day.label}: ${day.count} فایل`}
                      className={`w-full max-w-[18px] rounded-t-md transition-all ${
                        day.count > 0
                          ? "bg-gradient-to-t from-emerald-600 via-teal-400 to-cyan-300 shadow-[0_0_12px_rgba(16,185,129,0.35)]"
                          : "bg-white/10 group-hover:bg-white/20"
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Active Voice Acoustic Telemetry Bars */}
        <section className="xl:col-span-3 portal-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">شاخص‌های آکوستیک صدا</h2>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>

          <div className="space-y-2.5">
            {acousticBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{bar.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums" dir="ltr">
                    {bar.valueText}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${bar.pct}%` }}
                    className={`h-full rounded-full bg-gradient-to-l ${bar.color} shadow-[0_0_10px_rgba(16,185,129,0.35)] transition-all duration-200`}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-slate-400">
            <span>فایل‌های مسترشده:</span>
            <span className="font-mono text-cyan-300 tabular-nums">
              {clips.filter((c) => c.isMastered).length.toLocaleString("fa-IR")} مورد تمیز
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
