import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  Activity,
  AudioWaveform,
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  base64ToBlob,
  decodeAudioPeaks,
  formatDuration,
  triggerAudioDownload,
} from "../utils/audio.ts";

export type WaveformAccent = "emerald" | "cyan" | "amber";
export type VisualizerMode = "waveform" | "spectrum";

interface WaveformPlayerProps {
  audioSource: Blob | string;
  mimeType?: string;
  title?: string;
  subtitle?: string;
  downloadFilename?: string;
  compact?: boolean;
  accentVariant?: WaveformAccent;
  showVisualizerToggle?: boolean;
  showSkipButtons?: boolean;
  onPlayStateChange?: (isPlaying: boolean) => void;
}

interface AnalyserBundle {
  ctx: AudioContext;
  analyser: AnalyserNode;
  freqData: Uint8Array<ArrayBuffer>;
}

const audioAnalyserMap = new WeakMap<HTMLAudioElement, AnalyserBundle>();
const PLAYBACK_RATES = [0.75, 0.85, 1, 1.15, 1.25, 1.5];
const SINGLE_PLAY_EVENT = "avasaz-waveform-play";

const ACCENT_THEMES: Record<
  WaveformAccent,
  {
    gradStart: string;
    gradEnd: string;
    playhead: string;
    glow: string;
    unplayed: string;
    hoverTint: string;
    btnClass: string;
    activeTabClass: string;
    ringClass: string;
  }
> = {
  emerald: {
    gradStart: "#10b981",
    gradEnd: "#22d3ee",
    playhead: "#6ee7b7",
    glow: "rgba(16, 185, 129, 0.42)",
    unplayed: "rgba(148, 163, 184, 0.26)",
    hoverTint: "rgba(110, 231, 183, 0.34)",
    btnClass:
      "bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-[0_6px_18px_rgba(16,185,129,0.28)]",
    activeTabClass: "bg-emerald-500/20 text-emerald-300",
    ringClass: "focus-visible:outline-emerald-400",
  },
  cyan: {
    gradStart: "#06b6d4",
    gradEnd: "#38bdf8",
    playhead: "#67e8f9",
    glow: "rgba(6, 182, 212, 0.42)",
    unplayed: "rgba(148, 163, 184, 0.26)",
    hoverTint: "rgba(103, 232, 249, 0.34)",
    btnClass:
      "bg-cyan-400 text-slate-950 hover:bg-cyan-300 shadow-[0_6px_18px_rgba(6,182,212,0.28)]",
    activeTabClass: "bg-cyan-500/20 text-cyan-200",
    ringClass: "focus-visible:outline-cyan-400",
  },
  amber: {
    gradStart: "#f59e0b",
    gradEnd: "#fbbf24",
    playhead: "#fde68a",
    glow: "rgba(245, 158, 11, 0.42)",
    unplayed: "rgba(148, 163, 184, 0.26)",
    hoverTint: "rgba(253, 230, 138, 0.34)",
    btnClass:
      "bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-[0_6px_18px_rgba(245,158,11,0.28)]",
    activeTabClass: "bg-amber-500/20 text-amber-200",
    ringClass: "focus-visible:outline-amber-400",
  },
};

function getOrCreateAnalyser(audio: HTMLAudioElement): AnalyserBundle | null {
  const existing = audioAnalyserMap.get(audio);
  if (existing) return existing;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);
    analyser.connect(ctx.destination);
    const freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    const bundle: AnalyserBundle = { ctx, analyser, freqData };
    audioAnalyserMap.set(audio, bundle);
    return bundle;
  } catch {
    return null;
  }
}

