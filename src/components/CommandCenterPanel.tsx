import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Clapperboard,
  Disc3,
  FolderKanban,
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
  Volume2,
  Wind,
  Zap,
} from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  EMOTION_OPTIONS,
  MILAD_PORTRAIT_URL,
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
  | "hub"
  | "exec_dashboard"
  | "sara"
  | "task_board"
  | "agents_hub"
  | "finance"
  | "smart_video"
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

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const [playingSampleKey, setPlayingSampleKey] = useState<string | null>(null);
  const [loadingSampleKey, setLoadingSampleKey] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [savedProfileBadge, setSavedProfileBadge] = useState(false);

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

  const centerpiecePortrait = selectedClonedProfile
    ? selectedClonedProfile.avatarDataUrl || MILAD_PORTRAIT_URL
    : selectedBaseVoiceOption.portraitUrl;

  const centerpieceTitle = selectedClonedProfile
    ? selectedClonedProfile.name
    : selectedBaseVoiceOption.labelFa.split(" (")[0];

  const centerpieceSubtitle = selectedClonedProfile
    ? `صدای کلون‌شده اختصاصی · ${selectedBaseVoiceOption.labelFa.split(" (")[0]}`
    : selectedBaseVoiceOption.personaTitleFa;

  // 1. Emotion distribution donut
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

  // 2. 7-Day Activity & Characters Area Spline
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

  const splinePaths = useMemo(() => {
    const w = 260;
    const h = 84;
    const padX = 12;
    const padY = 12;
    const pts = weeklyActivity.map((d, i) => {
      const x = padX + (i * (w - padX * 2)) / Math.max(1, weeklyActivity.length - 1);
      const ratio = d.chars > 0 ? d.chars / maxWeeklyChars : d.count > 0 ? 0.35 : 0.08;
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

  // 4. 5-Axis Acoustic Profile Polygon Radar + Bars
  const acousticPolygon = useMemo(() => {
    const pitchNorm = Math.max(20, Math.min(100, Math.round(((4 - customConfig.pitchShift) / 8) * 100)));
    const raspyNorm = Math.max(18, customConfig.raspyTexture);
    const breathNorm = Math.max(18, customConfig.breathiness);
    const speedNorm = Math.max(20, Math.min(100, Math.round(((customConfig.speakingRate - 0.7) / 0.7) * 100)));
    const warmthNorm = customConfig.warmth === "warm" ? 90 : customConfig.warmth === "crisp" ? 72 : 60;

    const axes = [
      { label: "بم‌بودن", val: pitchNorm },
      { label: "خش‌صدا", val: raspyNorm },
      { label: "نفس", val: breathNorm },
      { label: "ریتم", val: speedNorm },
      { label: "گرما", val: warmthNorm },
    ];
    const cx = 64;
    const cy = 58;
    const maxR = 42;
    const points = axes
      .map((a, idx) => {
        const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / axes.length;
        const r = (a.val / 100) * maxR;
        return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
      })
      .join(" ");

    const ringOuter = axes
      .map((_, idx) => {
        const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / axes.length;
        return `${(cx + maxR * Math.cos(angle)).toFixed(1)},${(cy + maxR * Math.sin(angle)).toFixed(1)}`;
      })
      .join(" ");

    return { axes, points, ringOuter };
  }, [customConfig]);

  const moduleCards: Array<{
    title: string;
    subtitle: string;
    stat: string;
    tab: PortalTab;
    icon: typeof AudioLines;
    accent: string;
    bgImg?: string;
  }> = [
    {
      title: "ساخت آهنگ با Suno",
      subtitle: "۱۰ جعبه مهندسی + دانلود UseSuno",
      stat: `${projects.filter((p) => p.category === "suno_music").length.toLocaleString("fa-IR")} پروژه`,
      tab: "suno",
      icon: Disc3,
      accent: "text-amber-300 border-amber-500/35 bg-amber-500/15",
      bgImg: "/assets/aistudio/contact_0_d8882b98.jpg",
    },
    {
      title: "کاور و تیزر ۱ دقیقه‌ای",
      subtitle: "۲ کاور + اسلایسر موج + ۴ ویدئو",
      stat: "MP4 / 60s",
      tab: "media_studio",
      icon: Clapperboard,
      accent: "text-amber-200 border-amber-400/35 bg-amber-500/15",
      bgImg: "/assets/aistudio/00_contact_sheet_1_to_8_c3d12ba2.png",
    },
    {
      title: "استودیو گفتار و دکلمه",
      subtitle: "صدای کلون‌شده و تگ‌های لحن",
      stat: `${profiles.length.toLocaleString("fa-IR")} کلون فعال`,
      tab: "studio",
      icon: AudioLines,
      accent: "text-emerald-300 border-emerald-500/35 bg-emerald-500/15",
    },
    {
      title: "زیرنویس Hardsub ویدئو",
      subtitle: "سینک صدای گالری + چاپ روی فیلم",
      stat: "SRT + MP4",
      tab: "video_text",
      icon: Subtitles,
      accent: "text-cyan-300 border-cyan-500/35 bg-cyan-500/15",
    },
    {
      title: "دوبله و تایم‌لاین صدا",
      subtitle: "برش، فید، مکث و سینک دقیق",
      stat: "WAV تایم‌لاین",
      tab: "audio_editor",
      icon: Scissors,
      accent: "text-sky-300 border-sky-500/35 bg-sky-500/15",
    },
    {
      title: "تفکیک استم و مسترینگ",
      subtitle: "۴ لایه ساز/وکال + مقایسه ۲ رنگ",
      stat: "Stem 4X",
      tab: "mastering",
      icon: Wind,
      accent: "text-teal-300 border-teal-500/35 bg-teal-500/15",
    },
  ];

  const donutRadius = 38;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;

  return (
    <div className="space-y-5">
      {/* Row 0: Dense Command Action Bar */}
      <section className="portal-card-gold rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {onOpenNewProjectWizard && (
            <button
              type="button"
              onClick={onOpenNewProjectWizard}
              className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center gap-1.5 shadow-[0_6px_18px_rgba(245,158,11,0.35)] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>پروژهٔ جدید</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate("suno")}
            className="h-10 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Disc3 className="w-4 h-4" />
            <span>ساخت آهنگ با Suno</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("recorder")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-slate-100 text-xs font-semibold hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-amber-300" />
            <span>کلون آواز (صدای من)</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("mastering")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-slate-100 text-xs font-semibold hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Wind className="w-4 h-4 text-teal-300" />
            <span>تفکیک وکال و مستر</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("video_text")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-slate-100 text-xs font-semibold hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Subtitles className="w-4 h-4 text-cyan-400" />
            <span>زیرنویس Hardsub</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("library")}
            className="h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/12 text-slate-100 text-xs font-semibold hover:bg-white/[0.12] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderKanban className="w-4 h-4 text-emerald-300" />
            <span>پروژه‌ها ({projects.length.toLocaleString("fa-IR")})</span>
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
        {/* Central Voice Command Hub */}
        <section className="lg:col-span-7 portal-card-accent rounded-2xl p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-white">
                مرکز فرماندهی آکوستیک و چهره‌های صدا
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                تصویر چهره‌ها بدون کادر بریده با پس‌زمینه ادغام شده‌اند؛ هر صدا را با یک کلیک تست و شخصی‌سازی کنید.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("recorder")}
              className="h-9 px-3.5 rounded-xl bg-amber-500/18 border border-amber-400/45 text-amber-300 text-xs font-bold hover:bg-amber-500/28 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>کلون صدای میلاد</span>
            </button>
          </div>

          {/* Centerpiece Acoustic Core with Full-Bleed Dark-Faded Portrait & Live Spectrum */}
          <div className="relative rounded-2xl border border-emerald-500/25 bg-[#050C15] overflow-hidden min-h-[168px] flex flex-col sm:flex-row items-stretch">
            {/* Full-bleed Seamless Dark-Faded Portrait Box */}
            <div className="relative w-full sm:w-52 h-44 sm:h-auto shrink-0 overflow-hidden bg-[#040911]">
              <img
                src={centerpiecePortrait}
                alt={centerpieceTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top portrait-box-fade select-none scale-105"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#050C15] via-transparent to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => void playVoiceSample(selectedTargetKey, true)}
                disabled={loadingSampleKey === selectedTargetKey}
                className="absolute bottom-2.5 right-2.5 left-2.5 h-8 rounded-xl bg-emerald-500 text-slate-950 text-[11px] font-extrabold shadow-[0_6px_20px_rgba(16,185,129,0.45)] hover:bg-emerald-400 transition-all flex items-center justify-center gap-1.5"
              >
                {loadingSampleKey === selectedTargetKey ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : playingSampleKey === selectedTargetKey ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>
                  {playingSampleKey === selectedTargetKey ? "توقف پخش" : "شنیدن صدا"}
                </span>
              </button>
            </div>

            {/* Active Voice Metadata & Live Acoustic Equalizer */}
            <div className="flex-1 min-w-0 p-4 flex flex-col justify-between gap-3 relative z-10">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    {centerpieceSubtitle}
                  </div>
                  <div className="text-xl font-extrabold text-white truncate mt-0.5">
                    {centerpieceTitle}
                  </div>
                </div>

                {/* Live Glowing Equalizer Bars */}
                <div
                  className="flex items-end gap-1 h-8 px-2.5 py-1.5 rounded-xl bg-[#07121E] border border-emerald-400/20"
                  aria-hidden="true"
                >
                  {[0.55, 0.9, 0.7, 1, 0.65, 0.85].map((h, i) => (
                    <span
                      key={i}
                      style={{
                        height: `${Math.round(h * 100)}%`,
                        animationDelay: `${i * 0.11}s`,
                      }}
                      className={`w-1 rounded-full bg-gradient-to-t from-emerald-500 via-cyan-400 to-amber-300 ${
                        playingSampleKey === selectedTargetKey
                          ? "eq-bar-active"
                          : "opacity-55"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="portal-subsurface rounded-lg px-2.5 py-1.5">
                  <div className="text-slate-400 text-[10px]">زیر و بمی</div>
                  <div className="font-mono font-bold text-emerald-300" dir="ltr">
                    {customConfig.pitchShift > 0
                      ? `+${customConfig.pitchShift}`
                      : customConfig.pitchShift}{" "}
                    st
                  </div>
                </div>
                <div className="portal-subsurface rounded-lg px-2.5 py-1.5">
                  <div className="text-slate-400 text-[10px]">خش‌دار</div>
                  <div className="font-mono font-bold text-amber-300">
                    {customConfig.raspyTexture}%
                  </div>
                </div>
                <div className="portal-subsurface rounded-lg px-2.5 py-1.5">
                  <div className="text-slate-400 text-[10px]">سن صدا</div>
                  <div className="font-bold text-cyan-300 truncate">
                    {VOICE_AGE_OPTIONS.find((a) => a.id === customConfig.voiceAge)
                      ?.labelFa.split(" ")[0] || "میانسال"}
                  </div>
                </div>
                <div className="portal-subsurface rounded-lg px-2.5 py-1.5">
                  <div className="text-slate-400 text-[10px]">سرعت</div>
                  <div className="font-mono font-bold text-white" dir="ltr">
                    {customConfig.speakingRate.toFixed(2)}x
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Bleed Seamless Portrait Voice Roster (3D Cards) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">
                صداهای مرکز فرماندهی (انتخاب و پخش فوری)
              </span>
              <span className="text-[11px] text-slate-400">
                {profiles.length > 0
                  ? `${profiles.length.toLocaleString("fa-IR")} کلون اختصاصی + ۵ هسته آکوستیک`
                  : "۵ هسته آکوستیک آماده + امکان کلون صدای خودتان"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {profiles.map((prof) => {
                const key = `profile:${prof.id}`;
                const isSelected = selectedTargetKey === key;
                const isPlaying = playingSampleKey === key;
                const isLoading = loadingSampleKey === key;
                return (
                  <div
                    key={key}
                    className={`portal-3d-card relative rounded-2xl overflow-hidden flex flex-col justify-between min-h-[154px] ${
                      isSelected
                        ? "border-amber-400/75 ring-1 ring-amber-400/40 shadow-[0_0_26px_rgba(245,158,11,0.25)]"
                        : "hover:border-amber-400/45"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPersona(key)}
                      className="relative flex-1 w-full text-right focus:outline-none flex flex-col justify-end overflow-hidden"
                    >
                      <img
                        src={prof.avatarDataUrl || MILAD_PORTRAIT_URL}
                        alt={prof.name}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover object-top portrait-box-fade"
                      />
                      <div className="relative z-10 p-2 bg-gradient-to-t from-[#050B14] via-[#050B14]/85 to-transparent">
                        <div className="text-[11px] font-extrabold text-amber-200 truncate">
                          {prof.name}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          کلون اختصاصی · {prof.baseVoice}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void playVoiceSample(key, isSelected)}
                      disabled={isLoading}
                      className={`w-full h-7 text-[10px] font-bold transition-colors flex items-center justify-center gap-1 border-t border-white/10 ${
                        isPlaying
                          ? "bg-amber-400 text-slate-950"
                          : "bg-[#060E19] text-amber-200 hover:bg-amber-500/20"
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

              {BASE_VOICE_OPTIONS.map((voice) => {
                const key = `base:${voice.id}`;
                const isSelected = selectedTargetKey === key;
                const isPlaying = playingSampleKey === key;
                const isLoading = loadingSampleKey === key;

                return (
                  <div
                    key={voice.id}
                    className={`portal-3d-card relative rounded-2xl overflow-hidden flex flex-col justify-between min-h-[154px] ${
                      isSelected
                        ? "border-emerald-400/75 ring-1 ring-emerald-400/40 shadow-[0_0_26px_rgba(16,185,129,0.25)]"
                        : "hover:border-emerald-400/45"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPersona(key)}
                      className="relative flex-1 w-full text-right focus:outline-none flex flex-col justify-end overflow-hidden"
                    >
                      <img
                        src={voice.portraitUrl}
                        alt={voice.personaTitleFa}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover object-top portrait-box-fade"
                      />
                      <div className="relative z-10 p-2 bg-gradient-to-t from-[#050B14] via-[#050B14]/85 to-transparent">
                        <div className="text-[11px] font-extrabold text-white truncate">
                          {voice.labelFa.split(" (")[0]}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {voice.personaTitleFa}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void playVoiceSample(key, isSelected)}
                      disabled={isLoading}
                      className={`w-full h-7 text-[10px] font-bold transition-colors flex items-center justify-center gap-1 border-t border-white/10 ${
                        isPlaying
                          ? "bg-emerald-400 text-slate-950"
                          : "bg-[#060E19] text-slate-200 hover:bg-emerald-500/20 hover:text-emerald-300"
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

          {/* Inline Deep Voice Customization Dock */}
          <div className="portal-subsurface rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  شخصی‌سازی دقیق صدای «{centerpieceTitle}»
                </span>
              </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
        <section className="lg:col-span-5 portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-4">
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

      {/* Row 2: 3D Portal Modules Strip with Studio Backdrop Fades */}
      <section aria-label="ماژول‌های ۳ بعدی پورتال">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {moduleCards.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.title}
                type="button"
                onClick={() => onNavigate(mod.tab)}
                className="portal-3d-card relative overflow-hidden rounded-2xl p-4 text-right hover:border-emerald-400/50 flex flex-col justify-between gap-3 group min-h-[120px]"
              >
                {mod.bgImg && (
                  <img
                    src={mod.bgImg}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-y-0 left-0 w-24 h-full object-cover opacity-22 studio-bg-fade pointer-events-none select-none"
                  />
                )}
                <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${mod.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-300 tabular-nums truncate">
                    {mod.stat}
                  </span>
                </div>
                <div className="relative z-10">
                  <div className="text-sm font-extrabold text-white group-hover:text-emerald-300 transition-colors truncate">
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

      {/* Row 3: 4 Modern Interactive Glow Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5">
        {/* 1. Glowing Radial Donut Chart: Emotion Distribution */}
        <section className="xl:col-span-3 portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">توزیع لحن تولیدات</h2>
            <span className="text-xs text-emerald-300 tabular-nums font-mono">
              {clips.length.toLocaleString("fa-IR")} فایل
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <defs>
                  <filter id="donutGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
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

        {/* 2. Glowing Area Spline Chart */}
        <section className="xl:col-span-3 portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-3">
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
                  <stop offset="0%" stopColor="rgba(16, 185, 129, 0.48)" />
                  <stop offset="100%" stopColor="rgba(16, 185, 129, 0.0)" />
                </linearGradient>
                <filter id="splineLineGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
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
                stroke="rgba(148,163,184,0.14)"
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
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  filter="url(#splineLineGlow)"
                />
              )}
              {splinePaths.pts.map((pt, i) => (
                <circle
                  key={`${pt.label}-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.count > 0 ? 4 : 2.2}
                  fill={pt.count > 0 ? "#FBBF24" : "#34D399"}
                  stroke="#040810"
                  strokeWidth="1.4"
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

        {/* 3. Modern Vertical Gradient Spectrum Bars: Weekly Activity */}
        <section className="xl:col-span-3 portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">تولید ۷ روز اخیر</h2>
            <span className="text-xs text-emerald-400 tabular-nums font-mono">
              {weeklyActivity.reduce((a, b) => a + b.count, 0).toLocaleString("fa-IR")}{" "}
              مورد
            </span>
          </div>

          <div className="h-28 flex items-end gap-2 pt-3" dir="ltr">
            {weeklyActivity.map((day, idx) => {
              const heightPct =
                day.count === 0
                  ? 14
                  : Math.max(24, Math.round((day.count / maxWeeklyCount) * 100));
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
                          ? "bg-gradient-to-t from-emerald-600 via-teal-400 to-cyan-300 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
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

        {/* 4. Glowing 5-Axis Acoustic Profile Polygon Chart */}
        <section className="xl:col-span-3 portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">پروفایل ۵ بعدی صدا</h2>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>

          <div className="flex items-center gap-3">
            <div className="w-28 h-28 shrink-0">
              <svg viewBox="0 0 128 116" className="w-full h-full">
                <defs>
                  <filter id="radarGlow" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <polygon
                  points={acousticPolygon.ringOuter}
                  fill="rgba(148,163,184,0.06)"
                  stroke="rgba(148,163,184,0.2)"
                  strokeWidth="1"
                />
                <polygon
                  points={acousticPolygon.points}
                  fill="rgba(16, 185, 129, 0.28)"
                  stroke="#34D399"
                  strokeWidth="2"
                  filter="url(#radarGlow)"
                />
              </svg>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              {acousticPolygon.axes.map((ax) => (
                <div key={ax.label} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-300">{ax.label}</span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      {ax.val}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${ax.val}%` }}
                      className="h-full rounded-full bg-gradient-to-l from-amber-400 via-emerald-400 to-cyan-400"
                    />
                  </div>
                </div>
              ))}
            </div>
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
