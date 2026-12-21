import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Clapperboard,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music2,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wand2,
} from "lucide-react";
import { CONTACT_SHEET_REFERENCE_URL } from "../data/sunoKnowledge.ts";
import type {
  StoryboardFrame,
  StudioProject,
  TeaserSectionMarker,
} from "../types/project.ts";
import { base64ToBlob, blobToBase64, formatDuration } from "../utils/audio.ts";
import {
  buildOneMinuteTeaserAudio,
  composeCoverWithCredits,
  createProceduralCoverArt,
  downloadBlobFile,
  downloadDataUrl,
  exportAudioAsFormat,
  renderCleanMontageVideo,
} from "../utils/audioExport.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface MusicMediaStudioPanelProps {
  projects: StudioProject[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onSaveProject: (project: StudioProject) => Promise<void>;
}

type MediaSubTab = "cover" | "teaser" | "storyboard" | "montage";

const DEFAULT_TEASER_SECTIONS = (totalSec: number): TeaserSectionMarker[] => {
  const safe = Math.max(30, totalSec || 180);
  const clamp = (v: number) => Math.round(Math.min(safe, Math.max(0, v)) * 10) / 10;
  return [
    {
      id: "intro",
      labelFa: "مقدمه (Intro)",
      startSec: 0,
      endSec: clamp(Math.min(10, safe * 0.08)),
      enabled: true,
    },
    {
      id: "verse1",
      labelFa: "بند اول (Verse 1)",
      startSec: clamp(Math.min(10, safe * 0.08)),
      endSec: clamp(Math.min(26, safe * 0.22)),
      enabled: false,
    },
    {
      id: "verse2",
      labelFa: "بند دوم (Verse 2)",
      startSec: clamp(safe * 0.24),
      endSec: clamp(safe * 0.24 + 14),
      enabled: true,
    },
    {
      id: "chorus",
      labelFa: "کورس اصلی (Chorus)",
      startSec: clamp(safe * 0.42),
      endSec: clamp(safe * 0.42 + 20),
      enabled: true,
    },
    {
      id: "bridge",
      labelFa: "پل احساسی (Bridge)",
      startSec: clamp(safe * 0.68),
      endSec: clamp(safe * 0.68 + 10),
      enabled: false,
    },
    {
      id: "outro",
      labelFa: "پایان‌بندی (Outro)",
      startSec: clamp(Math.max(0, safe - 12)),
      endSec: clamp(safe),
      enabled: true,
    },
  ];
};

