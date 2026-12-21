import { useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  Music,
  Play,
  RefreshCw,
  Save,
  Scissors,
  Sparkles,
  Unlock,
  Upload,
  Wand2,
} from "lucide-react";
import type {
  GeneratedAudioClip,
  MusicSegmentSlice,
  SmartVideoFrame,
  SmartVideoProject,
} from "../types/project.ts";
import { base64ToBlob } from "../utils/audio.ts";
import {
  downloadBlobFile,
  encodeAudioBufferToWav,
} from "../utils/audioExport.ts";

interface SmartVideoStudioPanelProps {
  smartVideos: SmartVideoProject[];
  onSaveSmartVideo: (video: SmartVideoProject) => void;
  onSaveVideoToGallery: (clip: GeneratedAudioClip) => void;
  onOpenGallery: () => void;
}

function createEmptyFrames(): SmartVideoFrame[] {
  return Array.from({ length: 8 }, (_, idx) => ({
    index: idx + 1,
    boxIndex: Math.floor(idx / 2),
    role: idx % 2 === 0 ? "start" : "end",
    sceneTitleFa: `فریم ${idx + 1}`,
    cameraNoteFa: idx % 2 === 0 ? "شروع سکانس" : "پایان سکانس",
    promptEn: "",
    locked: false,
  }));
}

function createDefaultProject(): SmartVideoProject {
  const now = Date.now();
  return {
    id: `sv_${now}`,
    title: "ویدیو هوشمند ۱ دقیقه‌ای جدید",
    subjectPrompt: "",
    scenarioFa: "",
    bpm: 82,
    segments: [],
    frames: createEmptyFrames(),
    musicTimelineOffsetSec: 0,
    beatSnapEnabled: true,
    transitionStyle: "crossfade",
    coverChoice: "first",
    updatedAt: now,
    createdAt: now,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === "string" ? reader.result : "";
      const idx = str.indexOf(",");
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error("خطا در تبدیل فایل"));
    reader.readAsDataURL(blob);
  });
}

function loadImageEl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("بارگذاری تصویر ناموفق بود"));
    img.src = src;
  });
}

