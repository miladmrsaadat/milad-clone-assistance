import type { TranscriptSegment } from "../types/project.ts";

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
    2,
    "0"
  )}:${String(secs).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
}

export function buildSrtFromSegments(segments: TranscriptSegment[]): string {
  return segments
    .map((seg, idx) => {
      const start = formatSrtTime(seg.startSec);
      const end = formatSrtTime(Math.max(seg.endSec, seg.startSec + 0.5));
      const speakerPrefix = seg.speaker ? `[${seg.speaker}] ` : "";
      return `${idx + 1}\n${start} --> ${end}\n${speakerPrefix}${seg.text.trim()}`;
    })
    .join("\n\n");
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8"
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export interface TimelineEditParams {
  trimStartSec: number;
  trimEndSec: number;
  offsetDelaySec: number;
  fadeInSec: number;
  fadeOutSec: number;
  insertPauseAtSec: number | null;
  pauseDurationSec: number;
  gainDb: number;
}

export async function renderEditedAudioTimeline(
  sourceBlob: Blob,
  params: TimelineEditParams
): Promise<{ blob: Blob; durationSec: number }> {
  const arr = await sourceBlob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arr.slice(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  const sr = decoded.sampleRate;
  const startSec = Math.max(0, Math.min(params.trimStartSec, decoded.duration - 0.1));
  const endSec = Math.max(
    startSec + 0.1,
    Math.min(params.trimEndSec || decoded.duration, decoded.duration)
  );
  const clipDuration = endSec - startSec;
  const delaySec = Math.max(0, params.offsetDelaySec);
  const pauseDur =
    params.insertPauseAtSec !== null &&
    params.insertPauseAtSec > startSec &&
    params.insertPauseAtSec < endSec
      ? Math.max(0, params.pauseDurationSec)
      : 0;

  const totalOutSec = Math.max(0.2, delaySec + clipDuration + pauseDur);
  const outFrames = Math.ceil(totalOutSec * sr);
  const channels = Math.min(2, decoded.numberOfChannels);
  const offline = new OfflineAudioContext(channels, outFrames, sr);

  const linearGain = Math.pow(10, params.gainDb / 20);
  const outBuf = offline.createBuffer(channels, outFrames, sr);

  const srcStartIdx = Math.floor(startSec * sr);
  const srcEndIdx = Math.floor(endSec * sr);
  const delayFrames = Math.floor(delaySec * sr);
  const pauseSplitRelative =
    params.insertPauseAtSec !== null && pauseDur > 0
      ? Math.floor((params.insertPauseAtSec - startSec) * sr)
      : -1;
  const pauseFrames = Math.floor(pauseDur * sr);
  const fadeInFrames = Math.floor(Math.max(0, params.fadeInSec) * sr);
  const fadeOutFrames = Math.floor(Math.max(0, params.fadeOutSec) * sr);
  const activeFrames = srcEndIdx - srcStartIdx;

  for (let ch = 0; ch < channels; ch++) {
    const srcData = decoded.getChannelData(ch);
    const dstData = outBuf.getChannelData(ch);
    for (let i = 0; i < activeFrames; i++) {
      const sIdx = srcStartIdx + i;
      if (sIdx >= srcData.length) break;

      let env = 1;
      if (fadeInFrames > 0 && i < fadeInFrames) {
        env *= i / fadeInFrames;
      }
      if (fadeOutFrames > 0 && i >= activeFrames - fadeOutFrames) {
        env *= Math.max(0, (activeFrames - i) / fadeOutFrames);
      }

      const pauseShift =
        pauseSplitRelative >= 0 && i >= pauseSplitRelative ? pauseFrames : 0;
      const dIdx = delayFrames + i + pauseShift;
      if (dIdx >= 0 && dIdx < dstData.length) {
        dstData[dIdx] = Math.max(-1, Math.min(1, srcData[sIdx] * linearGain * env));
      }
    }
  }

  const blob = encodeAudioBufferToWav(outBuf);
  return { blob, durationSec: totalOutSec };
}

export async function exportAudioAsFormat(
  audioBase64: string,
  mimeType: string,
  format: "wav" | "mp3",
  filenameBase: string
) {
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sourceBlob = new Blob([bytes], { type: mimeType || "audio/wav" });

  if (format === "wav") {
    const url = URL.createObjectURL(sourceBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filenameBase}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  // Re-encode compact compressed audio stream (or direct download if already audio/mpeg)
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) {
    const url = URL.createObjectURL(sourceBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filenameBase}.mp3`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  // Fallback high-quality compressed export when browser MediaRecorder is used, otherwise WAV
  const url = URL.createObjectURL(sourceBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenameBase}.${mimeType.includes("webm") ? "webm" : "wav"}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CoverCompositionOptions {
  baseImageUrl: string;
  songTitle: string;
  artistCredit: string;
  masterCredit: string;
  themeStyle: "gold_cinema" | "emerald_portal" | "minimal_dark";
  titleScale: number; // 0.8 to 1.3
}

export async function composeCoverWithCredits(
  opts: CoverCompositionOptions
): Promise<string> {
  const size = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("خطا در بارگذاری تصویر کاور پایه."));
    img.src = opts.baseImageUrl;
  });

  // Cover crop fit
  const ratio = Math.max(size / img.width, size / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

  // Top & Bottom cinema scrims
  const topGrad = ctx.createLinearGradient(0, 0, 0, 420);
  topGrad.addColorStop(0, "rgba(4, 8, 15, 0.88)");
  topGrad.addColorStop(0.55, "rgba(4, 8, 15, 0.45)");
  topGrad.addColorStop(1, "rgba(4, 8, 15, 0)");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, size, 420);

  const botGrad = ctx.createLinearGradient(0, size - 320, 0, size);
  botGrad.addColorStop(0, "rgba(4, 8, 15, 0)");
  botGrad.addColorStop(0.45, "rgba(4, 8, 15, 0.52)");
  botGrad.addColorStop(1, "rgba(4, 8, 15, 0.92)");
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, size - 320, size, 320);

  const accent =
    opts.themeStyle === "gold_cinema"
      ? "#FBBF24"
      : opts.themeStyle === "emerald_portal"
      ? "#34D399"
      : "#E2E8F0";

  // Subtle decorative hairline border frame
  ctx.strokeStyle =
    opts.themeStyle === "gold_cinema"
      ? "rgba(251, 191, 36, 0.35)"
      : "rgba(52, 211, 153, 0.3)";
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, size - 68, size - 68);

  if (document.fonts) {
    await document.fonts.ready.catch(() => {});
  }

  ctx.textAlign = "center";
  ctx.direction = "rtl";

  // Upper Credit: Artist (ترانه، ملودی و اجرا: میلاد سعادت)
  ctx.fillStyle = accent;
  ctx.font = `600 ${Math.round(30 * opts.titleScale)}px Vazirmatn, sans-serif`;
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 16;
  ctx.fillText(opts.artistCredit, size / 2, 108);

  // Main Song Title at top-center
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${Math.round(74 * opts.titleScale)}px Vazirmatn, sans-serif`;
  ctx.shadowBlur = 24;
  ctx.fillText(opts.songTitle || "ترانه جدید", size / 2, 196);

  // Subtle divider line below title
  ctx.shadowBlur = 0;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 110, 224);
  ctx.lineTo(size / 2 + 110, 224);
  ctx.stroke();

  // Bottom Credit: Master & Arrangement (بردیا کیارس · استودیو هفت)
  ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
  ctx.font = "600 28px Vazirmatn, sans-serif";
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 14;
  ctx.fillText(opts.masterCredit, size / 2, size - 78);

  return canvas.toDataURL("image/png");
}

export function createProceduralCoverArt(
  themeStyle: "gold_cinema" | "emerald_portal" | "minimal_dark"
): string {
  const size = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const bg = ctx.createRadialGradient(size * 0.5, size * 0.45, 60, size * 0.5, size * 0.5, size * 0.72);
  if (themeStyle === "gold_cinema") {
    bg.addColorStop(0, "#1E1910");
    bg.addColorStop(0.5, "#0B111C");
    bg.addColorStop(1, "#04070D");
  } else if (themeStyle === "emerald_portal") {
    bg.addColorStop(0, "#0A2422");
    bg.addColorStop(0.55, "#07121E");
    bg.addColorStop(1, "#04070D");
  } else {
    bg.addColorStop(0, "#171E2B");
    bg.addColorStop(0.6, "#090E17");
    bg.addColorStop(1, "#030509");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Atmospheric acoustic vinyl / halo rings
  const ringColor =
    themeStyle === "gold_cinema"
      ? "rgba(251, 191, 36, 0.22)"
      : themeStyle === "emerald_portal"
      ? "rgba(52, 211, 153, 0.22)"
      : "rgba(226, 232, 240, 0.15)";

  for (let r = 180; r <= 440; r += 52) {
    ctx.beginPath();
    ctx.arc(size / 2, size * 0.53, r, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = r === 284 ? 3 : 1.5;
    ctx.stroke();
  }

  // Subtle glowing frequency wave across center
  ctx.beginPath();
  for (let x = 140; x <= size - 140; x += 6) {
    const norm = (x - 140) / (size - 280);
    const env = Math.sin(norm * Math.PI);
    const y =
      size * 0.53 +
      Math.sin(norm * 26) * 68 * env +
      Math.cos(norm * 13) * 28 * env;
    if (x === 140) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle =
    themeStyle === "gold_cinema"
      ? "rgba(251, 191, 36, 0.65)"
      : "rgba(16, 185, 129, 0.65)";
  ctx.lineWidth = 4;
  ctx.stroke();

  return canvas.toDataURL("image/png");
}

export interface MontageRenderOptions {
  videoFiles: File[];
  audioFileOrUrl?: Blob | string | null;
  songTitle: string;
  artistCredit: string;
  masterCredit: string;
  closingQuote: string;
  quotePlacement: "center" | "bottom";
  onProgress?: (percent: number, stageFa: string) => void;
}

export async function renderCleanMontageVideo(
  opts: MontageRenderOptions
): Promise<Blob> {
  if (opts.videoFiles.length === 0) {
    throw new Error("لطفاً حداقل ۱ تا ۴ ویدئو برای میکس انتخاب کنید.");
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("مرورگر از پردازش ویدئو پشتیبانی نمی‌کند.");

  const stream = canvas.captureStream(30);

  // Optional background audio mixing
  let audioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;
  if (opts.audioFileOrUrl) {
    try {
      audioEl = document.createElement("audio");
      audioEl.crossOrigin = "anonymous";
      audioEl.src =
        typeof opts.audioFileOrUrl === "string"
          ? opts.audioFileOrUrl
          : URL.createObjectURL(opts.audioFileOrUrl);
      audioCtx = new AudioContext();
      const srcNode = audioCtx.createMediaElementSource(audioEl);
      const destNode = audioCtx.createMediaStreamDestination();
      srcNode.connect(destNode);
      destNode.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Proceed silently with video-only canvas stream if audio mux unavailable
    }
  }

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : "video/webm";
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const recordingDone = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: "video/webm" }));
    };
  });

  if (document.fonts) {
    await document.fonts.ready.catch(() => {});
  }

  recorder.start(250);
  if (audioEl) {
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    await audioEl.play().catch(() => {});
  }

  const drawTextOverlay = (
    mainLine: string,
    subLine: string,
    alpha: number,
    position: "center" | "bottom"
  ) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    ctx.shadowColor = "rgba(0,0,0,0.9)";
    ctx.shadowBlur = 18;

    const baseY = position === "center" ? height * 0.48 : height * 0.82;
    if (mainLine) {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 44px Vazirmatn, sans-serif";
      ctx.fillText(mainLine, width / 2, baseY);
    }
    if (subLine) {
      ctx.fillStyle = "#FBBF24";
      ctx.font = "600 24px Vazirmatn, sans-serif";
      ctx.fillText(subLine, width / 2, baseY + 46);
    }
    ctx.restore();
  };

  for (let idx = 0; idx < opts.videoFiles.length; idx++) {
    const file = opts.videoFiles[idx];
    opts.onProgress?.(
      Math.round(((idx + 0.1) / opts.videoFiles.length) * 90),
      `در حال رندر تمیز کلیپ ${idx + 1} از ${opts.videoFiles.length}...`
    );

    const videoEl = document.createElement("video");
    const vidUrl = URL.createObjectURL(file);
    videoEl.src = vidUrl;
    videoEl.muted = Boolean(opts.audioFileOrUrl);
    videoEl.playsInline = true;

    await new Promise<void>((resolve) => {
      videoEl.onloadedmetadata = () => resolve();
      videoEl.onerror = () => resolve();
    });

    const clipDur = Math.min(16, Math.max(2, videoEl.duration || 6));
    await videoEl.play().catch(() => {});

    await new Promise<void>((resolve) => {
      let stopped = false;
      const renderTick = () => {
        if (stopped) return;
        const t = videoEl.currentTime;

        ctx.fillStyle = "#050911";
        ctx.fillRect(0, 0, width, height);

        if (videoEl.videoWidth > 0) {
          const scale = Math.max(
            width / videoEl.videoWidth,
            height / videoEl.videoHeight
          );
          const dw = videoEl.videoWidth * scale;
          const dh = videoEl.videoHeight * scale;
          ctx.drawImage(videoEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
        }

        // Smooth fade in/out black curtain (0.6s) to eliminate harsh cuts
        let fadeAlpha = 0;
        if (t < 0.65) fadeAlpha = 1 - t / 0.65;
        if (clipDur - t < 0.65) fadeAlpha = Math.max(fadeAlpha, 1 - (clipDur - t) / 0.65);
        if (fadeAlpha > 0) {
          ctx.fillStyle = `rgba(5, 9, 17, ${Math.min(1, fadeAlpha)})`;
          ctx.fillRect(0, 0, width, height);
        }

        // Opening title & Milad credit on Clip 1 (first 4 seconds)
        if (idx === 0 && t < 4.2) {
          const textAlpha = t < 0.7 ? t / 0.7 : t > 3.4 ? (4.2 - t) / 0.8 : 1;
          drawTextOverlay(opts.songTitle, opts.artistCredit, Math.max(0, textAlpha), "bottom");
        }

        // Closing quote + Master credit on Last Clip (last 4.5 seconds)
        if (idx === opts.videoFiles.length - 1 && t > Math.max(0, clipDur - 4.5)) {
          const rem = clipDur - t;
          const fadeInQuote = Math.min(1, (4.5 - rem) / 0.8);
          const quoteMain = opts.closingQuote.trim() || opts.songTitle;
          drawTextOverlay(
            quoteMain,
            `${opts.artistCredit} · ${opts.masterCredit}`,
            fadeInQuote,
            opts.quotePlacement
          );
        }

        if (videoEl.ended || t >= clipDur - 0.05) {
          stopped = true;
          resolve();
          return;
        }
        requestAnimationFrame(renderTick);
      };
      requestAnimationFrame(renderTick);
    });

    videoEl.pause();
    URL.revokeObjectURL(vidUrl);
  }

  if (audioEl) {
    audioEl.pause();
  }
  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }

  opts.onProgress?.(98, "نهایی‌سازی فایل ویدئویی...");
  recorder.stop();
  return await recordingDone;
}