export function MusicMediaStudioPanel({
  projects,
  activeProjectId,
  onSelectProject,
  onSaveProject,
}: MusicMediaStudioPanelProps) {
  const customCoverUploadRef = useRef<HTMLInputElement | null>(null);
  const teaserAudioUploadRef = useRef<HTMLInputElement | null>(null);
  const montageVideosInputRef = useRef<HTMLInputElement | null>(null);
  const montageAudioInputRef = useRef<HTMLInputElement | null>(null);

  const selectedProject = useMemo(
    () =>
      projects.find((p) => p.id === activeProjectId) ||
      projects.find((p) => p.category === "suno_music") ||
      projects[0] ||
      null,
    [projects, activeProjectId]
  );

  const [subTab, setSubTab] = useState<MediaSubTab>("cover");
  const [songTitle, setSongTitle] = useState(selectedProject?.title || "مرا نترسانید");
  const [lyricsHint, setLyricsHint] = useState(
    selectedProject?.lyricsApproved || selectedProject?.lyricsOriginal || ""
  );
  const [styleHint, setStyleHint] = useState(
    selectedProject?.stylePrompt || "Persian acoustic orchestral ballad"
  );
  const [bpmHint, setBpmHint] = useState(selectedProject?.bpm || 80);

  // Dual Cover Art & Persian Credits Overlay
  const [visualMood, setVisualMood] = useState(
    "بارانی، نورپردازی سینمایی گرم طلایی و زمردی در شب، عمق میدان بالا، حال و هوای شاعرانه"
  );
  const [artistCredit, setArtistCredit] = useState("ترانه، ملودی و اجرا: میلاد سعادت");
  const [masterCredit, setMasterCredit] = useState(
    "مستر و تنظیم: بردیا کیارس · استودیو هفت"
  );
  const [coverTheme, setCoverTheme] = useState<
    "gold_cinema" | "emerald_portal" | "minimal_dark"
  >("gold_cinema");
  const [titleScale, setTitleScale] = useState(1.0);
  const [rawCover1Url, setRawCover1Url] = useState<string>("");
  const [rawCover2Url, setRawCover2Url] = useState<string>("");
  const [finalCover1Url, setFinalCover1Url] = useState<string>(
    selectedProject?.coverImageDataUrl || ""
  );
  const [finalCover2Url, setFinalCover2Url] = useState<string>(
    selectedProject?.secondCoverImageDataUrl || ""
  );
  const [activeCoverChoice, setActiveCoverChoice] = useState<1 | 2>(1);
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [coverSavedToast, setCoverSavedToast] = useState(false);

  // 1-Minute Interactive Song Section Slicer & Teaser Maker
  const [teaserSourceBlob, setTeaserSourceBlob] = useState<Blob | null>(null);
  const [teaserSourceName, setTeaserSourceName] = useState<string>("");
  const [teaserWaveformPeaks, setTeaserWaveformPeaks] = useState<number[]>([]);
  const [teaserSourceDuration, setTeaserSourceDuration] = useState<number>(180);
  const [teaserSections, setTeaserSections] = useState<TeaserSectionMarker[]>(
    selectedProject?.teaserSections || DEFAULT_TEASER_SECTIONS(180)
  );
  const [isBuildingTeaser, setIsBuildingTeaser] = useState(false);
  const [teaserResult, setTeaserResult] = useState<{
    base64: string;
    mimeType: string;
    durationSec: number;
  } | null>(
    selectedProject?.teaserAudioBase64
      ? {
          base64: selectedProject.teaserAudioBase64,
          mimeType: selectedProject.teaserMimeType || "audio/wav",
          durationSec: 60,
        }
      : null
  );

  // Storyboard 8 Frames (4 x 15s)
  const [scenarioFa, setScenarioFa] = useState(
    selectedProject?.storyboardScenarioFa || ""
  );
  const [frames, setFrames] = useState<StoryboardFrame[]>(
    selectedProject?.storyboardFrames || []
  );
  const [showRefSheet, setShowRefSheet] = useState(false);
  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [generatingFrameIdx, setGeneratingFrameIdx] = useState<number | null>(null);
  const [isGeneratingAllFrames, setIsGeneratingAllFrames] = useState(false);

  // 4-Video Clean Montage Mixer
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [selectedAudioVersionId, setSelectedAudioVersionId] = useState<string>("");
  const [useTeaserAsMontageAudio, setUseTeaserAsMontageAudio] = useState(false);
  const [customAudioFile, setCustomAudioFile] = useState<File | null>(null);
  const [transitionStyle, setTransitionStyle] = useState<
    "cross_dissolve" | "cinematic_fade" | "zoom_blend"
  >("cross_dissolve");
  const [audioOffsetSec, setAudioOffsetSec] = useState<number>(0);
  const [closingQuote, setClosingQuote] = useState(
    selectedProject?.closingVideoQuote || "تا نفس هست، چراغ این خانه روشن است"
  );
  const [quotePlacement, setQuotePlacement] = useState<"center" | "bottom">("center");
  const [isRenderingMontage, setIsRenderingMontage] = useState(false);
  const [montageProgress, setMontageProgress] = useState(0);
  const [montageStageFa, setMontageStageFa] = useState("");
  const [renderedVideoBlob, setRenderedVideoBlob] = useState<Blob | null>(null);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const decodeWaveformForTeaser = async (blob: Blob) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      await ctx.close().catch(() => {});
      const data = decoded.getChannelData(0);
      const barCount = 90;
      const block = Math.max(1, Math.floor(data.length / barCount));
      const peaks: number[] = [];
      for (let i = 0; i < barCount; i++) {
        let max = 0;
        const offset = i * block;
        for (let j = 0; j < block && offset + j < data.length; j += 8) {
          const v = Math.abs(data[offset + j]);
          if (v > max) max = v;
        }
        peaks.push(Math.max(0.08, Math.min(1, max)));
      }
      setTeaserWaveformPeaks(peaks);
      setTeaserSourceDuration(decoded.duration);
      if (!selectedProject?.teaserSections?.length) {
        setTeaserSections(DEFAULT_TEASER_SECTIONS(decoded.duration));
      }
    } catch {
      // ignore fallback peaks
    }
  };

  useEffect(() => {
    if (!selectedProject) return;
    setSongTitle(selectedProject.title);
    setLyricsHint(selectedProject.lyricsApproved || selectedProject.lyricsOriginal || "");
    setStyleHint(selectedProject.stylePrompt || "");
    setBpmHint(selectedProject.bpm || 80);
    setFinalCover1Url(selectedProject.coverImageDataUrl || "");
    setFinalCover2Url(selectedProject.secondCoverImageDataUrl || "");
    setScenarioFa(selectedProject.storyboardScenarioFa || "");
    setFrames(selectedProject.storyboardFrames || []);
    if (selectedProject.teaserSections?.length) {
      setTeaserSections(selectedProject.teaserSections);
    }
    if (selectedProject.teaserAudioBase64) {
      setTeaserResult({
        base64: selectedProject.teaserAudioBase64,
        mimeType: selectedProject.teaserMimeType || "audio/wav",
        durationSec: 60,
      });
    } else {
      setTeaserResult(null);
    }
    if (selectedProject.closingVideoQuote) {
      setClosingQuote(selectedProject.closingVideoQuote);
    }
    const playableVersion = selectedProject.versions.find((v) => v.audioBase64);
    if (playableVersion?.audioBase64) {
      setSelectedAudioVersionId(playableVersion.id);
      const b = base64ToBlob(
        playableVersion.audioBase64,
        playableVersion.mimeType || "audio/wav"
      );
      setTeaserSourceBlob(b);
      setTeaserSourceName(`${selectedProject.title} · نسخه ${playableVersion.versionNumber}`);
      void decodeWaveformForTeaser(b);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProject?.id]);

  useEffect(() => {
    return () => {
      if (renderedVideoUrl) {
        URL.revokeObjectURL(renderedVideoUrl);
      }
    };
  }, [renderedVideoUrl]);

  const playableVersions = useMemo(
    () => (selectedProject?.versions || []).filter((v) => Boolean(v.audioBase64)),
    [selectedProject]
  );

  const persistMediaToProject = async (patch: Partial<StudioProject>) => {
    const now = Date.now();
    const base: StudioProject = selectedProject
      ? { ...selectedProject, ...patch, updatedAt: now }
      : {
          id: `proj_${now}`,
          title: songTitle || "موزیک جدید میلاد",
          category: "cover_video",
          status: "in_progress",
          progressPercent: 75,
          createdAt: now,
          updatedAt: now,
          lyricsOriginal: lyricsHint,
          lyricsApproved: lyricsHint,
          preventFinalChorusRepeat: true,
          sunoVersion: "v6",
          isInstrumental: false,
          stylePrompt: styleHint,
          excludeStyles: "",
          styleWeight: 65,
          weirdness: 50,
          audioInfluence: 60,
          bpm: bpmHint,
          versions: [],
          linkedClipIds: [],
          ...patch,
        };
    await onSaveProject(base);
  };

  const applyCoverComposition = async (baseImage: string) => {
    return composeCoverWithCredits({
      baseImageUrl: baseImage,
      songTitle: songTitle.trim() || "ترانه جدید",
      artistCredit: artistCredit.trim(),
      masterCredit: masterCredit.trim(),
      themeStyle: coverTheme,
      titleScale,
    });
  };

  const handleGenerateDualCovers = async () => {
    setIsGeneratingCover(true);
    setErrorMsg(null);
    setCoverSavedToast(false);
    try {
      const res = await fetch("/api/media/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songTitle,
          lyrics: lyricsHint,
          stylePrompt: styleHint,
          visualMood,
        }),
      });
      const data = (await res.json()) as { imageDataUrl?: string; error?: string };

      const base1 =
        res.ok && data.imageDataUrl
          ? data.imageDataUrl
          : createProceduralCoverArt(coverTheme, 1);
      // Variant 2 uses atmospheric wave/horizon visual variation or secondary theme blend
      const altTheme =
        coverTheme === "gold_cinema"
          ? "emerald_portal"
          : coverTheme === "emerald_portal"
          ? "gold_cinema"
          : "emerald_portal";
      const base2 = createProceduralCoverArt(altTheme, 2);

      setRawCover1Url(base1);
      setRawCover2Url(base2);

      const [composed1, composed2] = await Promise.all([
        applyCoverComposition(base1),
        composeCoverWithCredits({
          baseImageUrl: base2,
          songTitle: songTitle.trim() || "ترانه جدید",
          artistCredit: artistCredit.trim(),
          masterCredit: masterCredit.trim(),
          themeStyle: altTheme,
          titleScale,
        }),
      ]);

      setFinalCover1Url(composed1);
      setFinalCover2Url(composed2);
      setActiveCoverChoice(1);

      await persistMediaToProject({
        coverImageDataUrl: composed1,
        secondCoverImageDataUrl: composed2,
        progressPercent: Math.max(selectedProject?.progressPercent || 60, 88),
      });
      setCoverSavedToast(true);
    } catch {
      const fallback1 = createProceduralCoverArt(coverTheme, 1);
      const fallback2 = createProceduralCoverArt(
        coverTheme === "gold_cinema" ? "emerald_portal" : "gold_cinema",
        2
      );
      setRawCover1Url(fallback1);
      setRawCover2Url(fallback2);
      const [composed1, composed2] = await Promise.all([
        applyCoverComposition(fallback1),
        applyCoverComposition(fallback2),
      ]);
      setFinalCover1Url(composed1);
      setFinalCover2Url(composed2);
      await persistMediaToProject({
        coverImageDataUrl: composed1,
        secondCoverImageDataUrl: composed2,
      });
      setCoverSavedToast(true);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const handleSelectActiveCover = async (choice: 1 | 2) => {
    setActiveCoverChoice(choice);
    const chosenUrl = choice === 1 ? finalCover1Url : finalCover2Url;
    const otherUrl = choice === 1 ? finalCover2Url : finalCover1Url;
    if (!chosenUrl) return;
    await persistMediaToProject({
      coverImageDataUrl: chosenUrl,
      secondCoverImageDataUrl: otherUrl || undefined,
    });
    setCoverSavedToast(true);
  };

  const handleRefreshOverlayOnly = async () => {
    const base1 = rawCover1Url || finalCover1Url;
    const base2 = rawCover2Url || finalCover2Url;
    if (!base1) return;
    setErrorMsg(null);
    try {
      const composed1 = await applyCoverComposition(base1);
      setFinalCover1Url(composed1);
      let composed2 = finalCover2Url;
      if (base2) {
        composed2 = await applyCoverComposition(base2);
        setFinalCover2Url(composed2);
      }
      await persistMediaToProject({
        coverImageDataUrl: activeCoverChoice === 2 && composed2 ? composed2 : composed1,
        secondCoverImageDataUrl: composed2 || undefined,
      });
      setCoverSavedToast(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در بازچینی متن کاور.");
    }
  };

  const handleCustomBaseCoverUpload = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        setRawCover1Url(reader.result);
        const composed = await applyCoverComposition(reader.result);
        setFinalCover1Url(composed);
        setActiveCoverChoice(1);
        await persistMediaToProject({ coverImageDataUrl: composed });
      }
    };
    reader.readAsDataURL(file);
  };

  // Teaser Slicer Handlers
  const estimatedTeaserDurationSec = useMemo(
    () =>
      teaserSections
        .filter((s) => s.enabled)
        .reduce((sum, s) => sum + Math.max(0, s.endSec - s.startSec), 0),
    [teaserSections]
  );

  const handleTeaserUpload = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setTeaserSourceBlob(file);
    setTeaserSourceName(file.name);
    void decodeWaveformForTeaser(file);
  };

  const handleBuildOneMinuteTeaser = async () => {
    if (!teaserSourceBlob) {
      setErrorMsg("ابتدا یک فایل صوتی برای ساخت تیزر ۱ دقیقه‌ای انتخاب یا آپلود کنید.");
      return;
    }
    setIsBuildingTeaser(true);
    setErrorMsg(null);
    try {
      const res = await buildOneMinuteTeaserAudio(teaserSourceBlob, teaserSections, 0.45);
      const b64 = await blobToBase64(res.blob);
      setTeaserResult({
        base64: b64,
        mimeType: "audio/wav",
        durationSec: res.durationSec,
      });
      await persistMediaToProject({
        teaserSections,
        teaserAudioBase64: b64,
        teaserMimeType: "audio/wav",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ساخت تیزر ۱ دقیقه‌ای.");
    } finally {
      setIsBuildingTeaser(false);
    }
  };

  const handleGenerateStoryboard = async () => {
    setIsGeneratingStoryboard(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/media/storyboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          songTitle,
          lyrics: lyricsHint || songTitle,
          stylePrompt: styleHint,
          bpm: bpmHint,
        }),
      });
      const data = (await res.json()) as {
        scenarioFa?: string;
        frames?: StoryboardFrame[];
        error?: string;
      };
      if (!res.ok || !data.frames) {
        throw new Error(data.error || "خطا در طراحی سناریو و استوری‌بورد ۸ فریمی.");
      }
      setScenarioFa(data.scenarioFa || "");
      setFrames(data.frames);
      await persistMediaToProject({
        storyboardScenarioFa: data.scenarioFa || "",
        storyboardFrames: data.frames,
        progressPercent: Math.max(selectedProject?.progressPercent || 70, 92),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید استوری‌بورد.");
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const generateSingleFrameImage = async (frameIndex: number) => {
    const target = frames.find((f) => f.index === frameIndex);
    if (!target) return;
    setGeneratingFrameIdx(frameIndex);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/media/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptEn: target.promptEn }),
      });
      const data = (await res.json()) as { imageDataUrl?: string; error?: string };
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || `خطا در تولید تصویر فریم ${frameIndex}`);
      }
      const nextFrames = frames.map((f) =>
        f.index === frameIndex ? { ...f, imageDataUrl: data.imageDataUrl } : f
      );
      setFrames(nextFrames);
      await persistMediaToProject({ storyboardFrames: nextFrames });
      return nextFrames;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `خطا در تولید فریم ${frameIndex}`
      );
      return null;
    } finally {
      setGeneratingFrameIdx(null);
    }
  };

  const handleGenerateAllEightFrames = async () => {
    if (frames.length === 0) return;
    setIsGeneratingAllFrames(true);
    setErrorMsg(null);
    let working = [...frames];
    try {
      for (const frame of frames) {
        if (frame.imageDataUrl) continue;
        setGeneratingFrameIdx(frame.index);
        const res = await fetch("/api/media/frame", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promptEn: frame.promptEn }),
        });
        const data = (await res.json()) as { imageDataUrl?: string; error?: string };
        if (res.ok && data.imageDataUrl) {
          working = working.map((f) =>
            f.index === frame.index ? { ...f, imageDataUrl: data.imageDataUrl } : f
          );
          setFrames(working);
        }
      }
      await persistMediaToProject({
        storyboardFrames: working,
        progressPercent: 96,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تولید دسته‌ای فریم‌ها.");
    } finally {
      setGeneratingFrameIdx(null);
      setIsGeneratingAllFrames(false);
    }
  };

  const handleMontageVideosSelect = (fileList: FileList | null) => {
    if (!fileList) return;
    const picked = Array.from(fileList)
      .filter((f) => f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name))
      .slice(0, 4);
    if (picked.length === 0) {
      setErrorMsg("لطفاً ۱ تا ۴ فایل ویدئویی معتبر (MP4 / WebM / MOV) انتخاب کنید.");
      return;
    }
    setErrorMsg(null);
    setVideoFiles((prev) => [...prev, ...picked].slice(0, 4));
  };

  const handleRenderMontage = async () => {
    if (videoFiles.length === 0) {
      setErrorMsg("ابتدا بین ۱ تا ۴ فایل ویدئو برای میکس آپلود کنید.");
      return;
    }
    setIsRenderingMontage(true);
    setMontageProgress(5);
    setMontageStageFa("آماده‌سازی تیتراژ و جریان ویدئوها...");
    setErrorMsg(null);

    try {
      let audioInput: Blob | null = customAudioFile;
      if (!audioInput && useTeaserAsMontageAudio && teaserResult?.base64) {
        audioInput = base64ToBlob(teaserResult.base64, teaserResult.mimeType);
      }
      if (!audioInput && selectedAudioVersionId) {
        const ver = playableVersions.find((v) => v.id === selectedAudioVersionId);
        if (ver?.audioBase64) {
          audioInput = base64ToBlob(ver.audioBase64, ver.mimeType || "audio/wav");
        }
      }

      const blob = await renderCleanMontageVideo({
        videoFiles,
        audioFileOrUrl: audioInput,
        audioOffsetSec,
        transitionStyle,
        songTitle,
        artistCredit,
        masterCredit,
        closingQuote,
        quotePlacement,
        onProgress: (pct, stage) => {
          setMontageProgress(pct);
          setMontageStageFa(stage);
        },
      });

      if (renderedVideoUrl) URL.revokeObjectURL(renderedVideoUrl);
      const url = URL.createObjectURL(blob);
      setRenderedVideoBlob(blob);
      setRenderedVideoUrl(url);
      setMontageProgress(100);
      setMontageStageFa("موزیک‌ویدئوی نهایی با تیتراژ و فید تمیز آماده دانلود است!");

      await persistMediaToProject({
        closingVideoQuote: closingQuote,
        status: "completed",
        progressPercent: 100,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در رندر موزیک‌ویدئوی ۴ تایی."
      );
    } finally {
      setIsRenderingMontage(false);
    }
  };

  const framePairs = useMemo(() => {
    const pairs: Array<{
      clipIndex: number;
      start?: StoryboardFrame;
      end?: StoryboardFrame;
    }> = [];
    for (let c = 1; c <= 4; c++) {
      pairs.push({
        clipIndex: c,
        start: frames.find((f) => f.clipIndex === c && f.role === "start"),
        end: frames.find((f) => f.clipIndex === c && f.role === "end"),
      });
    }
    return pairs;
  }, [frames]);

  return (
    <div className="space-y-5">
      {/* Top Hero & Song Selector */}
      <section className="portal-card-gold rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Clapperboard className="w-4 h-4" />
              <span>کاور دوگانه، تیزر ۱ دقیقه‌ای، استوری‌بورد ۸ فریمی و میکس ۴ ویدئو</span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              تولید ۲ گزینه کاور، برش بخش‌های منتخب آهنگ برای تیزر ۶۰ث و تدوین ویدئو MP4
            </h1>
          </div>

          {/* 4 Sub-Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10 shrink-0">
            {[
              { id: "cover", label: "۱. کاور دوگانه", icon: ImageIcon },
              { id: "teaser", label: "۲. تیزر ۱دقیقه", icon: Scissors },
              { id: "storyboard", label: "۳. ۸ فریم پیوسته", icon: Layers },
              { id: "montage", label: "۴. میکس ۴ ویدئو", icon: Film },
            ].map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id as MediaSubTab)}
                  className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-amber-400 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Project / Song Picker Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-white/10">
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              انتخاب قطعه از پروژه‌های Suno
            </label>
            <select
              value={selectedProject?.id || ""}
              onChange={(e) => onSelectProject(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              {projects.length === 0 && <option value="">پروژه جدید (ورود دستی)</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.versions.length} نسخه · {p.progressPercent}%)
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              نام ترانه روی کاور و تیتراژ
            </label>
            <input
              type="text"
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              سرعت (BPM)
            </label>
            <input
              type="number"
              min={50}
              max={180}
              value={bpmHint}
              onChange={(e) => setBpmHint(Number(e.target.value) || 80)}
              className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs font-mono text-white tabular-nums"
              dir="ltr"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <div className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/10 flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span>۵ میزان (۱۵ث):</span>
              <span className="font-mono text-emerald-300 font-bold" dir="ltr">
                {((240 / Math.max(40, bpmHint)) * 5).toFixed(1)}s
              </span>
            </div>
          </div>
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

      {/* TAB 1: DUAL COVER ART MAKER */}
      {subTab === "cover" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-6 portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                تولید هم‌زمان ۲ کاور مجزا + تیتراژ دقیق فارسی
              </h2>
              {coverSavedToast && (
                <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>ذخیره شد</span>
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                فضای بصری و حال‌وهوای تصویر کاور
              </label>
              <textarea
                rows={2}
                value={visualMood}
                onChange={(e) => setVisualMood(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white leading-6 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  خط بالای کاور (نام ترانه‌سرا / خواننده)
                </label>
                <input
                  type="text"
                  value={artistCredit}
                  onChange={(e) => setArtistCredit(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  خط پایین کاور (مستر و استودیو)
                </label>
                <input
                  type="text"
                  value={masterCredit}
                  onChange={(e) => setMasterCredit(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-300">
                  تم رنگی اصلی کاور ۱
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
                  {[
                    { id: "gold_cinema", label: "طلایی" },
                    { id: "emerald_portal", label: "زمرد" },
                    { id: "minimal_dark", label: "مینیمال" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setCoverTheme(
                          t.id as "gold_cinema" | "emerald_portal" | "minimal_dark"
                        )
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                        coverTheme === t.id
                          ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                          : "text-slate-400 hover:text-white border border-transparent"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">اندازه قلم عنوان</span>
                  <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                    {Math.round(titleScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  value={titleScale}
                  onChange={(e) => setTitleScale(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => void handleGenerateDualCovers()}
                disabled={isGeneratingCover}
                className="h-11 px-5 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
              >
                {isGeneratingCover ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال ساخت ۲ کاور...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>تولید ۲ گزینه کاور + تیتراژ فارسی</span>
                  </>
                )}
              </button>

              {(rawCover1Url || finalCover1Url) && (
                <button
                  type="button"
                  onClick={() => void handleRefreshOverlayOnly()}
                  className="h-11 px-4 rounded-xl border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-xs font-bold hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>بروزرسانی متن روی کاورها</span>
                </button>
              )}

              <input
                ref={customCoverUploadRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleCustomBaseCoverUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => customCoverUploadRef.current?.click()}
                className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 text-xs font-semibold hover:bg-white/[0.09] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-cyan-400" />
                <span>آپلود عکس دلخواه</span>
              </button>
            </div>
          </section>

          {/* Left (6 cols): Dual Cover Selection Cards */}
          <aside className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { idx: 1 as const, title: "گزینه کاور ۱ (اصلی)", url: finalCover1Url },
              { idx: 2 as const, title: "گزینه کاور ۲ (متفاوت)", url: finalCover2Url },
            ].map((item) => {
              const isSelected = activeCoverChoice === item.idx && Boolean(item.url);
              return (
                <div
                  key={item.idx}
                  className={`portal-3d-card rounded-2xl p-4 space-y-3 transition-all ${
                    isSelected ? "border-emerald-400/55 ring-1 ring-emerald-400/30" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{item.title}</span>
                    {item.url && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(
                            item.url,
                            `${songTitle || "cover"}-opt${item.idx}.png`
                          )
                        }
                        className="h-7 px-2.5 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-extrabold hover:bg-emerald-400 flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG</span>
                      </button>
                    )}
                  </div>

                  {item.url ? (
                    <img
                      src={item.url}
                      alt={item.title}
                      className="w-full aspect-square rounded-xl object-cover border border-white/10"
                    />
                  ) : (
                    <div className="w-full aspect-square rounded-xl portal-subsurface flex flex-col items-center justify-center text-center p-4 space-y-1.5">
                      <ImageIcon className="w-8 h-8 text-amber-400/60" />
                      <span className="text-[11px] text-slate-400">
                        دکمه تولید ۲ گزینه کاور را بزنید
                      </span>
                    </div>
                  )}

                  {item.url && (
                    <button
                      type="button"
                      onClick={() => void handleSelectActiveCover(item.idx)}
                      className={`w-full h-9 rounded-xl text-xs font-bold transition-colors ${
                        isSelected
                          ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-300"
                          : "bg-white/[0.06] border border-white/15 text-slate-200 hover:bg-white/[0.12]"
                      }`}
                    >
                      {isSelected ? "کاور فعال پروژه ✓" : "انتخاب به‌عنوان کاور فعال"}
                    </button>
                  )}
                </div>
              );
            })}
          </aside>
        </div>
      )}

      {/* TAB 2: INTERACTIVE WAVEFORM SONG SECTION SLICER & 1-MINUTE TEASER */}
      {subTab === "teaser" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-white/10">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  خط‌کش موج افقی و برش بخش‌های منتخب برای تیزر ۱ دقیقه‌ای
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  بخش‌های دلخواه (مقدمه، بند ۲، کورس، پایان) را فعال کنید و زمان شروع/پایان را روی موج بچینید تا یک تیزر ۶۰ ثانیه‌ای یکدست ساخته شود.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={teaserAudioUploadRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => handleTeaserUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => teaserAudioUploadRef.current?.click()}
                  className="h-9 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-white hover:bg-white/[0.1] flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>آپلود آهنگ (MP3 / WAV)</span>
                </button>
              </div>
            </div>

            {playableVersions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">فایل فعال:</span>
                <span className="font-bold text-emerald-300">
                  {teaserSourceName || "انتخاب نسخه از پروژه"}
                </span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-amber-300 tabular-nums" dir="ltr">
                  Total: {formatDuration(teaserSourceDuration)}
                </span>
              </div>
            )}

            {/* Horizontal Interactive Waveform + Highlighted Section Overlays */}
            <div className="portal-subsurface rounded-xl p-4 space-y-2">
              <div className="relative h-24 rounded-lg bg-[#040911] border border-white/10 overflow-hidden flex items-end px-2 py-2 gap-[2px]">
                {/* Section highlight overlays */}
                {teaserSections
                  .filter((s) => s.enabled)
                  .map((sec) => {
                    const leftPct = (sec.startSec / Math.max(1, teaserSourceDuration)) * 100;
                    const widthPct =
                      ((sec.endSec - sec.startSec) / Math.max(1, teaserSourceDuration)) *
                      100;
                    return (
                      <div
                        key={sec.id}
                        style={{
                          left: `${Math.max(0, Math.min(98, leftPct))}%`,
                          width: `${Math.max(2, Math.min(100 - leftPct, widthPct))}%`,
                        }}
                        className="absolute top-0 bottom-0 bg-emerald-500/20 border-x border-emerald-400/60 pointer-events-none flex items-start justify-center pt-1"
                      >
                        <span className="text-[9px] font-bold text-emerald-200 truncate px-1">
                          {sec.labelFa.split(" ")[0]}
                        </span>
                      </div>
                    );
                  })}

                {(teaserWaveformPeaks.length > 0
                  ? teaserWaveformPeaks
                  : Array.from({ length: 72 }, (_, i) => 0.25 + Math.abs(Math.sin(i * 0.45)) * 0.65)
                ).map((amp, i) => (
                  <div
                    key={i}
                    style={{ height: `${Math.round(amp * 82)}%` }}
                    className="flex-1 bg-gradient-to-t from-amber-500/75 to-emerald-400/90 rounded-full z-10"
                  />
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">
                  مدت تقریبی تیزر انتخاب‌شده:{" "}
                  <strong
                    className={`font-mono tabular-nums ${
                      estimatedTeaserDurationSec > 64 ? "text-amber-300" : "text-emerald-300"
                    }`}
                  >
                    {estimatedTeaserDurationSec.toFixed(1)} ثانیه
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setTeaserSections(DEFAULT_TEASER_SECTIONS(teaserSourceDuration))
                  }
                  className="text-cyan-300 hover:text-cyan-200"
                >
                  چیدمان استاندارد ۶۰ ثانیه‌ای
                </button>
              </div>
            </div>

            {/* Section Toggle & Start/End Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {teaserSections.map((sec) => (
                <div
                  key={sec.id}
                  className={`rounded-xl p-3 border transition-all space-y-2 ${
                    sec.enabled
                      ? "bg-emerald-500/12 border-emerald-400/45"
                      : "bg-[#060D17] border-white/10 opacity-75"
                  }`}
                >
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-bold text-white">
                      <input
                        type="checkbox"
                        checked={sec.enabled}
                        onChange={(e) =>
                          setTeaserSections((prev) =>
                            prev.map((x) =>
                              x.id === sec.id ? { ...x, enabled: e.target.checked } : x
                            )
                          )
                        }
                        className="accent-emerald-400 w-4 h-4"
                      />
                      <span>{sec.labelFa}</span>
                    </span>
                    <span className="text-[11px] font-mono text-amber-300 tabular-nums" dir="ltr">
                      {(sec.endSec - sec.startSec).toFixed(1)}s
                    </span>
                  </label>

                  <div className="grid grid-cols-2 gap-2 text-[11px]" dir="ltr">
                    <div>
                      <span className="text-slate-400 block mb-0.5">شروع (ثانیه)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={teaserSourceDuration}
                        value={sec.startSec}
                        onChange={(e) =>
                          setTeaserSections((prev) =>
                            prev.map((x) =>
                              x.id === sec.id
                                ? { ...x, startSec: Number(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 text-emerald-300 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">پایان (ثانیه)</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={teaserSourceDuration}
                        value={sec.endSec}
                        onChange={(e) =>
                          setTeaserSections((prev) =>
                            prev.map((x) =>
                              x.id === sec.id
                                ? { ...x, endSec: Number(e.target.value) || 0 }
                                : x
                            )
                          )
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 text-cyan-300 font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleBuildOneMinuteTeaser()}
              disabled={isBuildingTeaser || !teaserSourceBlob}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-amber-400 to-emerald-400 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isBuildingTeaser ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>در حال برش و کراس‌فید تیزر ۱ دقیقه‌ای...</span>
                </>
              ) : (
                <>
                  <Scissors className="w-4 h-4" />
                  <span>ساخت تیزر صوتی ۱ دقیقه‌ای (با فید نرم بین بخش‌ها)</span>
                </>
              )}
            </button>
          </section>

          <aside className="lg:col-span-5 portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2.5 border-b border-white/10">
              <AudioLines className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-bold text-white">
                پخش و دانلود تیزر ۱ دقیقه‌ای ساخته‌شده
              </h3>
            </div>

            {teaserResult ? (
              <div className="space-y-4">
                <WaveformPlayer
                  audioSource={teaserResult.base64}
                  mimeType={teaserResult.mimeType}
                  title={`تیزر ۱ دقیقه‌ای · ${songTitle}`}
                  subtitle="آماده استفاده در میکس ۴ ویدئو یا انتشار در شبکه‌های اجتماعی"
                  downloadFilename={`${songTitle || "teaser"}-1min.wav`}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void exportAudioAsFormat(
                        teaserResult.base64,
                        teaserResult.mimeType,
                        "mp3",
                        `${songTitle || "teaser"}-60s`
                      )
                    }
                    className="flex-1 h-10 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود MP3 تیزر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void exportAudioAsFormat(
                        teaserResult.base64,
                        teaserResult.mimeType,
                        "wav",
                        `${songTitle || "teaser"}-60s`
                      )
                    }
                    className="flex-1 h-10 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-bold text-white hover:bg-white/[0.12] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-300" />
                    <span>دانلود WAV تیزر</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setUseTeaserAsMontageAudio(true);
                    setSubTab("montage");
                  }}
                  className="w-full h-10 rounded-xl border border-amber-400/40 bg-amber-400/15 text-amber-200 text-xs font-bold hover:bg-amber-400/25 flex items-center justify-center gap-1.5"
                >
                  <Film className="w-4 h-4" />
                  <span>ارسال مستقیم تیزر به میکس ۴ ویدئو</span>
                </button>
              </div>
            ) : (
              <div className="portal-subsurface rounded-xl p-8 text-center space-y-2">
                <Scissors className="w-8 h-8 text-amber-400/60 mx-auto" />
                <p className="text-xs text-slate-300 font-semibold">
                  هنوز تیزری برش نخورده است
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  فایل آهنگ را انتخاب کنید و پس از تنظیم بخش‌های مقدمه، کورس و پایان‌بندی، دکمه ساخت تیزر را بزنید.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 3: 60s STORYBOARD & 8 CONTINUOUS FRAMES */}
      {subTab === "storyboard" && (
        <div className="space-y-5">
          <section className="portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  سناریوی ۶۰ ثانیه‌ای موزیک‌ویدئو و ۸ فریم پیوسته (۴ کلیپ ۱۵ ثانیه‌ای)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  برای هر کلیپ ۱۵ ثانیه‌ای، یک تصویر «فریم آغاز» و یک تصویر «فریم پایان» ساخته می‌شود تا پیوستگی نور و حرکت دوربین حفظ شود.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRefSheet((s) => !s)}
                  className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.04] text-xs text-slate-200 hover:text-white"
                >
                  {showRefSheet ? "بستن الگوی رفرنس" : "الگوی مرجع ۸ فریمی"}
                </button>

                <button
                  type="button"
                  onClick={handleGenerateStoryboard}
                  disabled={isGeneratingStoryboard}
                  className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                >
                  {isGeneratingStoryboard ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال طراحی سناریو...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>طراحی سناریو و ۸ پرامپت فریم</span>
                    </>
                  )}
                </button>

                {frames.length > 0 && (
                  <button
                    type="button"
                    onClick={handleGenerateAllEightFrames}
                    disabled={isGeneratingAllFrames}
                    className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                  >
                    {isGeneratingAllFrames ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>فریم {generatingFrameIdx || ""}...</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" />
                        <span>تولید همه ۸ تصویر ۱۶:۹</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {showRefSheet && (
              <div className="portal-subsurface rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold text-amber-300">
                  الگوی پیوستگی بصری (فریم‌های ۱ تا ۸ بدون کات‌های ناهماهنگ)
                </div>
                <img
                  src={CONTACT_SHEET_REFERENCE_URL}
                  alt="الگوی مرجع استوری‌بورد ۸ فریمی"
                  className="w-full max-h-[420px] object-contain rounded-xl bg-[#040810]"
                />
              </div>
            )}

            {scenarioFa && (
              <div className="portal-subsurface rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-bold text-emerald-300">
                  سناریوی ۶۰ ثانیه‌ای پیشنهادی:
                </div>
                <p className="text-xs text-slate-200 leading-7 whitespace-pre-line">
                  {scenarioFa}
                </p>
              </div>
            )}
          </section>

          {frames.length > 0 && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {framePairs.map((pair) => (
                <section
                  key={pair.clipIndex}
                  className="portal-3d-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="text-sm font-bold text-white">
                      کلیپ {pair.clipIndex.toLocaleString("fa-IR")} (۱۵ ثانیه)
                    </div>
                    <span className="text-xs font-mono text-cyan-300 tabular-nums" dir="ltr">
                      {pair.start?.timeRange || `Clip ${pair.clipIndex}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[pair.start, pair.end].map(
                      (frame) =>
                        frame && (
                          <div
                            key={frame.index}
                            className="portal-subsurface rounded-xl p-3 space-y-2.5 flex flex-col justify-between"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-amber-300">
                                  فریم {frame.index.toLocaleString("fa-IR")} ·{" "}
                                  {frame.role === "start" ? "شروع کلیپ" : "پایان کلیپ"}
                                </span>
                                {frame.imageDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadDataUrl(
                                        frame.imageDataUrl!,
                                        `frame-${frame.index}-${frame.role}.png`
                                      )
                                    }
                                    className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>دانلود</span>
                                  </button>
                                )}
                              </div>

                              <div className="text-xs font-bold text-white">
                                {frame.sceneTitleFa}
                              </div>
                              <p className="text-[11px] text-slate-400">
                                {frame.cameraNoteFa}
                              </p>

                              {frame.imageDataUrl ? (
                                <img
                                  src={frame.imageDataUrl}
                                  alt={frame.sceneTitleFa}
                                  className="w-full aspect-video object-cover rounded-lg border border-white/10"
                                />
                              ) : (
                                <div className="w-full aspect-video rounded-lg bg-[#040911] border border-dashed border-white/10 flex items-center justify-center text-[11px] text-slate-500">
                                  تصویر ۱۶:۹ آماده تولید
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void generateSingleFrameImage(frame.index)}
                              disabled={generatingFrameIdx === frame.index}
                              className="w-full h-8 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-[11px] font-bold hover:bg-emerald-500/22 disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                              {generatingFrameIdx === frame.index ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>در حال ساخت...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>
                                    {frame.imageDataUrl ? "بازتولید" : "ساخت تصویر فریم"}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        )
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: 4-VIDEO CLEAN MONTAGE MIXER + AUDIO SYNC + MP4 */}
      {subTab === "montage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="pb-2 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                میکسر تمیز ۴ ویدئو + هماهنگ‌ساز صدا و ترنزیشن سینمایی
              </h2>
              <p className="text-xs text-slate-400">
                ۴ کلیپ ۱۵ ثانیه‌ای را با دیزالو نرم و تیتراژ آغازین/جمله پایانی روی آهنگ یا تیزر ۱ دقیقه‌ای با دقت ۵۰ میلی‌ثانیه سینک کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={montageVideosInputRef}
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                onChange={(e) => handleMontageVideosSelect(e.target.files)}
              />
              <button
                type="button"
                onClick={() => montageVideosInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>انتخاب ۱ تا ۴ ویدئو (۰ تا ۶۰ ثانیه)</span>
              </button>

              {videoFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setVideoFiles([])}
                  className="h-10 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 text-xs font-semibold hover:bg-rose-500/20"
                >
                  پاک‌کردن لیست
                </button>
              )}
            </div>

            {videoFiles.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {videoFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="portal-subsurface rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {file.name}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {(file.size / (1024 * 1024)).toFixed(1)} MB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setVideoFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Background Music / Teaser Selection + Offset + Transition */}
            <div className="portal-subsurface rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <Music2 className="w-4 h-4" />
                  <span>موسیقی متن موزیک‌ویدئو</span>
                </div>
                <div className="flex items-center gap-2">
                  {teaserResult && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAudioFile(null);
                        setUseTeaserAsMontageAudio((v) => !v);
                      }}
                      className={`h-8 px-3 rounded-lg border text-[11px] font-bold transition-colors ${
                        useTeaserAsMontageAudio && !customAudioFile
                          ? "bg-amber-400 text-slate-950 border-amber-300"
                          : "border-amber-400/35 bg-amber-400/12 text-amber-200"
                      }`}
                    >
                      تیزر ۱ دقیقه‌ای پروژه
                    </button>
                  )}

                  <input
                    ref={montageAudioInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setCustomAudioFile(f);
                        setUseTeaserAsMontageAudio(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => montageAudioInputRef.current?.click()}
                    className="h-8 px-3 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] text-slate-200 hover:text-white"
                  >
                    {customAudioFile
                      ? `آپلودشده: ${customAudioFile.name}`
                      : "آپلود آهنگ (MP3/WAV)"}
                  </button>
                </div>
              </div>

              {playableVersions.length > 0 && !customAudioFile && !useTeaserAsMontageAudio && (
                <select
                  value={selectedAudioVersionId}
                  onChange={(e) => setSelectedAudioVersionId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#050A12] border border-white/10 text-xs text-white"
                >
                  {playableVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      نسخه {v.versionNumber} · {v.title} ({v.sourceEngine})
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-slate-300">
                    نوع اتصال بین ۴ کلیپ (Transition)
                  </span>
                  <select
                    value={transitionStyle}
                    onChange={(e) =>
                      setTransitionStyle(
                        e.target.value as "cross_dissolve" | "cinematic_fade" | "zoom_blend"
                      )
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#050A12] border border-white/10 text-xs text-white"
                  >
                    <option value="cross_dissolve">دیزالو نرم پیوسته (Cross Dissolve)</option>
                    <option value="zoom_blend">دیزالو + حرکت زوم آرام (Zoom Blend)</option>
                    <option value="cinematic_fade">فید مشکی سینمایی (Cinematic Fade)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">
                      تنظیم تاخیر/تقدم صدا با تصویر
                    </span>
                    <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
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
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            </div>

            {/* Closing Quote & Placement */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  جمله یا ۱ بیت شعر ماندگار در پایان ویدئو
                </label>
                <input
                  type="text"
                  value={closingQuote}
                  onChange={(e) => setClosingQuote(e.target.value)}
                  placeholder="مثلاً: مرا از حبس و از زندان نترسانید..."
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-300 font-semibold">محل جمله:</span>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
                    {[
                      { id: "center", label: "وسط تصویر" },
                      { id: "bottom", label: "پایین تصویر" },
                    ].map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setQuotePlacement(pos.id as "center" | "bottom")}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                          quotePlacement === pos.id
                            ? "bg-amber-400/20 text-amber-300"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRenderMontage()}
                  disabled={isRenderingMontage || videoFiles.length === 0}
                  className="h-11 px-5 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                >
                  {isRenderingMontage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال رندر ({montageProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4" />
                      <span>رندر ویدئو کلیپ نهایی MP4/WebM</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isRenderingMontage && (
              <div className="portal-subsurface rounded-xl p-3 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-emerald-300 font-semibold">{montageStageFa}</span>
                  <span className="font-mono text-white tabular-nums">{montageProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${montageProgress}%` }}
                    className="h-full bg-gradient-to-l from-emerald-400 to-amber-400 transition-all"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Montage Preview Result */}
          <aside className="lg:col-span-5 portal-3d-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">پیش‌نمایش موزیک‌ویدئوی نهایی</span>
              {renderedVideoBlob && (
                <button
                  type="button"
                  onClick={() => {
                    const ext = renderedVideoBlob.type.includes("mp4") ? "mp4" : "webm";
                    downloadBlobFile(
                      renderedVideoBlob,
                      `${songTitle || "music-video"}-milad.${ext}`
                    );
                  }}
                  className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold hover:bg-emerald-400 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    دانلود {renderedVideoBlob.type.includes("mp4") ? "MP4" : "WebM"}
                  </span>
                </button>
              )}
            </div>

            {renderedVideoUrl ? (
              <video
                src={renderedVideoUrl}
                controls
                className="w-full aspect-video rounded-xl bg-black border border-white/10"
              />
            ) : (
              <div className="w-full aspect-video rounded-xl portal-subsurface flex flex-col items-center justify-center text-center p-6 space-y-2">
                <Film className="w-9 h-9 text-cyan-400/70" />
                <p className="text-xs text-slate-300 font-semibold">
                  کلیپ‌های ۴ گانه را اضافه کرده و دکمه رندر را بزنید
                </p>
                <p className="text-[11px] text-slate-400">
                  تیتراژ آغازین «{songTitle}»، «{artistCredit}» و جمله پایانی شما با فید سینمایی روی خروجی MP4/WebM رندر می‌شوند.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