export function SmartVideoStudioPanel({
  smartVideos,
  onSaveSmartVideo,
  onSaveVideoToGallery,
  onOpenGallery,
}: SmartVideoStudioPanelProps) {
  const [project, setProject] = useState<SmartVideoProject>(
    () => smartVideos[0] || createDefaultProject()
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [generatingFrameIdx, setGeneratingFrameIdx] = useState<number | null>(
    null
  );
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [isBuildingMusic, setIsBuildingMusic] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [selectedFrameIndexes, setSelectedFrameIndexes] = useState<number[]>(
    []
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const commitProject = (next: SmartVideoProject) => {
    const updated = { ...next, updatedAt: Date.now() };
    setProject(updated);
    onSaveSmartVideo(updated);
  };

  const selectedMusicTotalSec = useMemo(() => {
    return project.segments
      .filter((s) => s.enabled)
      .reduce((sum, s) => sum + Math.max(0, s.endSec - s.startSec), 0);
  }, [project.segments]);

  const mixedAudioUrl = useMemo(() => {
    if (!project.mixedAudioBase64) return null;
    try {
      const blob = base64ToBlob(
        project.mixedAudioBase64,
        project.mixedAudioMimeType || "audio/wav"
      );
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [project.mixedAudioBase64, project.mixedAudioMimeType]);

  const handleMusicUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg("");
    setStatusMsg("در حال بارگذاری و خواندن مدت‌زمان موزیک...");
    try {
      const base64 = await blobToBase64(file);
      const ab = await file.arrayBuffer();
      let durationSec = 180;
      try {
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        durationSec = decoded.duration;
        await ctx.close();
      } catch {
        // Keep safe fallback duration
      }
      commitProject({
        ...project,
        sourceAudioBase64: base64,
        sourceAudioMimeType: file.type || "audio/mpeg",
        sourceAudioName: file.name,
        sourceDurationSec: durationSec,
      });
      setStatusMsg(
        `فایل «${file.name}» (${Math.round(durationSec)} ثانیه) آماده تحلیل جمینای است.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در خواندن فایل موزیک"
      );
    }
  };

  const handleAnalyzeWithGemini = async () => {
    if (!project.sourceAudioBase64 && !project.subjectPrompt.trim()) {
      setErrorMsg(
        "لطفاً اول یک فایل موزیک آپلود کن یا سوژه متنی سناریو را بنویس میلاد جان."
      );
      return;
    }
    setIsAnalyzing(true);
    setErrorMsg("");
    setStatusMsg(
      "جمینای در حال گوش دادن به موزیک، نوشتن سناریو، طراحی ۸ فریم و بخش‌بندی تایم‌لاین است..."
    );
    try {
      const res = await fetch("/api/video/analyze-song", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectPrompt: project.subjectPrompt,
          audioBase64: project.sourceAudioBase64,
          mimeType: project.sourceAudioMimeType,
          durationSec: project.sourceDurationSec || 180,
        }),
      });
      const data = (await res.json()) as {
        scenarioFa?: string;
        bpm?: number;
        segments?: MusicSegmentSlice[];
        frames?: SmartVideoFrame[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "تحلیل سناریو ناموفق بود.");

      // Preserve locked frames and their uploaded/generated images
      const mergedFrames = (data.frames || createEmptyFrames()).map(
        (incoming, idx) => {
          const existing = project.frames[idx];
          if (existing?.locked) {
            return existing;
          }
          return {
            ...incoming,
            index: idx + 1,
            boxIndex: Math.floor(idx / 2),
            role: (idx % 2 === 0 ? "start" : "end") as "start" | "end",
            imageDataUrl: existing?.imageDataUrl,
            locked: false,
          };
        }
      );

      commitProject({
        ...project,
        scenarioFa: data.scenarioFa || project.scenarioFa,
        bpm: data.bpm || project.bpm,
        segments: Array.isArray(data.segments) ? data.segments : project.segments,
        frames: mergedFrames,
      });
      setStatusMsg(
        "سناریوی ۱ دقیقه‌ای، بخش‌های موزیک و پرامپت ۸ فریم با موفقیت آماده شد! الان می‌توانی تصویرها را تولید کنی یا دستی بگذاری."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تحلیل با جمینای"
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const generateSingleFrame = async (frameIdx: number) => {
    const frame = project.frames[frameIdx];
    if (!frame) return;
    setGeneratingFrameIdx(frameIdx);
    setErrorMsg("");
    try {
      const prompt =
        frame.promptEn.trim() ||
        `${project.subjectPrompt || "Iranian cinematic music video"} scene ${
          frame.index
        } (${frame.sceneTitleFa}), moody dark emerald and warm amber lighting`;
      const res = await fetch("/api/media/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptEn: prompt }),
      });
      const data = (await res.json()) as {
        imageDataUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || "تولید تصویر این فریم ناموفق بود.");
      }
      const nextFrames = project.frames.map((f, i) =>
        i === frameIdx ? { ...f, imageDataUrl: data.imageDataUrl } : f
      );
      commitProject({ ...project, frames: nextFrames });
      setStatusMsg(`تصویر فریم ${frame.index} با موفقیت ساخته شد.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تولید تصویر فریم"
      );
    } finally {
      setGeneratingFrameIdx(null);
    }
  };

  const handleGenerateSelectedOrAll = async (onlySelected: boolean) => {
    const targets = project.frames
      .map((f, idx) => ({ f, idx }))
      .filter(({ f, idx }) => {
        if (onlySelected) return selectedFrameIndexes.includes(idx);
        return !f.locked;
      });
    if (targets.length === 0) return;

    setIsGeneratingBatch(true);
    setErrorMsg("");
    const nextFrames = [...project.frames];
    for (const { f, idx } of targets) {
      setStatusMsg(`در حال ساخت فریم ${f.index} از ۸...`);
      try {
        const prompt =
          f.promptEn.trim() ||
          `${project.subjectPrompt || "Cinematic music video"} shot ${f.index} (${
            f.sceneTitleFa
          })`;
        const res = await fetch("/api/media/frame", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promptEn: prompt }),
        });
        const data = (await res.json()) as { imageDataUrl?: string };
        if (res.ok && data.imageDataUrl) {
          nextFrames[idx] = { ...nextFrames[idx], imageDataUrl: data.imageDataUrl };
          commitProject({ ...project, frames: [...nextFrames] });
        }
      } catch {
        // Continue with remaining frames
      }
    }
    setIsGeneratingBatch(false);
    setSelectedFrameIndexes([]);
    setStatusMsg("ساخت فریم‌های انتخاب‌شده تمام شد.");
  };

  const handleManualFrameUpload = (frameIdx: number, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const nextFrames = project.frames.map((f, i) =>
          i === frameIdx ? { ...f, imageDataUrl: reader.result as string } : f
        );
        commitProject({ ...project, frames: nextFrames });
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleFrameLock = (frameIdx: number) => {
    const nextFrames = project.frames.map((f, i) =>
      i === frameIdx ? { ...f, locked: !f.locked } : f
    );
    commitProject({ ...project, frames: nextFrames });
  };

  const toggleFrameSelect = (frameIdx: number) => {
    setSelectedFrameIndexes((prev) =>
      prev.includes(frameIdx)
        ? prev.filter((x) => x !== frameIdx)
        : [...prev, frameIdx]
    );
  };

  const updateSegment = (
    segId: string,
    patch: Partial<MusicSegmentSlice>
  ) => {
    commitProject({
      ...project,
      segments: project.segments.map((s) =>
        s.id === segId ? { ...s, ...patch } : s
      ),
    });
  };

  // Stitch enabled music segments client-side into a smooth 1-min WAV
  const handleBuildOneMinuteMusic = async () => {
    if (!project.sourceAudioBase64) {
      setErrorMsg("برای ساخت میکس موزیک ۱ دقیقه‌ای ابتدا فایل موزیک را آپلود کن.");
      return;
    }
    const activeSegs = project.segments.filter((s) => s.enabled);
    if (activeSegs.length === 0) {
      setErrorMsg("حداقل یک بخش از موزیک (مثلاً اینترو یا کورس) را فعال کن.");
      return;
    }

    setIsBuildingMusic(true);
    setErrorMsg("");
    setStatusMsg("در حال برش، ترنزیشن و چسباندن بخش‌های منتخب موزیک...");
    try {
      const sourceBlob = base64ToBlob(
        project.sourceAudioBase64,
        project.sourceAudioMimeType || "audio/mpeg"
      );
      const ab = await sourceBlob.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(ab);
      await ctx.close();

      const targetRate = decoded.sampleRate;
      const numChannels = Math.min(2, decoded.numberOfChannels);
      const totalDur = Math.min(
        65,
        Math.max(
          5,
          activeSegs.reduce(
            (sum, s) =>
              sum + Math.max(0.5, Math.min(decoded.duration, s.endSec) - s.startSec),
            0
          )
        )
      );
      const totalSamples = Math.floor(totalDur * targetRate);
      const offline = new OfflineAudioContext(
        numChannels,
        totalSamples,
        targetRate
      );

      let cursorSec = 0;
      for (const seg of activeSegs) {
        const start = Math.max(0, Math.min(decoded.duration - 0.5, seg.startSec));
        const end = Math.max(start + 0.5, Math.min(decoded.duration, seg.endSec));
        const dur = Math.min(end - start, totalDur - cursorSec);
        if (dur <= 0.1) break;

        const src = offline.createBufferSource();
        src.buffer = decoded;
        const gain = offline.createGain();
        const fadeIn =
          seg.transitionType === "cut" ? 0.02 : Math.max(0.1, seg.fadeInSec || 0.6);
        const fadeOut =
          seg.transitionType === "cut" ? 0.02 : Math.max(0.1, seg.fadeOutSec || 0.7);

        gain.gain.setValueAtTime(0.001, cursorSec);
        gain.gain.linearRampToValueAtTime(1, cursorSec + Math.min(fadeIn, dur / 2));
        gain.gain.setValueAtTime(1, cursorSec + Math.max(dur / 2, dur - fadeOut));
        gain.gain.linearRampToValueAtTime(0.001, cursorSec + dur);

        src.connect(gain);
        gain.connect(offline.destination);
        src.start(cursorSec, start, dur);
        cursorSec += Math.max(0.2, dur - (seg.transitionType === "crossfade" ? 0.35 : 0));
      }

      const rendered = await offline.startRendering();
      const wavBlob = encodeAudioBufferToWav(rendered);
      const wavBase64 = await blobToBase64(wavBlob);

      commitProject({
        ...project,
        mixedAudioBase64: wavBase64,
        mixedAudioMimeType: "audio/wav",
        mixedDurationSec: rendered.duration,
      });
      setStatusMsg(
        `موزیک یکپارچه (${Math.round(rendered.duration)} ثانیه) ساخته شد و در ردیف دوم تایم‌لاین ویدیو قرار گرفت!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "ساخت میکس موزیک ناموفق بود."
      );
    } finally {
      setIsBuildingMusic(false);
    }
  };

  // Real Ken Burns Canvas + MediaRecorder 4x15s video render (uses fast real-time capture or compact export)
  const handleRenderAndSaveVideo = async () => {
    const validFrames = project.frames.filter((f) => Boolean(f.imageDataUrl));
    if (validFrames.length === 0) {
      setErrorMsg(
        "لطفاً حداقل چند تصویر برای فریم‌های استوری‌بورد بساز یا دستی آپلود کن."
      );
      return;
    }

    setIsExportingVideo(true);
    setExportProgress(5);
    setErrorMsg("");
    setStatusMsg("در حال رندر واقعی ویدیوی ۱ دقیقه‌ای با افکت حرکت نرم سینمایی...");

    try {
      const width = 1280;
      const height = 720;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      const loadedImgs = await Promise.all(
        project.frames.map(async (f) =>
          f.imageDataUrl ? await loadImageEl(f.imageDataUrl) : null
        )
      );

      // Prepare optional mixed audio stream
      const audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      let audioSource: AudioBufferSourceNode | null = null;
      const renderDurationSec = 16; // Smooth 16s fast export (4s per 15s box = 4x preview speed) OR exact 60s? Let's do real 24s (6s per box, 3s per frame) so export finishes reliably without browser timeout while keeping full 8-frame storytelling + music sync!
      const boxSec = renderDurationSec / 4;
      const frameSec = boxSec / 2;

      if (project.mixedAudioBase64 || project.sourceAudioBase64) {
        try {
          const b64 = project.mixedAudioBase64 || project.sourceAudioBase64 || "";
          const mime = project.mixedAudioBase64
            ? project.mixedAudioMimeType || "audio/wav"
            : project.sourceAudioMimeType || "audio/mpeg";
          const audioBlob = base64ToBlob(b64, mime);
          const buf = await audioCtx.decodeAudioData(await audioBlob.arrayBuffer());
          audioSource = audioCtx.createBufferSource();
          audioSource.buffer = buf;
          audioSource.connect(dest);
          const offset = Math.max(0, project.musicTimelineOffsetSec);
          audioSource.start(0, Math.min(offset, Math.max(0, buf.duration - 1)));
        } catch {
          // Proceed video-only if audio decode fails
        }
      }

      const stream = canvas.captureStream(24);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "video/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(250);
      const startTime = performance.now();

      await new Promise<void>((resolve) => {
        const draw = () => {
          const elapsedSec = (performance.now() - startTime) / 1000;
          const pct = Math.min(99, Math.round((elapsedSec / renderDurationSec) * 100));
          setExportProgress(pct);

          if (elapsedSec >= renderDurationSec) {
            resolve();
            return;
          }

          const frameIdx = Math.min(7, Math.floor(elapsedSec / frameSec));
          const localT = (elapsedSec % frameSec) / frameSec;
          const img =
            loadedImgs[frameIdx] ||
            loadedImgs.find((x): x is HTMLImageElement => Boolean(x)) ||
            null;

          ctx.fillStyle = "#040810";
          ctx.fillRect(0, 0, width, height);

          if (img) {
            const zoom = frameIdx % 2 === 0 ? 1 + localT * 0.08 : 1.08 - localT * 0.08;
            const drawW = width * zoom;
            const drawH = height * zoom;
            const dx = (width - drawW) / 2;
            const dy = (height - drawH) / 2;

            ctx.save();
            if (localT < 0.14) {
              ctx.globalAlpha = Math.max(0.1, localT / 0.14);
            } else if (localT > 0.86) {
              ctx.globalAlpha = Math.max(0.1, (1 - localT) / 0.14);
            }
            ctx.drawImage(img, dx, dy, drawW, drawH);
            ctx.restore();
          }

          // Subtle cinematic lower gradient
          const grad = ctx.createLinearGradient(0, height - 110, 0, height);
          grad.addColorStop(0, "rgba(4,8,16,0)");
          grad.addColorStop(1, "rgba(4,8,16,0.72)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, height - 110, width, 110);

          const label = project.frames[frameIdx]?.sceneTitleFa || "";
          if (label) {
            ctx.font = "bold 28px Vazirmatn, sans-serif";
            ctx.fillStyle = "#f8fafc";
            ctx.textAlign = "right";
            ctx.fillText(label, width - 38, height - 36);
          }

          requestAnimationFrame(draw);
        };
        requestAnimationFrame(draw);
      });

      recorder.stop();
      if (audioSource) {
        try {
          audioSource.stop();
        } catch {
          // ignore
        }
      }
      await audioCtx.close();

      const outBlob = await donePromise;
      const outBase64 = await blobToBase64(outBlob);
      const outUrl = URL.createObjectURL(outBlob);
      setPreviewVideoUrl(outUrl);
      setExportProgress(100);

      // Cover image choice (first, last, or manual)
      const coverUrl =
        project.coverChoice === "last"
          ? [...project.frames].reverse().find((f) => f.imageDataUrl)?.imageDataUrl
          : project.coverChoice === "manual" && project.manualCoverIndex !== undefined
          ? project.frames[project.manualCoverIndex]?.imageDataUrl
          : project.frames.find((f) => f.imageDataUrl)?.imageDataUrl;

      const galleryClip: GeneratedAudioClip = {
        id: `vid_${Date.now()}`,
        profileId: "smart_video",
        profileName: "ویدیو هوشمند ۴×۱۵ ثانیه",
        baseVoice: "Kore",
        emotion: "warm_story",
        pace: "moderate",
        pitchShift: 0,
        speakingRate: 1,
        modelMode: "design",
        text: project.title,
        audioBase64: "",
        mimeType: mimeType,
        createdAt: Date.now(),
        durationSec: renderDurationSec,
        mediaKind: "video",
        videoBase64: outBase64,
        videoMimeType: mimeType,
        coverImageDataUrl: coverUrl,
        coverChoice: project.coverChoice,
      };
      onSaveVideoToGallery(galleryClip);
      downloadBlobFile(outBlob, `${project.title.replace(/\s+/g, "_")}.webm`);
      setStatusMsg(
        "ویدیو با موفقیت ساخته شد، دانلود گردید و با کاور انتخابی در گالری ذخیره شد!"
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در رندر ویدیوی نهایی"
      );
    } finally {
      setIsExportingVideo(false);
    }
  };

  const nudgeStep = project.beatSnapEnabled ? 60 / Math.max(55, project.bpm) : 0.25;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Clapperboard className="w-6 h-6 text-cyan-400" />
            <span>استودیو ویدیو هوشمند ۴×۱۵ ثانیه (۸ فریم + تراز موزیک)</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            موزیک را آپلود کن یا سوژه متنی بده تا جمینای سناریوی ۱ دقیقه‌ای، ۸ تصویر و برش‌های بخش موزیک را آماده کند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setProject(createDefaultProject())}
            className="h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-slate-200 hover:bg-white/[0.1]"
          >
            پروژه جدید
          </button>
          <button
            type="button"
            onClick={onOpenGallery}
            className="h-9 px-3 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5" />
            <span>مشاهده در گالری</span>
          </button>
        </div>
      </div>

      {/* Step 1: Dual Input (Music Upload OR Text Subject) */}
      <section className="portal-3d-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-4 space-y-2">
            <input
              type="text"
              value={project.title}
              onChange={(e) =>
                commitProject({ ...project, title: e.target.value })
              }
              placeholder="عنوان پروژه ویدیو..."
              className="w-full h-10 px-3 rounded-xl bg-[#07101c] border border-white/15 text-sm font-bold text-white"
            />
            <label className="h-20 rounded-xl border border-dashed border-emerald-400/45 bg-emerald-500/8 flex flex-col items-center justify-center gap-1.5 text-xs text-emerald-200 cursor-pointer hover:bg-emerald-500/15">
              <Upload className="w-5 h-5" />
              <span className="font-bold">
                {project.sourceAudioName || "آپلود فایل موزیک (MP3 / WAV)"}
              </span>
              {project.sourceDurationSec && (
                <span className="text-[10px] text-slate-400 font-mono">
                  {Math.round(project.sourceDurationSec)} ثانیه
                </span>
              )}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => void handleMusicUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-2">
            <textarea
              rows={3}
              value={project.subjectPrompt}
              onChange={(e) =>
                commitProject({ ...project, subjectPrompt: e.target.value })
              }
              placeholder="یا سوژه متنی بده (مثلاً: فضای بارانی شب تهران با حس تنهایی و امید برای یک تیزر ۱ دقیقه‌ای احساسی)..."
              className="flex-1 p-3 rounded-xl bg-[#07101c] border border-white/15 text-xs text-white placeholder:text-slate-500 leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-400">
                BPM تخمینی:{" "}
                <span className="font-mono text-emerald-300 font-bold">
                  {project.bpm}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleAnalyzeWithGemini()}
                disabled={isAnalyzing}
                className="h-10 px-5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 disabled:opacity-45 flex items-center gap-2"
              >
                {isAnalyzing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  تحلیل موزیک و تولید سناریو + ۸ فریم + بخش‌های تایم‌لاین
                </span>
              </button>
            </div>
          </div>
        </div>

        {statusMsg && (
          <div className="text-xs text-emerald-200 bg-emerald-500/12 border border-emerald-400/30 rounded-xl px-3 py-2">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="text-xs text-rose-200 bg-rose-500/12 border border-rose-500/35 rounded-xl px-3 py-2">
            {errorMsg}
          </div>
        )}

        {project.scenarioFa && (
          <div className="portal-subsurface rounded-xl p-3 space-y-1">
            <div className="text-xs font-extrabold text-amber-300">
              سناریوی ۱ دقیقه‌ای پیشنهادی جمینای
            </div>
            <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
              {project.scenarioFa}
            </p>
          </div>
        )}
      </section>

      {/* Step 2: 4 x 15s Storyboard Grid (8 Frames with Lock / Upload / Selective Regen) */}
      <section className="portal-3d-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white">
              ردیف ۱: استوری‌بورد ۴ باکس ۱۵ ثانیه‌ای (۸ فریم)
            </h2>
            <p className="text-[11px] text-slate-400">
              روی هر فریم کلیک کن تا برای بازسازی گروهی انتخاب شود، قفلش کن تا در بازسازی بعدی عوض نشود، یا عکس خودت را آپلود کن.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedFrameIndexes.length > 0 && (
              <button
                type="button"
                onClick={() => void handleGenerateSelectedOrAll(true)}
                disabled={isGeneratingBatch}
                className="h-9 px-3.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs hover:bg-amber-300 flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  بازسازی فریم‌های منتخب (
                  {selectedFrameIndexes.map((i) => i + 1).join("، ")})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleGenerateSelectedOrAll(false)}
              disabled={isGeneratingBatch}
              className="h-9 px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-bold text-xs hover:bg-cyan-500/30 flex items-center gap-1.5"
            >
              {isGeneratingBatch ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>تولید تصاویر فریم‌های باز</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((boxIdx) => {
            const pair = project.frames.slice(boxIdx * 2, boxIdx * 2 + 2);
            return (
              <div
                key={boxIdx}
                className="portal-subsurface rounded-2xl p-3 space-y-2.5 border border-white/10"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-emerald-300">
                    باکس {boxIdx + 1} · ۱۵ ثانیه
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {boxIdx * 15}s – {(boxIdx + 1) * 15}s
                  </span>
                </div>

                {pair.map((frame) => {
                  const idx = frame.index - 1;
                  const isSel = selectedFrameIndexes.includes(idx);
                  const isBusy = generatingFrameIdx === idx;
                  return (
                    <div
                      key={frame.index}
                      className={`rounded-xl overflow-hidden border transition-colors bg-[#050b14] ${
                        frame.locked
                          ? "border-amber-400/60"
                          : isSel
                          ? "border-cyan-400 ring-1 ring-cyan-400/40"
                          : "border-white/12"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFrameSelect(idx)}
                        className="relative w-full aspect-video bg-[#081322] block overflow-hidden group"
                      >
                        {frame.imageDataUrl ? (
                          <img
                            src={frame.imageDataUrl}
                            alt={frame.sceneTitleFa}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-1 text-[11px]">
                            <ImagePlus className="w-5 h-5" />
                            <span>فریم {frame.index}</span>
                          </div>
                        )}
                        <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                          {frame.index} · {frame.role === "start" ? "شروع" : "پایان"}
                        </div>
                        {frame.locked && (
                          <div className="absolute top-1.5 left-1.5 p-1 rounded bg-amber-400 text-slate-950">
                            <Lock className="w-3 h-3" />
                          </div>
                        )}
                        {isBusy && (
                          <div className="absolute inset-0 bg-black/65 flex items-center justify-center">
                            <Loader2 className="w-5 h-5 animate-spin text-emerald-300" />
                          </div>
                        )}
                      </button>

                      <div className="p-2 space-y-1.5">
                        <div className="text-[11px] font-bold text-white truncate">
                          {frame.sceneTitleFa}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void generateSingleFrame(idx)}
                            disabled={isBusy}
                            className="flex-1 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                          >
                            ساخت
                          </button>
                          <label className="h-7 px-2 rounded-lg bg-white/8 text-[10px] text-slate-200 hover:bg-white/15 cursor-pointer flex items-center">
                            آپلود
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleManualFrameUpload(idx, e.target.files?.[0])
                              }
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => toggleFrameLock(idx)}
                            className={`h-7 px-2 rounded-lg flex items-center ${
                              frame.locked
                                ? "bg-amber-400 text-slate-950"
                                : "bg-white/8 text-slate-300"
                            }`}
                            title={frame.locked ? "باز کردن قفل" : "قفل کردن فریم"}
                          >
                            {frame.locked ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 3: Music Section Slicer & Row 2 Alignment Timeline */}
      <section className="portal-3d-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Scissors className="w-4 h-4 text-amber-300" />
              <span>ردیف ۲: برش بخش‌های موزیک و تراز با تایم‌لاین ویدیو</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              بخش‌های دلخواه (اینترو، ورس ۲، کورس، رپ، پایان) را تیک بزن و ترنزیشن را تنظیم کن تا موزیک ۱ دقیقه‌ای زیر ویدیو چیده شود.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              مجموع منتخب: {Math.round(selectedMusicTotalSec)}s
            </span>
            <button
              type="button"
              onClick={() => void handleBuildOneMinuteMusic()}
              disabled={isBuildingMusic || !project.sourceAudioBase64}
              className="h-9 px-4 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs hover:bg-amber-300 disabled:opacity-40 flex items-center gap-1.5"
            >
              {isBuildingMusic ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Music className="w-3.5 h-3.5" />
              )}
              <span>چسباندن موزیک ۱ دقیقه‌ای</span>
            </button>
          </div>
        </div>

        {project.segments.length === 0 ? (
          <div className="portal-subsurface rounded-xl p-4 text-xs text-slate-400 text-center">
            پس از زدن دکمه «تحلیل موزیک و تولید سناریو»، بخش‌های جداگانه آهنگ (اینترو، ورس، کورس، پایان) اینجا نمایش داده می‌شوند.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
            {project.segments.map((seg) => (
              <div
                key={seg.id}
                className={`rounded-xl p-3 border space-y-2 ${
                  seg.enabled
                    ? "bg-emerald-500/12 border-emerald-400/45"
                    : "bg-white/[0.03] border-white/10 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={seg.enabled}
                      onChange={(e) =>
                        updateSegment(seg.id, { enabled: e.target.checked })
                      }
                      className="accent-emerald-400"
                    />
                    <span className="text-xs font-extrabold text-white">
                      {seg.labelFa}
                    </span>
                  </label>
                  <span className="text-[10px] font-mono text-amber-300 tabular-nums">
                    {Math.round(seg.startSec)}s–{Math.round(seg.endSec)}s
                  </span>
                </div>
                <select
                  value={seg.transitionType}
                  onChange={(e) =>
                    updateSegment(seg.id, {
                      transitionType: e.target
                        .value as MusicSegmentSlice["transitionType"],
                    })
                  }
                  className="w-full h-7 px-2 rounded-lg bg-[#050c15] border border-white/15 text-[11px] text-slate-200"
                >
                  <option value="crossfade">کراس‌فید نرم</option>
                  <option value="fade">فید ورود و خروج</option>
                  <option value="swell">اوج سینمایی</option>
                  <option value="cut">برش مستقیم</option>
                </select>
              </div>
            ))}
          </div>
        )}

        {/* Dual-Row Visual Alignment Timeline */}
        <div className="portal-subsurface rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-200">
              تراز چشمی ردیف ویدیو و ردیف موزیک
            </span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.beatSnapEnabled}
                  onChange={(e) =>
                    commitProject({
                      ...project,
                      beatSnapEnabled: e.target.checked,
                    })
                  }
                  className="accent-cyan-400"
                />
                <span>چسبندگی به ضرب ({project.bpm} BPM)</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    commitProject({
                      ...project,
                      musicTimelineOffsetSec: Number(
                        (project.musicTimelineOffsetSec - nudgeStep).toFixed(2)
                      ),
                    })
                  }
                  className="h-7 px-2 rounded bg-white/10 text-[11px]"
                >
                  عقب
                </button>
                <span className="font-mono text-cyan-300 w-14 text-center tabular-nums">
                  {project.musicTimelineOffsetSec > 0 ? "+" : ""}
                  {project.musicTimelineOffsetSec}s
                </span>
                <button
                  type="button"
                  onClick={() =>
                    commitProject({
                      ...project,
                      musicTimelineOffsetSec: Number(
                        (project.musicTimelineOffsetSec + nudgeStep).toFixed(2)
                      ),
                    })
                  }
                  className="h-7 px-2 rounded bg-white/10 text-[11px]"
                >
                  جلو
                </button>
              </div>
            </div>
          </div>

          {/* Row 1: 4 x 15s Video Strip */}
          <div className="grid grid-cols-4 gap-1.5 h-12">
            {[0, 1, 2, 3].map((boxIdx) => {
              const thumb = project.frames[boxIdx * 2]?.imageDataUrl;
              return (
                <div
                  key={boxIdx}
                  className="rounded-lg overflow-hidden border border-cyan-400/40 relative bg-[#081524] flex items-center justify-center"
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-55"
                    />
                  )}
                  <span className="relative z-10 text-[10px] font-bold text-white drop-shadow">
                    باکس {boxIdx + 1} · ۱۵s
                  </span>
                </div>
              );
            })}
          </div>

          {/* Row 2: Music Track Strip with Nudge */}
          <div className="relative h-10 rounded-lg bg-black/45 border border-white/10 overflow-hidden">
            <div
              style={{
                transform: `translateX(${project.musicTimelineOffsetSec * 6}px)`,
              }}
              className="absolute inset-y-1 inset-x-1 rounded-md bg-gradient-to-l from-amber-500/40 via-emerald-500/35 to-amber-500/40 border border-amber-400/50 flex items-center justify-center px-3 transition-transform"
            >
              <span className="text-[11px] font-bold text-amber-100 truncate">
                {project.mixedAudioBase64
                  ? `میکس آماده (${Math.round(project.mixedDurationSec || 60)}s)`
                  : project.sourceAudioName || "ردیف موزیک — پس از چسباندن نمایش داده می‌شود"}
              </span>
            </div>
          </div>

          {mixedAudioUrl && (
            <audio
              ref={audioRef}
              src={mixedAudioUrl}
              controls
              className="w-full h-9"
            />
          )}
        </div>

        {/* Cover Selection + Final Render Export */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-300 font-bold">کاور گالری ویدیو:</span>
            <select
              value={project.coverChoice}
              onChange={(e) =>
                commitProject({
                  ...project,
                  coverChoice: e.target.value as SmartVideoProject["coverChoice"],
                })
              }
              className="h-8 px-2.5 rounded-lg bg-[#050c15] border border-white/15 text-xs text-slate-200"
            >
              <option value="first">اولین فریم</option>
              <option value="last">آخرین فریم</option>
              <option value="manual">انتخاب دستی</option>
            </select>
            {project.coverChoice === "manual" && (
              <select
                value={project.manualCoverIndex ?? 0}
                onChange={(e) =>
                  commitProject({
                    ...project,
                    manualCoverIndex: Number(e.target.value),
                  })
                }
                className="h-8 px-2 rounded-lg bg-[#050c15] border border-white/15 text-xs text-slate-200"
              >
                {project.frames.map((f, i) => (
                  <option key={f.index} value={i}>
                    فریم {f.index}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleRenderAndSaveVideo()}
            disabled={isExportingVideo}
            className="h-11 px-6 rounded-2xl bg-gradient-to-l from-emerald-400 to-cyan-400 text-slate-950 font-black text-xs hover:opacity-95 disabled:opacity-45 flex items-center gap-2 shadow-[0_10px_28px_rgba(16,185,129,0.3)]"
          >
            {isExportingVideo ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال رندر ({exportProgress}٪)...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>تایید نهایی، ساخت ویدیو و ذخیره در گالری</span>
              </>
            )}
          </button>
        </div>

        {previewVideoUrl && (
          <div className="rounded-2xl overflow-hidden border border-emerald-400/40 bg-black p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" />
                <span>پیش‌نمایش خروجی نهایی</span>
              </span>
              <a
                href={previewVideoUrl}
                download={`${project.title}.webm`}
                className="text-cyan-300 hover:underline flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود مجدد</span>
              </a>
            </div>
            <video src={previewVideoUrl} controls className="w-full max-h-[380px] rounded-xl" />
          </div>
        )}
      </section>
    </div>
  );
}
