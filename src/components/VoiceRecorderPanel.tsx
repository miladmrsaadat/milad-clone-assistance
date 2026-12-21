import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  Mic,
  Music2,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wind,
} from "lucide-react";
import {
  BASE_VOICE_OPTIONS,
  CALIBRATION_SCRIPTS,
  MILAD_PORTRAIT_URL,
  PACE_LABELS,
  PITCH_LABELS,
  WARMTH_LABELS,
} from "../data/presets.ts";
import type {
  AnalyzeVoiceResponse,
  SynthesizeSpeechResponse,
  VoiceProfile,
} from "../types/voice.ts";
import { base64ToBlob, blobToBase64, formatDuration } from "../utils/audio.ts";
import {
  exportAudioAsFormat,
  renderEditedAudioTimeline,
} from "../utils/audioExport.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface VoiceRecorderPanelProps {
  profiles: VoiceProfile[];
  activeProfileId: string | null;
  externalAudio?: {
    id: string;
    blob: Blob;
    mimeType: string;
    filename: string;
  } | null;
  onExternalAudioConsumed?: () => void;
  onSelectProfile: (id: string) => void;
  onSaveProfile: (profile: VoiceProfile) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onSendToMastering: (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => void;
  onGoToCommandCenter: () => void;
  onGoToStudio: () => void;
}