export function WaveformPlayer({
  audioSource,
  mimeType = "audio/wav",
  title,
  subtitle,
  downloadFilename,
  compact = false,
  accentVariant = "emerald",
  showVisualizerToggle = true,
  showSkipButtons,
  onPlayStateChange,
}: WaveformPlayerProps) {
  const instanceId = useId();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const draggingRef = useRef(false);

  const [objectUrl, setObjectUrl] = useState<string>("");
  const barCount = compact ? 68 : 96;
  const [peaks, setPeaks] = useState<number[]>(() =>
    Array.from({ length: barCount }, (_, i) => 0.14 + 0.08 * Math.sin(i * 0.45))
  );
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>("waveform");
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 320,
    height: compact ? 52 : 68,
  });

  const theme = ACCENT_THEMES[accentVariant];
  const enableSkips = showSkipButtons ?? !compact;

  useEffect(() => {
    onPlayStateChange?.(isPlaying);
  }, [isPlaying, onPlayStateChange]);

  // Listen for other WaveformPlayer instances starting playback so only one voice plays at once
  useEffect(() => {
    const handleOtherPlay = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== instanceId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener(SINGLE_PLAY_EVENT, handleOtherPlay);
    return () => window.removeEventListener(SINGLE_PLAY_EVENT, handleOtherPlay);
  }, [instanceId]);

  useEffect(() => {
    let active = true;
    const blob =
      typeof audioSource === "string" ? base64ToBlob(audioSource, mimeType) : audioSource;
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    setIsPlaying(false);
    setCurrentTime(0);

    decodeAudioPeaks(blob, mimeType, barCount)
      .then((res) => {
        if (!active) return;
        setPeaks(res.peaks);
        if (Number.isFinite(res.durationSec) && res.durationSec > 0) {
          setDuration(res.durationSec);
        }
      })
      .catch(() => {
        // Keep subtle fallback bars if browser cannot decode audio container
      });

    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [audioSource, mimeType, barCount]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // ResizeObserver for crisp high-DPI canvas scaling
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const progressRatio = useMemo(() => {
    if (!duration || duration <= 0) return 0;
    return Math.min(1, Math.max(0, currentTime / duration));
  }, [currentTime, duration]);

  const drawCanvas = useCallback(
    (liveFreqs?: Uint8Array<ArrayBuffer>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvasSize;
      if (width <= 0 || height <= 0) return;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const playedGradient = ctx.createLinearGradient(0, 0, width, height);
      playedGradient.addColorStop(0, theme.gradStart);
      playedGradient.addColorStop(1, theme.gradEnd);

      const totalBars = peaks.length;
      const paddingX = 4;
      const drawWidth = Math.max(10, width - paddingX * 2);

      // Compute average live acoustic energy (0..1) if playing
      let liveEnergy = 0;
      if (liveFreqs && liveFreqs.length > 0) {
        let sum = 0;
        const limit = Math.min(liveFreqs.length, 32);
        for (let i = 0; i < limit; i++) {
          sum += liveFreqs[i];
        }
        liveEnergy = sum / (limit * 255);
      }

      if (visualizerMode === "spectrum") {
        // Live FFT frequency spectrum bars + clean timeline scrub rail along bottom
        const spectrumCount = 44;
        const gap = Math.max(2, drawWidth / (spectrumCount * 3.4));
        const barW = Math.max(2, (drawWidth - gap * (spectrumCount - 1)) / spectrumCount);
        const baselineY = height - 10;
        const maxBarH = Math.max(12, baselineY - 6);

        // Baseline scrub rail
        ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
        ctx.beginPath();
        ctx.roundRect(paddingX, height - 5, drawWidth, 3, 2);
        ctx.fill();

        if (progressRatio > 0) {
          ctx.fillStyle = playedGradient;
          ctx.beginPath();
          ctx.roundRect(paddingX, height - 5, Math.max(3, drawWidth * progressRatio), 3, 2);
          ctx.fill();
        }

        for (let i = 0; i < spectrumCount; i++) {
          const x = paddingX + i * (barW + gap);
          const ratio = (i + 0.5) / spectrumCount;

          let magnitude = peaks[Math.min(peaks.length - 1, Math.floor(ratio * peaks.length))] * 0.42;
          if (isPlaying && liveFreqs && liveFreqs.length > 0) {
            // Focus on voice frequency bins (lower 70% of FFT bins)
            const binIdx = Math.min(
              liveFreqs.length - 1,
              Math.floor((i / spectrumCount) * (liveFreqs.length * 0.72))
            );
            const fftVal = liveFreqs[binIdx] / 255;
            magnitude = Math.max(0.08, fftVal * 0.92 + magnitude * 0.16);
          }

          const barH = Math.max(3, magnitude * maxBarH);
          const y = baselineY - barH;
          const isPlayedBar = ratio <= progressRatio;
          const isHoverRange =
            hoverRatio !== null &&
            ((ratio > progressRatio && ratio <= hoverRatio) ||
              (ratio < progressRatio && ratio >= hoverRatio));

          ctx.fillStyle = isPlayedBar
            ? playedGradient
            : isHoverRange
            ? theme.hoverTint
            : isPlaying
            ? "rgba(56, 189, 248, 0.34)"
            : theme.unplayed;

          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, Math.min(2.5, barW / 2));
          ctx.fill();

          // Subtle mirrored studio reflection underneath
          ctx.fillStyle = isPlayedBar
            ? "rgba(16, 185, 129, 0.16)"
            : "rgba(148, 163, 184, 0.08)";
          ctx.beginPath();
          ctx.roundRect(x, baselineY + 1, barW, Math.min(4, barH * 0.18), 1);
          ctx.fill();
        }
      } else {
        // Symmetric Studio Waveform mode
        const midY = height / 2;
        const maxHalfH = Math.max(8, midY - 6);
        const gap = Math.max(1.5, drawWidth / (totalBars * 3.1));
        const barW = Math.max(1.8, (drawWidth - gap * (totalBars - 1)) / totalBars);

        // Center hairline horizon
        ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(paddingX, midY);
        ctx.lineTo(paddingX + drawWidth, midY);
        ctx.stroke();

        // Ambient glow behind active playhead when playing
        if (isPlaying && progressRatio > 0) {
          const headX = paddingX + progressRatio * drawWidth;
          const auraRadius = 18 + liveEnergy * 26;
          const radial = ctx.createRadialGradient(headX, midY, 2, headX, midY, auraRadius);
          radial.addColorStop(0, theme.glow);
          radial.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = radial;
          ctx.beginPath();
          ctx.arc(headX, midY, auraRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < totalBars; i++) {
          const ratio = (i + 0.5) / totalBars;
          const x = paddingX + i * (barW + gap);
          let peak = peaks[i];

          // Live acoustic pulse near playhead when playing
          if (isPlaying && liveEnergy > 0.02) {
            const dist = Math.abs(ratio - progressRatio);
            if (dist < 0.085) {
              const boost = (1 - dist / 0.085) * liveEnergy * 0.34;
              peak = Math.min(1, peak + boost);
            }
          }

          const halfH = Math.max(2, peak * maxHalfH);
          const isPlayed = ratio <= progressRatio;
          const isHoveredRegion =
            hoverRatio !== null &&
            ((ratio > progressRatio && ratio <= hoverRatio) ||
              (ratio < progressRatio && ratio >= hoverRatio));

          ctx.fillStyle = isPlayed
            ? playedGradient
            : isHoveredRegion
            ? theme.hoverTint
            : theme.unplayed;

          ctx.beginPath();
          ctx.roundRect(x, midY - halfH, barW, halfH * 2, Math.min(2.5, barW / 2));
          ctx.fill();
        }
      }

      // Hover cursor hairline
      if (hoverRatio !== null) {
        const hx = paddingX + hoverRatio * drawWidth;
        ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(hx, 3);
        ctx.lineTo(hx, height - 3);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active playhead needle
      if (duration > 0) {
        const px = paddingX + progressRatio * drawWidth;
        ctx.strokeStyle = theme.playhead;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(px, 2);
        ctx.lineTo(px, height - 2);
        ctx.stroke();

        ctx.fillStyle = theme.playhead;
        ctx.beginPath();
        ctx.arc(px, 4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },
    [canvasSize, duration, hoverRatio, isPlaying, peaks, progressRatio, theme, visualizerMode]
  );

  // Redraw statically whenever state changes; animate smoothly with AnalyserNode while playing
  useEffect(() => {
    if (!isPlaying) {
      drawCanvas();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const audio = audioRef.current;
    const bundle = audio ? audioAnalyserMap.get(audio) : undefined;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      drawCanvas();
      return;
    }

    const renderFrame = () => {
      if (audioRef.current) {
        setCurrentTime(audioRef.current.currentTime);
      }
      if (bundle) {
        bundle.analyser.getByteFrequencyData(bundle.freqData);
        drawCanvas(bundle.freqData);
      } else {
        drawCanvas();
      }
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [drawCanvas, isPlaying]);

  const seekToRatio = useCallback(
    (ratio: number) => {
      const audio = audioRef.current;
      if (!audio || !duration) return;
      const clamped = Math.min(1, Math.max(0, ratio));
      const target = clamped * duration;
      audio.currentTime = target;
      setCurrentTime(target);
    },
    [duration]
  );

  const getRatioFromClientX = useCallback((clientX: number) => {
    const el = canvasWrapRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const raw = (clientX - rect.left) / rect.width;
    return Math.min(1, Math.max(0, raw));
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ratio = getRatioFromClientX(e.clientX);
    setHoverRatio(ratio);
    seekToRatio(ratio);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const ratio = getRatioFromClientX(e.clientX);
    setHoverRatio(ratio);
    if (draggingRef.current && duration) {
      seekToRatio(ratio);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      draggingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerLeave = () => {
    if (!draggingRef.current) {
      setHoverRatio(null);
    }
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      window.dispatchEvent(new CustomEvent(SINGLE_PLAY_EVENT, { detail: instanceId }));
      const bundle = getOrCreateAnalyser(audio);
      if (bundle && bundle.ctx.state === "suspended") {
        await bundle.ctx.resume().catch(() => {});
      }
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!duration) return;
    if (e.key === " ") {
      e.preventDefault();
      void togglePlay();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      seekToRatio((currentTime + 2) / duration);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekToRatio((currentTime - 2) / duration);
    } else if (e.key === "Home") {
      e.preventDefault();
      seekToRatio(0);
    } else if (e.key === "End") {
      e.preventDefault();
      seekToRatio(1);
    }
  };

  const skipSeconds = (delta: number) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const next = Math.min(duration, Math.max(0, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const cycleRate = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
  };

  const handleDownload = () => {
    if (typeof audioSource === "string") {
      triggerAudioDownload(audioSource, mimeType, downloadFilename || "avasaz-output.wav");
    } else {
      const url = URL.createObjectURL(audioSource);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadFilename || "avasaz-sample.webm";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const hoverTimestamp =
    hoverRatio !== null && duration > 0 ? formatDuration(hoverRatio * duration) : null;
  const clampedTooltipLeft =
    hoverRatio !== null
      ? Math.min(Math.max(hoverRatio * canvasSize.width, 26), Math.max(26, canvasSize.width - 26))
      : 0;

  return (
    <div
      className={`border border-white/10 bg-[#07101C]/92 rounded-xl space-y-3 ${
        compact ? "p-3.5" : "p-5"
      }`}
    >
      <audio
        ref={audioRef}
        src={objectUrl}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onTimeUpdate={() => {
          if (audioRef.current && !isPlaying) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      {(title || subtitle) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="min-w-0 flex-1">
            {title && (
              <p className="text-sm font-semibold text-white truncate">{title}</p>
            )}
            {subtitle && (
              <p className="text-xs text-slate-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="font-mono text-xs text-slate-300 tabular-nums shrink-0" dir="ltr">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </div>
        </div>
      )}

      {/* Interactive Canvas Waveform & Spectrum Surface */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? "توقف پخش" : "پخش صدا"}
            className={`h-10 w-10 rounded-xl transition-all flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${theme.btnClass} ${theme.ringClass}`}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 -mr-0.5" />}
          </button>

          {enableSkips && (
            <>
              <button
                type="button"
                onClick={() => skipSeconds(-5)}
                disabled={!duration}
                title="۵ ثانیه به عقب"
                aria-label="۵ ثانیه به عقب"
                className="h-9 w-9 rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-40 transition-colors flex items-center justify-center"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => skipSeconds(5)}
                disabled={!duration}
                title="۵ ثانیه به جلو"
                aria-label="۵ ثانیه به جلو"
                className="h-9 w-9 rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-40 transition-colors flex items-center justify-center"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Interactive Canvas Scrubbing Viewport */}
        <div
          ref={canvasWrapRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          dir="ltr"
          role="slider"
          tabIndex={0}
          aria-label="موج صوتی تعاملی و نوار زمان"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={formatDuration(currentTime)}
          className={`relative flex-1 min-w-[180px] ${
            compact ? "h-[52px]" : "h-[68px]"
          } rounded-xl bg-[#050A13] border border-white/10 hover:border-white/20 cursor-pointer select-none touch-none overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 ${theme.ringClass}`}
        >
          <canvas
            ref={canvasRef}
            className="block w-full h-full pointer-events-none"
          />

          {hoverTimestamp && (
            <div
              style={{ left: `${clampedTooltipLeft}px` }}
              className="pointer-events-none absolute top-1 -translate-x-1/2 px-1.5 py-0.5 rounded bg-slate-950/95 border border-white/15 font-mono text-[10px] text-slate-100 tabular-nums shadow-md"
            >
              {hoverTimestamp}
            </div>
          )}
        </div>

        {/* Transport & Visualizer Tools */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
          {!title && (
            <span
              className="font-mono text-xs text-slate-300 tabular-nums px-1"
              dir="ltr"
            >
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          )}

          {showVisualizerToggle && (
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-lg border border-white/10 bg-[#050A13]"
              role="group"
              aria-label="حالت نمایشگر صوتی"
            >
              <button
                type="button"
                onClick={() => setVisualizerMode("waveform")}
                title="نمایش موج صوتی تعاملی"
                className={`h-8 px-2 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  visualizerMode === "waveform"
                    ? theme.activeTabClass
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <AudioWaveform className="w-3.5 h-3.5" />
                <span>موج</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualizerMode("spectrum")}
                title="نمایش طیف فرکانس زنده"
                className={`h-8 px-2 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  visualizerMode === "spectrum"
                    ? theme.activeTabClass
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>طیف</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            title={isMuted ? "وصل صدا" : "قطع صدا"}
            aria-label={isMuted ? "وصل صدا" : "قطع صدا"}
            className="h-9 w-9 rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors flex items-center justify-center shrink-0"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={cycleRate}
            title="تغییر سرعت پخش"
            className="h-9 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-mono font-medium text-slate-200 hover:bg-white/[0.08] transition-colors tabular-nums whitespace-nowrap shrink-0"
            dir="ltr"
          >
            {playbackRate}x
          </button>

          {downloadFilename && (
            <button
              type="button"
              onClick={handleDownload}
              className="h-9 px-3 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-slate-100 hover:bg-white/[0.08] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>دانلود</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