export function VoiceRecorderPanel({
  profiles,
  activeProfileId,
  externalAudio,
  onExternalAudioConsumed,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
  onSendToMastering,
  onGoToCommandCenter,
  onGoToStudio,
}: VoiceRecorderPanelProps) {
  const [captureMode, setCaptureMode] = useState<"speech" | "singing_ref">("speech");
  const [scriptIndex, setScriptIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [autoSendToMastering, setAutoSendToMastering] = useState(false);
  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleMime, setSampleMime] = useState<string>("audio/webm");
  const [sampleFilename, setSampleFilename] = useState<string>("");
  const [sampleDurationSec, setSampleDurationSec] = useState<number>(0);

  // Clean Vocal Reference Trimmer (15s to 4min clean WAV export)
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(0);
  const [isTrimming, setIsTrimming] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [analyzedDraft, setAnalyzedDraft] = useState<VoiceProfile | null>(null);
  const [draftAvatarUrl, setDraftAvatarUrl] = useState<string>(MILAD_PORTRAIT_URL);
  const [isSaving, setIsSaving] = useState(false);
  const [voiceOwnershipConsent, setVoiceOwnershipConsent] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isTestingClone, setIsTestingClone] = useState(false);
  const [cloneTestClip, setCloneTestClip] = useState<{
    blob: Blob;
    mimeType: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const detectDuration = async (blob: Blob) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      await ctx.close().catch(() => {});
      const dur = Math.round(decoded.duration * 10) / 10;
      setSampleDurationSec(dur);
      setTrimStartSec(0);
      setTrimEndSec(dur);
    } catch {
      // ignore if browser can't decode live chunk immediately
    }
  };

  useEffect(() => {
    if (!externalAudio) return;
    setSampleBlob(externalAudio.blob);
    setSampleMime(externalAudio.mimeType);
    setSampleFilename(externalAudio.filename);
    setAnalyzedDraft(null);
    void detectDuration(externalAudio.blob);
    onExternalAudioConsumed?.();
  }, [externalAudio, onExternalAudioConsumed]);

  useEffect(() => {
    return () => {
      stopVisualizerAndStream();
    };
  }, []);

  const stopVisualizerAndStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const drawLiveWaveform = (analyser: AnalyserNode) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const renderFrame = () => {
      rafRef.current = requestAnimationFrame(renderFrame);
      analyser.getByteTimeDomainData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      ctx.fillStyle = "#060D17";
      ctx.fillRect(0, 0, width, height);

      const barCount = 48;
      const step = Math.floor(bufferLength / barCount);
      const barWidth = Math.max(3, (width - (barCount - 1) * 3) / barCount);

      for (let i = 0; i < barCount; i++) {
        let maxDeviation = 0;
        for (let j = 0; j < step; j++) {
          const val = Math.abs(dataArray[i * step + j] - 128) / 128;
          if (val > maxDeviation) maxDeviation = val;
        }
        const barH = Math.max(4, maxDeviation * (height * 0.88));
        const x = i * (barWidth + 3);
        const y = (height - barH) / 2;
        ctx.fillStyle = captureMode === "singing_ref" ? "#FBBF24" : "#10B981";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }
    };

    renderFrame();
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setAnalyzedDraft(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        "مرورگر شما از ضبط مستقیم میکروفون پشتیبانی نمی‌کند. لطفاً یک فایل صوتی آپلود کنید."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeCandidate = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType: mimeCandidate });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeCandidate;
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const recordedName = `${
          captureMode === "singing_ref" ? "آواز-رفرنس-میلاد" : "ضبط-میلاد"
        }-${new Date().toLocaleTimeString("fa-IR").replace(/:/g, "-")}.webm`;
        setSampleBlob(blob);
        setSampleMime(finalMime);
        setSampleFilename(recordedName);
        stopVisualizerAndStream();
        void detectDuration(blob);

        if (autoSendToMastering) {
          onSendToMastering(
            blob,
            finalMime,
            recordedName,
            captureMode === "singing_ref" ? "ضبط آواز رفرنس Suno" : "ضبط مستقیم میکروفون"
          );
        }
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          // Auto-stop safety at 240s (4 minutes max singing reference)
          if (next >= 240) {
            stopRecording();
          }
          return next;
        });
      }, 1000);

      requestAnimationFrame(() => drawLiveWaveform(analyser));
    } catch {
      setErrorMsg(
        "دسترسی به میکروفون داده نشد. لطفاً مجوز میکروفون را در مرورگر فعال کنید یا فایل صوتی آپلود نمایید."
      );
      stopVisualizerAndStream();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setAnalyzedDraft(null);

    if (
      !file.type.startsWith("audio/") &&
      !file.name.match(/\.(mp3|wav|webm|ogg|m4a)$/i)
    ) {
      setErrorMsg(
        "لطفاً یک فایل صوتی معتبر (WAV, MP3, M4A, WebM, OGG) انتخاب کنید."
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg("حجم فایل انتخاب‌شده باید کمتر از ۲۵ مگابایت باشد.");
      return;
    }

    setSampleBlob(file);
    setSampleMime(file.type || "audio/mp3");
    setSampleFilename(file.name);
    void detectDuration(file);
  };

  const handleTrimCleanReference = async () => {
    if (!sampleBlob) return;
    setIsTrimming(true);
    setErrorMsg(null);
    try {
      const rendered = await renderEditedAudioTimeline(sampleBlob, {
        trimStartSec,
        trimEndSec: trimEndSec || sampleDurationSec || 15,
        offsetDelaySec: 0,
        fadeInSec: 0.08,
        fadeOutSec: 0.15,
        insertPauseAtSec: null,
        pauseDurationSec: 0,
        gainDb: 0,
      });
      setSampleBlob(rendered.blob);
      setSampleMime("audio/wav");
      setSampleDurationSec(Math.round(rendered.durationSec * 10) / 10);
      setTrimStartSec(0);
      setTrimEndSec(Math.round(rendered.durationSec * 10) / 10);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در برش تمیز فایل رفرنس WAV."
      );
    } finally {
      setIsTrimming(false);
    }
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const analyzeVoiceSample = async () => {
    if (!sampleBlob) return;
    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const audioBase64 = await blobToBase64(sampleBlob);
      const res = await fetch("/api/voice/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType: sampleMime,
        }),
      });

      const data = (await res.json()) as AnalyzeVoiceResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "خطا در تحلیل ویژگی‌های صدا.");
      }

      const draft: VoiceProfile = {
        id: crypto.randomUUID ? crypto.randomUUID() : `vp_${Date.now()}`,
        createdAt: Date.now(),
        name:
          data.profile.name ||
          (captureMode === "singing_ref" ? "رفرنس آواز میلاد" : "صدای کلون‌شده میلاد"),
        baseVoice: data.profile.baseVoice,
        genderEstimate: data.profile.genderEstimate,
        pitch: data.profile.pitch,
        pace: data.profile.pace,
        warmth: data.profile.warmth,
        pitchShift:
          data.profile.pitch === "low" ? -1 : data.profile.pitch === "high" ? 1 : 0,
        speakingRate:
          data.profile.pace === "slow" ? 0.9 : data.profile.pace === "fast" ? 1.1 : 1.0,
        voiceAge: "adult",
        raspyTexture: 22,
        breathiness: 20,
        emotionIntensity: "balanced",
        toneTraits: data.profile.toneTraits,
        detectedLanguage: data.profile.detectedLanguage,
        persianSummary: data.profile.persianSummary,
        voiceDesignPrompt: data.profile.voiceDesignPrompt,
        customStyleNote: "",
        emotion: "natural",
        avatarDataUrl: draftAvatarUrl || MILAD_PORTRAIT_URL,
        sampleTranscript: data.transcript || undefined,
        sampleDurationSec: sampleDurationSec || recordSeconds || undefined,
      };

      setAnalyzedDraft(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تحلیل نمونه صدا.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTestClonedSentences = async () => {
    if (!analyzedDraft) return;
    setIsTestingClone(true);
    setErrorMsg(null);
    try {
      const testLines = [
        "سلام میلاد جان! این تست اول با لحن طبیعی و صمیمی من است.",
        "امشب در استودیو روی پروژه جدید کار می‌کنیم تا بهترین خروجی را بگیریم.",
      ].join(" ");
      const res = await fetch("/api/voice/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: testLines,
          baseVoice: analyzedDraft.baseVoice,
          voiceDesignPrompt: analyzedDraft.voiceDesignPrompt,
          emotion: analyzedDraft.emotion,
          pace: analyzedDraft.pace,
          pitchShift: analyzedDraft.pitchShift,
          speakingRate: analyzedDraft.speakingRate,
          warmth: analyzedDraft.warmth,
          language: "fa-IR",
          modelMode: "design",
        }),
      });
      const data = (await res.json()) as SynthesizeSpeechResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "خطا در تست چند جمله‌ای کلون.");
      setCloneTestClip({
        blob: base64ToBlob(data.audioBase64, data.mimeType || "audio/wav"),
        mimeType: data.mimeType || "audio/wav",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در تست صدای کلون‌شده.");
    } finally {
      setIsTestingClone(false);
    }
  };

  const handleSaveDraft = async (destination: "command" | "studio") => {
    if (!analyzedDraft) return;
    setIsSaving(true);
    try {
      const profileToSave: VoiceProfile = {
        ...analyzedDraft,
        avatarDataUrl: draftAvatarUrl || MILAD_PORTRAIT_URL,
      };
      await onSaveProfile(profileToSave);
      onSelectProfile(profileToSave.id);
      setAnalyzedDraft(null);
      if (destination === "command") {
        onGoToCommandCenter();
      } else {
        onGoToStudio();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right (7 cols): Capture (Speech + 15s-4min Singing Reference), Clean WAV Trim & Voice Cloning */}
        <section className="lg:col-span-7 portal-3d-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-white">
                ضبط صدا و آواز رفرنس (۱۵ ثانیه تا ۴ دقیقه) · کلون صدای من
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                می‌توانید صدای گفتاری برای کلون یا آواز بدون ساز (آکاپلا) برای استفاده به‌عنوان رفرنس حنجره در Suno ضبط کنید، ابتدا و انتها را برش تمیز WAV بزنید و به مسترینگ یا مرکز فرماندهی بفرستید.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setCaptureMode("speech")}
                className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  captureMode === "speech"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>کلون گفتار (۵–۲۰ث)</span>
              </button>
              <button
                type="button"
                onClick={() => setCaptureMode("singing_ref")}
                className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  captureMode === "singing_ref"
                    ? "bg-amber-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Music2 className="w-3.5 h-3.5" />
                <span>رفرنس آواز (۱۵ث تا ۴د)</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#060D17] border border-emerald-500/25 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSendToMastering}
                onChange={(e) => setAutoSendToMastering(e.target.checked)}
                className="accent-emerald-400 w-4 h-4 rounded"
              />
              <span className="text-xs font-semibold text-emerald-200">
                انتقال خودکار به مسترینگ بعد از توقف ضبط
              </span>
            </label>

            {captureMode === "singing_ref" && (
              <span className="text-[11px] text-amber-300 font-semibold">
                سقف ضبط آواز: تا ۰۴:۰۰ دقیقه (پیشنهاد Suno: ۱۵ تا ۶۰ ثانیه خواندن تمیز)
              </span>
            )}
          </div>

          {/* Calibration Script Switcher */}
          {captureMode === "speech" ? (
            <div className="portal-subsurface rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  متن پیشنهادی برای خواندن در میکروفون:
                </span>
                <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#040911] border border-white/10 rounded-lg">
                  {CALIBRATION_SCRIPTS.map((item, idx) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => setScriptIndex(idx)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        scriptIndex === idx
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-sm text-slate-100 leading-7 font-medium">
                «{CALIBRATION_SCRIPTS[scriptIndex].text}»
              </p>
            </div>
          ) : (
            <div className="portal-subsurface rounded-xl p-4 space-y-1.5 border border-amber-400/25">
              <div className="text-xs font-bold text-amber-300">
                راهنمای ضبط رفرنس آواز میلاد برای Suno (Audio Reference):
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                به‌مدت ۱۵ ثانیه تا ۴ دقیقه ملودی یا شعر خود را با لحن واقعی و بدون موزیک پس‌زمینه بخوانید. سپس از ابزار برش تمیز پایین استفاده کنید تا صدای نفس یا سکوت اول و آخر حذف شده و خروجی WAV بدون دیستورشن آماده شود.
              </p>
            </div>
          )}

          {/* Recording & Upload Controls */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className={`h-11 px-5 rounded-xl text-slate-950 text-sm font-extrabold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    captureMode === "singing_ref"
                      ? "bg-amber-400 hover:bg-amber-300"
                      : "bg-emerald-500 hover:bg-emerald-400"
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  <span>
                    {captureMode === "singing_ref"
                      ? "شروع ضبط آواز رفرنس"
                      : "شروع ضبط صدا"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="h-11 px-5 rounded-xl bg-rose-500 text-white text-sm font-bold hover:bg-rose-400 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>توقف ضبط ({formatDuration(recordSeconds)})</span>
                </button>
              )}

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
                disabled={isRecording}
                className="h-11 px-4 rounded-xl border border-white/15 bg-white/[0.04] text-sm font-medium text-slate-100 hover:bg-white/[0.08] disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4 text-cyan-400" />
                <span>آپلود فایل صوتی</span>
              </button>

              {isRecording && (
                <div
                  className="flex items-center gap-2 text-xs font-mono text-rose-400 font-semibold tabular-nums mr-auto"
                  dir="ltr"
                >
                  <span className="inline-block w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  <span>REC {formatDuration(recordSeconds)} / 04:00</span>
                </div>
              )}
            </div>

            {isRecording && (
              <div className="border border-emerald-500/30 bg-[#060D17] rounded-xl p-3">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={64}
                  className="w-full h-16 rounded-lg"
                />
              </div>
            )}

            {sampleBlob && !isRecording && (
              <div className="space-y-3 pt-2">
                <WaveformPlayer
                  audioSource={sampleBlob}
                  mimeType={sampleMime}
                  title={sampleFilename || "نمونه صدای ثبت‌شده"}
                  subtitle={`مدت: ${formatDuration(sampleDurationSec)} · آماده برش تمیز WAV، مسترینگ یا کلون`}
                  compact
                />

                {/* Clean Trim Bar for Vocal Reference */}
                <div className="portal-subsurface rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5" />
                      <span>برش تمیز رفرنس آواز/گفتار (WAV)</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-300 tabular-nums" dir="ltr">
                      {trimStartSec.toFixed(1)}s → {trimEndSec.toFixed(1)}s
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <div className="flex items-center gap-2 text-[11px]" dir="ltr">
                      <span className="text-slate-400">شروع:</span>
                      <input
                        type="number"
                        min={0}
                        max={Math.max(0, trimEndSec - 0.5)}
                        step={0.2}
                        value={trimStartSec}
                        onChange={(e) => setTrimStartSec(Number(e.target.value) || 0)}
                        className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 text-emerald-300 font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[11px]" dir="ltr">
                      <span className="text-slate-400">پایان:</span>
                      <input
                        type="number"
                        min={trimStartSec + 0.5}
                        max={sampleDurationSec || 240}
                        step={0.2}
                        value={trimEndSec}
                        onChange={(e) => setTrimEndSec(Number(e.target.value) || 0)}
                        className="w-full h-8 px-2 rounded-lg bg-[#040911] border border-white/10 text-cyan-300 font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTrimCleanReference()}
                      disabled={isTrimming}
                      className="h-8 px-3 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-bold hover:bg-amber-400/30 disabled:opacity-50"
                    >
                      {isTrimming ? "در حال برش..." : "اعمال برش تمیز WAV"}
                    </button>
                  </div>
                </div>

                <label className="portal-subsurface rounded-xl p-3 flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={voiceOwnershipConsent}
                    onChange={(e) => setVoiceOwnershipConsent(e.target.checked)}
                    className="accent-emerald-400 w-4 h-4 mt-0.5 shrink-0"
                  />
                  <span className="text-[11px] text-slate-200 leading-relaxed flex items-start gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      تأیید می‌کنم که این صدای خود من یا دارای اجازه رسمی صاحب صدا است (حریم صدا).
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={analyzeVoiceSample}
                    disabled={isAnalyzing || !voiceOwnershipConsent}
                    className="h-11 px-5 rounded-xl bg-gradient-to-l from-emerald-500 to-cyan-500 text-slate-950 text-xs font-extrabold hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-45 transition-all flex items-center gap-2 whitespace-nowrap"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال تحلیل و کلون صدا...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>تحلیل و کلون صدا با چهره خودم</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSendToMastering(
                        sampleBlob,
                        sampleMime,
                        sampleFilename || "voice-sample.wav",
                        "بخش ضبط و کلون صدا"
                      )
                    }
                    className="h-11 px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    <Wind className="w-4 h-4" />
                    <span>مسترینگ و حذف نویز</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const b64 = await blobToBase64(sampleBlob);
                      await exportAudioAsFormat(
                        b64,
                        sampleMime,
                        "mp3",
                        sampleFilename.replace(/\.[^.]+$/, "") || "milad-voice"
                      );
                    }}
                    className="h-11 px-3.5 rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 text-xs font-semibold hover:bg-white/[0.1] flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-300" />
                    <span>دانلود MP3</span>
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-200"
              >
                {errorMsg}
              </div>
            )}
          </div>
        </section>

        {/* Left (5 cols): Analyzed Cloned Profile Result + Saved Profiles */}
        <section className="lg:col-span-5 space-y-5">
          {analyzedDraft && (
            <div className="portal-card-accent rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-4 pb-3 border-b border-white/10">
                <div className="relative shrink-0">
                  <img
                    src={draftAvatarUrl}
                    alt="تصویر چهره پروفایل"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover portrait-fade-mask"
                  />
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    title="تغییر تصویر چهره"
                    className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="min-w-0">
                  <span className="text-xs font-semibold text-emerald-400">
                    صدای کلون‌شده آماده است
                  </span>
                  <h2 className="text-base font-bold text-white mt-0.5">
                    ارسال با چهره شما به مرکز فرماندهی
                  </h2>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="draft-profile-name"
                  className="block text-xs font-semibold text-slate-300"
                >
                  نام پروفایل در مرکز فرماندهی
                </label>
                <input
                  id="draft-profile-name"
                  type="text"
                  value={analyzedDraft.name}
                  onChange={(e) =>
                    setAnalyzedDraft({ ...analyzedDraft, name: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#060D17] text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {analyzedDraft.persianSummary}
              </p>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                <span>
                  هسته:{" "}
                  <strong className="text-white">
                    {BASE_VOICE_OPTIONS.find((b) => b.id === analyzedDraft.baseVoice)
                      ?.labelFa || analyzedDraft.baseVoice}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  بسامد:{" "}
                  <strong className="text-white">
                    {PITCH_LABELS[analyzedDraft.pitch]}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  بافت:{" "}
                  <strong className="text-white">
                    {WARMTH_LABELS[analyzedDraft.warmth]}
                  </strong>
                </span>
              </div>

              {analyzedDraft.sampleTranscript && (
                <div className="portal-subsurface rounded-lg p-3 text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-white block mb-1">
                    متن شنیده‌شده از صدای شما:
                  </span>
                  «{analyzedDraft.sampleTranscript}»
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleTestClonedSentences}
                  disabled={isTestingClone}
                  className="w-full h-10 rounded-xl border border-cyan-400/35 bg-cyan-500/12 text-cyan-200 text-xs font-bold hover:bg-cyan-500/22 flex items-center justify-center gap-1.5"
                >
                  {isTestingClone ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>تست صدای کلون‌شده با چند جمله نمونه فارسی</span>
                </button>

                {cloneTestClip && (
                  <WaveformPlayer
                    audioSource={cloneTestClip.blob}
                    mimeType={cloneTestClip.mimeType}
                    title="تست کالیبراسیون کلون"
                    compact
                  />
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveDraft("command")}
                  disabled={isSaving}
                  className="flex-1 h-11 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>افزودن به مرکز فرماندهی</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveDraft("studio")}
                  disabled={isSaving}
                  className="flex-1 h-11 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>ذخیره و ورود به استودیو</span>
                </button>
              </div>
            </div>
          )}

          {/* Saved Profiles List */}
          <div className="portal-3d-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                صداهای کلون‌شده در مرکز فرماندهی
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {profiles.length.toLocaleString("fa-IR")} پروفایل
              </span>
            </div>

            {profiles.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm text-slate-300">
                  هنوز صدای کلون‌شده‌ای ثبت نکرده‌اید.
                </p>
                <p className="text-xs text-slate-400">
                  صدای خود را ضبط کنید یا فایل تمیزشده از مسترینگ را تحلیل کنید تا با چهره شما به مرکز فرماندهی اضافه شود.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {profiles.map((p) => {
                  const isActive = p.id === activeProfileId;
                  return (
                    <div
                      key={p.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProfile(p.id);
                          onGoToCommandCenter();
                        }}
                        className="text-right flex-1 min-w-0 group flex items-center gap-3"
                      >
                        <img
                          src={p.avatarDataUrl || MILAD_PORTRAIT_URL}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover portrait-fade-mask shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors truncate">
                              {p.name}
                            </span>
                            {isActive && (
                              <span className="text-[11px] font-semibold text-emerald-400 shrink-0">
                                فعال
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                            <span className="font-mono">{p.baseVoice}</span>
                            <span aria-hidden="true">·</span>
                            <span>{PITCH_LABELS[p.pitch]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{PACE_LABELS[p.pace]}</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        aria-label={`حذف پروفایل ${p.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="portal-card rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-white">حذف کامل پروفایل صدا؟</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              پروفایل صدای انتخاب‌شده به‌صورت کامل حذف می‌شود. آیا ادامه می‌دهید؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 px-3.5 rounded-xl border border-white/15 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteId;
                  setConfirmDeleteId(null);
                  void onDeleteProfile(id);
                }}
                className="h-9 px-4 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400"
              >
                حذف پروفایل
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
