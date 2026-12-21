import { Mp3Encoder } from "@breezystack/lamejs";
import JSZip from "jszip";
import type { TeaserSectionMarker, TranscriptSegment } from "../types/project.ts";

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

export function parseSrtTimeToSec(tc: string): number {
  const parts = tc.trim().replace(",", ".").split(":");
  if (parts.length !== 3) return 0;
  const h = Number(parts[0]) || 0;
  const m = Number(parts[1]) || 0;
  const s = Number(parts[2]) || 0;
  return h * 3600 + m * 60 + s;
}

export function parseSrtToSegments(srt: string): TranscriptSegment[] {
  const blocks = srt.trim().split(/\r?\n\r?\n+/);
  const out: TranscriptSegment[] = [];
  blocks.forEach((block, i) => {
    const lines = block.split(/\r?\n/).filter(Boolean);
    const arrowLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowLineIdx === -1) return;
    const [startRaw, endRaw] = lines[arrowLineIdx].split("-->");
    const textLines = lines.slice(arrowLineIdx + 1).join(" ").trim();
    if (!textLines) return;
    out.push({
      id: `srt_${i}_${Date.now()}`,
      speaker: "",
      startSec: parseSrtTimeToSec(startRaw || "00:00:00,000"),
      endSec: parseSrtTimeToSec(endRaw || "00:00:02,000"),
      text: textLines,
    });
  });
  return out;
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

export function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8"
) {
  const blob = new Blob([content], { type: mimeType });
  downloadBlobFile(blob, filename);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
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

function floatTo16BitPcm(float32Array: Float32Array): Int16Array {
  const out = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

export function encodeAudioBufferToMp3(
  buffer: AudioBuffer,
  kbps = 192
): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const sampleBlockSize = 1152;
  const leftPcm = floatTo16BitPcm(buffer.getChannelData(0));
  const rightPcm =
    channels > 1 ? floatTo16BitPcm(buffer.getChannelData(1)) : undefined;

  const mp3Parts: BlobPart[] = [];
  for (let i = 0; i < leftPcm.length; i += sampleBlockSize) {
    const leftChunk = leftPcm.subarray(i, i + sampleBlockSize);
    const rightChunk = rightPcm
      ? rightPcm.subarray(i, i + sampleBlockSize)
      : undefined;
    const encoded = encoder.encodeBuffer(leftChunk, rightChunk);
    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Parts.push(new Uint8Array(flushed));
  }

  return new Blob(mp3Parts, { type: "audio/mpeg" });
}

export async function convertAudioBase64ToFormatBlob(
  audioBase64: string,
  mimeType: string,
  format: "wav" | "mp3"
): Promise<{ blob: Blob; ext: "wav" | "mp3" }> {
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sourceBlob = new Blob([bytes], { type: mimeType || "audio/wav" });

  if (format === "mp3" && (mimeType.includes("mpeg") || mimeType.includes("mp3"))) {
    return { blob: sourceBlob, ext: "mp3" };
  }
  if (format === "wav" && mimeType.includes("wav")) {
    return { blob: sourceBlob, ext: "wav" };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    if (format === "mp3") {
      return { blob: encodeAudioBufferToMp3(decoded, 192), ext: "mp3" };
    }
    return { blob: encodeAudioBufferToWav(decoded), ext: "wav" };
  } catch {
    return {
      blob: sourceBlob,
      ext: format === "mp3" && mimeType.includes("mpeg") ? "mp3" : "wav",
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function exportAudioAsFormat(
  audioBase64: string,
  mimeType: string,
  format: "wav" | "mp3",
  filenameBase: string
) {
  const { blob, ext } = await convertAudioBase64ToFormatBlob(
    audioBase64,
    mimeType,
    format
  );
  downloadBlobFile(blob, `${filenameBase}.${ext}`);
}

export async function exportUseSunoReleaseZip(params: {
  title: string;
  lyrics: string;
  stylePrompt: string;
  excludeStyles: string;
  slidersText: string;
  audioBase64?: string;
  mimeType?: string;
  coverDataUrl?: string;
  srtText?: string;
  videoBlob?: Blob | null;
}): Promise<void> {
  const zip = new JSZip();
  const safeName =
    params.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "MiladSuno-Track";

  const infoTxt = [
    `TITLE: ${params.title}`,
    `EXPORTED: ${new Date().toLocaleString("fa-IR")}`,
    params.slidersText,
    `\n--- STYLE PROMPT ---\n${params.stylePrompt}`,
    `\n--- EXCLUDE STYLES ---\n${params.excludeStyles}`,
    `\n--- APPROVED LYRICS ---\n${params.lyrics}`,
  ].join("\n");
  zip.file(`${safeName}_info.txt`, infoTxt);

  if (params.srtText?.trim()) {
    zip.file(`${safeName}.srt`, params.srtText);
  }

  if (params.coverDataUrl && params.coverDataUrl.includes(",")) {
    const coverBase64 = params.coverDataUrl.split(",")[1];
    zip.file(`${safeName}_cover.png`, coverBase64, { base64: true });
  }

  if (params.audioBase64) {
    const [mp3Res, wavRes] = await Promise.all([
      convertAudioBase64ToFormatBlob(
        params.audioBase64,
        params.mimeType || "audio/wav",
        "mp3"
      ),
      convertAudioBase64ToFormatBlob(
        params.audioBase64,
        params.mimeType || "audio/wav",
        "wav"
      ),
    ]);
    zip.file(`${safeName}.mp3`, mp3Res.blob);
    zip.file(`${safeName}.wav`, wavRes.blob);
  }

  if (params.videoBlob) {
    const ext = params.videoBlob.type.includes("mp4") ? "mp4" : "webm";
    zip.file(`${safeName}_video.${ext}`, params.videoBlob);
  }

  const zipBlob = await zip.generateAsync({ type: "blob" });
  downloadBlobFile(zipBlob, `${safeName}_MiladSuno_Pack.zip`);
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

/**
 * Slices and crossfades user-selected sections (Intro, Verse 2, Main Chorus, Outro)
 * into a clean ~60-second audio teaser with smooth raised-cosine crossfades.
 */
export async function buildOneMinuteTeaserAudio(
  sourceBlob: Blob,
  sections: TeaserSectionMarker[],
  crossfadeSec = 0.45
): Promise<{ blob: Blob; durationSec: number }> {
  const active = sections
    .filter((s) => s.enabled && s.endSec > s.startSec + 0.4)
    .sort((a, b) => a.startSec - b.startSec);

  if (active.length === 0) {
    throw new Error("حداقل یک بخش از ترانه (مثلاً مقدمه یا کورس) را برای ساخت تیزر فعال کنید.");
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decoded = await decodeCtx.decodeAudioData(await sourceBlob.arrayBuffer());
  await decodeCtx.close().catch(() => {});

  const sr = decoded.sampleRate;
  const channels = Math.min(2, decoded.numberOfChannels);
  const fadeSamples = Math.floor(crossfadeSec * sr);

  const segmentBuffers: Float32Array[][] = [];
  let totalSamples = 0;

  for (let idx = 0; idx < active.length; idx++) {
    const sec = active[idx];
    const startIdx = Math.max(0, Math.floor(sec.startSec * sr));
    const endIdx = Math.min(decoded.length, Math.floor(sec.endSec * sr));
    const segLen = Math.max(Math.floor(0.5 * sr), endIdx - startIdx);
    const segChannels: Float32Array[] = [];

    for (let ch = 0; ch < channels; ch++) {
      const src = decoded.getChannelData(ch);
      const buf = new Float32Array(segLen);
      for (let i = 0; i < segLen; i++) {
        const s = src[Math.min(src.length - 1, startIdx + i)];
        let env = 1;
        // Edge fade-in & fade-out for zero clicks
        const edgeIn = Math.min(fadeSamples, Math.floor(segLen * 0.2));
        const edgeOut = Math.min(fadeSamples, Math.floor(segLen * 0.2));
        if (i < edgeIn) {
          env *= 0.5 * (1 - Math.cos((Math.PI * i) / edgeIn));
        }
        if (i >= segLen - edgeOut) {
          const rem = segLen - 1 - i;
          env *= 0.5 * (1 - Math.cos((Math.PI * rem) / edgeOut));
        }
        buf[i] = s * env;
      }
      segChannels.push(buf);
    }

    segmentBuffers.push(segChannels);
    const overlap = idx > 0 ? Math.min(fadeSamples, Math.floor(segLen * 0.25)) : 0;
    totalSamples += segLen - overlap;
  }

  // Cap slightly above 62s if user selected massive sections
  const maxSamples = Math.min(totalSamples, Math.floor(64 * sr));
  const outBuf = new AudioBuffer({
    length: maxSamples,
    numberOfChannels: channels,
    sampleRate: sr,
  });

  let cursor = 0;
  for (let idx = 0; idx < segmentBuffers.length; idx++) {
    const seg = segmentBuffers[idx];
    const segLen = seg[0].length;
    const overlap = idx > 0 ? Math.min(fadeSamples, Math.floor(segLen * 0.25)) : 0;
    const writeStart = Math.max(0, cursor - overlap);

    for (let ch = 0; ch < channels; ch++) {
      const dst = outBuf.getChannelData(ch);
      const src = seg[ch];
      for (let i = 0; i < segLen; i++) {
        const pos = writeStart + i;
        if (pos >= maxSamples) break;
        dst[pos] = Math.max(-1, Math.min(1, dst[pos] + src[i]));
      }
    }
    cursor = writeStart + segLen;
    if (cursor >= maxSamples) break;
  }

  const blob = encodeAudioBufferToWav(outBuf);
  return { blob, durationSec: outBuf.duration };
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

  const ratio = Math.max(size / img.width, size / img.height);
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

  const topGrad = ctx.createLinearGradient(0, 0, 0, 420);
  topGrad.addColorStop(0, "rgba(4, 8, 15, 0.9)");
  topGrad.addColorStop(0.55, "rgba(4, 8, 15, 0.48)");
  topGrad.addColorStop(1, "rgba(4, 8, 15, 0)");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, size, 420);

  const botGrad = ctx.createLinearGradient(0, size - 320, 0, size);
  botGrad.addColorStop(0, "rgba(4, 8, 15, 0)");
  botGrad.addColorStop(0.45, "rgba(4, 8, 15, 0.56)");
  botGrad.addColorStop(1, "rgba(4, 8, 15, 0.94)");
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, size - 320, size, 320);

  const accent =
    opts.themeStyle === "gold_cinema"
      ? "#FBBF24"
      : opts.themeStyle === "emerald_portal"
      ? "#34D399"
      : "#E2E8F0";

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

  ctx.fillStyle = accent;
  ctx.font = `600 ${Math.round(30 * opts.titleScale)}px Vazirmatn, sans-serif`;
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 16;
  ctx.fillText(opts.artistCredit, size / 2, 108);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${Math.round(74 * opts.titleScale)}px Vazirmatn, sans-serif`;
  ctx.shadowBlur = 24;
  ctx.fillText(opts.songTitle || "ترانه جدید", size / 2, 196);

  ctx.shadowBlur = 0;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 110, 224);
  ctx.lineTo(size / 2 + 110, 224);
  ctx.stroke();

  ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
  ctx.font = "600 28px Vazirmatn, sans-serif";
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 14;
  ctx.fillText(opts.masterCredit, size / 2, size - 78);

  return canvas.toDataURL("image/png");
}

export function createProceduralCoverArt(
  themeStyle: "gold_cinema" | "emerald_portal" | "minimal_dark",
  variant: 1 | 2 = 1
): string {
  const size = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const centerY = variant === 1 ? 0.53 : 0.6;
  const bg = ctx.createRadialGradient(
    size * (variant === 1 ? 0.5 : 0.35),
    size * 0.45,
    60,
    size * 0.5,
    size * 0.5,
    size * 0.78
  );
  if (themeStyle === "gold_cinema") {
    bg.addColorStop(0, variant === 1 ? "#241C10" : "#15232A");
    bg.addColorStop(0.5, "#0B111C");
    bg.addColorStop(1, "#04070D");
  } else if (themeStyle === "emerald_portal") {
    bg.addColorStop(0, variant === 1 ? "#0A2A24" : "#0E1D34");
    bg.addColorStop(0.55, "#07121E");
    bg.addColorStop(1, "#04070D");
  } else {
    bg.addColorStop(0, variant === 1 ? "#171E2B" : "#1B1626");
    bg.addColorStop(0.6, "#090E17");
    bg.addColorStop(1, "#030509");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const ringColor =
    themeStyle === "gold_cinema"
      ? "rgba(251, 191, 36, 0.24)"
      : themeStyle === "emerald_portal"
      ? "rgba(52, 211, 153, 0.24)"
      : "rgba(226, 232, 240, 0.16)";

  if (variant === 1) {
    for (let r = 170; r <= 450; r += 54) {
      ctx.beginPath();
      ctx.arc(size / 2, size * centerY, r, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = r === 278 ? 3.5 : 1.5;
      ctx.stroke();
    }
  } else {
    // Variant 2: atmospheric aurora horizon & vertical frequency bars
    for (let i = 0; i < 42; i++) {
      const bx = 130 + i * 22;
      const norm = i / 41;
      const barH =
        60 + Math.abs(Math.sin(norm * Math.PI * 3.5)) * 220 * Math.sin(norm * Math.PI);
      ctx.fillStyle = ringColor;
      ctx.fillRect(bx, size * 0.56 - barH / 2, 10, barH);
    }
  }

  ctx.beginPath();
  for (let x = 140; x <= size - 140; x += 6) {
    const norm = (x - 140) / (size - 280);
    const env = Math.sin(norm * Math.PI);
    const y =
      size * centerY +
      Math.sin(norm * (variant === 1 ? 26 : 18)) * 68 * env +
      Math.cos(norm * 13) * 28 * env;
    if (x === 140) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle =
    themeStyle === "gold_cinema"
      ? "rgba(251, 191, 36, 0.7)"
      : "rgba(16, 185, 129, 0.7)";
  ctx.lineWidth = 4;
  ctx.stroke();

  return canvas.toDataURL("image/png");
}

function chooseSupportedVideoRecorderMime(): {
  mimeType: string;
  ext: "mp4" | "webm";
} {
  const candidates: Array<{ mime: string; ext: "mp4" | "webm" }> = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4;codecs=avc1,opus", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, ext: c.ext };
    }
  }
  return { mimeType: "video/webm", ext: "webm" };
}

export interface MontageRenderOptions {
  videoFiles: File[];
  audioFileOrUrl?: Blob | string | null;
  audioOffsetSec?: number; // e.g. -2.0 to +2.0 (seconds)
  transitionStyle?: "cross_dissolve" | "cinematic_fade" | "zoom_blend";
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

  let audioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;
  let objectAudioUrl: string | null = null;
  if (opts.audioFileOrUrl) {
    try {
      audioEl = document.createElement("audio");
      audioEl.crossOrigin = "anonymous";
      if (typeof opts.audioFileOrUrl === "string") {
        audioEl.src = opts.audioFileOrUrl;
      } else {
        objectAudioUrl = URL.createObjectURL(opts.audioFileOrUrl);
        audioEl.src = objectAudioUrl;
      }
      audioCtx = new AudioContext();
      const srcNode = audioCtx.createMediaElementSource(audioEl);
      const destNode = audioCtx.createMediaStreamDestination();
      srcNode.connect(destNode);
      destNode.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Video-only fallback if browser rejects media element source
    }
  }

  const chosen = chooseSupportedVideoRecorderMime();
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mimeType,
    videoBitsPerSecond: 4_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const recordingDone = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(
        new Blob(chunks, {
          type: chosen.ext === "mp4" ? "video/mp4" : "video/webm",
        })
      );
    };
  });

  if (document.fonts) {
    await document.fonts.ready.catch(() => {});
  }

  recorder.start(250);

  const offsetSec = opts.audioOffsetSec || 0;
  if (audioEl) {
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    if (offsetSec > 0) {
      // Positive offset: start audio slightly inside track
      audioEl.currentTime = offsetSec;
      await audioEl.play().catch(() => {});
    } else if (offsetSec < 0) {
      // Negative offset: delay audio start by |offsetSec| seconds
      setTimeout(() => {
        void audioEl?.play().catch(() => {});
      }, Math.abs(offsetSec) * 1000);
    } else {
      await audioEl.play().catch(() => {});
    }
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
    ctx.shadowColor = "rgba(0,0,0,0.92)";
    ctx.shadowBlur = 20;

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

  const drawCoverVideo = (
    videoEl: HTMLVideoElement,
    zoomFactor = 1,
    alpha = 1
  ) => {
    if (videoEl.videoWidth <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const scale =
      Math.max(width / videoEl.videoWidth, height / videoEl.videoHeight) *
      zoomFactor;
    const dw = videoEl.videoWidth * scale;
    const dh = videoEl.videoHeight * scale;
    ctx.drawImage(videoEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
  };

  // Preload elements cleanly so cross-dissolve between clips is seamless
  const loadedVideos: Array<{
    el: HTMLVideoElement;
    url: string;
    duration: number;
  }> = [];
  for (const file of opts.videoFiles) {
    const el = document.createElement("video");
    const url = URL.createObjectURL(file);
    el.src = url;
    el.muted = Boolean(opts.audioFileOrUrl);
    el.playsInline = true;
    await new Promise<void>((resolve) => {
      el.onloadedmetadata = () => resolve();
      el.onerror = () => resolve();
    });
    loadedVideos.push({
      el,
      url,
      duration: Math.min(16, Math.max(2, el.duration || 6)),
    });
  }

  const transitionMode = opts.transitionStyle || "cross_dissolve";
  const dissolveDur = 0.75;

  for (let idx = 0; idx < loadedVideos.length; idx++) {
    const current = loadedVideos[idx];
    const nextVid = loadedVideos[idx + 1] || null;
    opts.onProgress?.(
      Math.round(((idx + 0.1) / loadedVideos.length) * 90),
      `در حال رندر تمیز کلیپ ${idx + 1} از ${loadedVideos.length} با ترنزیشن سینمایی...`
    );

    await current.el.play().catch(() => {});
    let nextStarted = false;

    await new Promise<void>((resolve) => {
      let stopped = false;
      const renderTick = () => {
        if (stopped) return;
        const t = current.el.currentTime;
        const clipDur = current.duration;

        ctx.fillStyle = "#050911";
        ctx.fillRect(0, 0, width, height);

        const zoomScale =
          transitionMode === "zoom_blend"
            ? 1 + Math.min(0.06, (t / clipDur) * 0.06)
            : 1;

        if (nextVid && t >= clipDur - dissolveDur && transitionMode !== "cinematic_fade") {
          if (!nextStarted) {
            nextStarted = true;
            nextVid.el.currentTime = 0;
            void nextVid.el.play().catch(() => {});
          }
          const blend = Math.min(1, Math.max(0, (t - (clipDur - dissolveDur)) / dissolveDur));
          drawCoverVideo(current.el, zoomScale, 1 - blend * 0.6);
          drawCoverVideo(nextVid.el, 1.0, blend);
        } else {
          drawCoverVideo(current.el, zoomScale, 1);
          let fadeAlpha = 0;
          if (idx === 0 && t < 0.65) fadeAlpha = 1 - t / 0.65;
          if (transitionMode === "cinematic_fade" && clipDur - t < 0.65) {
            fadeAlpha = Math.max(fadeAlpha, 1 - (clipDur - t) / 0.65);
          }
          if (idx === loadedVideos.length - 1 && clipDur - t < 0.65) {
            fadeAlpha = Math.max(fadeAlpha, 1 - (clipDur - t) / 0.65);
          }
          if (fadeAlpha > 0) {
            ctx.fillStyle = `rgba(5, 9, 17, ${Math.min(1, fadeAlpha)})`;
            ctx.fillRect(0, 0, width, height);
          }
        }

        if (idx === 0 && t < 4.2) {
          const textAlpha = t < 0.7 ? t / 0.7 : t > 3.4 ? (4.2 - t) / 0.8 : 1;
          drawTextOverlay(
            opts.songTitle,
            opts.artistCredit,
            Math.max(0, textAlpha),
            "bottom"
          );
        }

        if (idx === loadedVideos.length - 1 && t > Math.max(0, clipDur - 4.5)) {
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

        if (current.el.ended || t >= clipDur - 0.04) {
          stopped = true;
          resolve();
          return;
        }
        requestAnimationFrame(renderTick);
      };
      requestAnimationFrame(renderTick);
    });

    current.el.pause();
  }

  loadedVideos.forEach((v) => URL.revokeObjectURL(v.url));
  if (audioEl) audioEl.pause();
  if (objectAudioUrl) URL.revokeObjectURL(objectAudioUrl);
  if (audioCtx) await audioCtx.close().catch(() => {});

  opts.onProgress?.(98, "نهایی‌سازی ویدئوی نهایی...");
  recorder.stop();
  return await recordingDone;
}

export interface BurnSubtitlesVideoOptions {
  videoFile: File;
  audioBlob?: Blob | null;
  audioOffsetSec?: number;
  segments: TranscriptSegment[];
  subtitleOffsetSec?: number;
  subtitlePlacement?: "bottom" | "center";
  onProgress?: (percent: number, stageFa: string) => void;
}

/**
 * Renders a video (e.g. NotebookLM / Gemini video) with burned-in Persian RTL subtitles
 * and optional synced cloned voice / music overlay into a single downloadable MP4/WebM file.
 */
export async function renderVideoWithSubtitlesAndAudio(
  opts: BurnSubtitlesVideoOptions
): Promise<Blob> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("مرورگر از پردازش ویدئو پشتیبانی نمی‌کند.");

  const stream = canvas.captureStream(30);

  let audioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;
  let audioUrl: string | null = null;

  if (opts.audioBlob) {
    try {
      audioEl = document.createElement("audio");
      audioUrl = URL.createObjectURL(opts.audioBlob);
      audioEl.src = audioUrl;
      audioCtx = new AudioContext();
      const srcNode = audioCtx.createMediaElementSource(audioEl);
      const destNode = audioCtx.createMediaStreamDestination();
      srcNode.connect(destNode);
      destNode.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Fallback gracefully
    }
  }

  const videoEl = document.createElement("video");
  const vidUrl = URL.createObjectURL(opts.videoFile);
  videoEl.src = vidUrl;
  videoEl.muted = Boolean(opts.audioBlob);
  videoEl.playsInline = true;

  await new Promise<void>((resolve) => {
    videoEl.onloadedmetadata = () => resolve();
    videoEl.onerror = () => resolve();
  });

  if (document.fonts) {
    await document.fonts.ready.catch(() => {});
  }

  const chosen = chooseSupportedVideoRecorderMime();
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mimeType,
    videoBitsPerSecond: 4_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(
        new Blob(chunks, {
          type: chosen.ext === "mp4" ? "video/mp4" : "video/webm",
        })
      );
    };
  });

  recorder.start(250);
  const aOffset = opts.audioOffsetSec || 0;
  if (audioEl) {
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    if (aOffset >= 0) {
      audioEl.currentTime = aOffset;
      await audioEl.play().catch(() => {});
    } else {
      setTimeout(() => {
        void audioEl?.play().catch(() => {});
      }, Math.abs(aOffset) * 1000);
    }
  }

  await videoEl.play().catch(() => {});
  const totalDur = Math.max(2, videoEl.duration || 10);
  const subOffset = opts.subtitleOffsetSec || 0;

  await new Promise<void>((resolve) => {
    let stopped = false;
    const drawSubtitle = (text: string) => {
      ctx.save();
      ctx.textAlign = "center";
      ctx.direction = "rtl";
      ctx.font = "700 34px Vazirmatn, sans-serif";

      const words = text.split(/\s+/);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > width - 180 && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);

      const lineH = 44;
      const boxH = lines.length * lineH + 26;
      const baseTop =
        opts.subtitlePlacement === "center"
          ? height * 0.5 - boxH / 2
          : height - boxH - 42;

      ctx.fillStyle = "rgba(5, 9, 17, 0.78)";
      ctx.beginPath();
      ctx.roundRect(90, baseTop, width - 180, boxH, 14);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 10;
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, baseTop + 40 + idx * lineH);
      });
      ctx.restore();
    };

    const tick = () => {
      if (stopped) return;
      const t = videoEl.currentTime;
      ctx.fillStyle = "#050911";
      ctx.fillRect(0, 0, width, height);

      if (videoEl.videoWidth > 0) {
        const scale = Math.min(width / videoEl.videoWidth, height / videoEl.videoHeight);
        const dw = videoEl.videoWidth * scale;
        const dh = videoEl.videoHeight * scale;
        ctx.drawImage(videoEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
      }

      const activeCue = opts.segments.find(
        (s) => t >= s.startSec + subOffset && t <= s.endSec + subOffset
      );
      if (activeCue?.text) {
        drawSubtitle(activeCue.text);
      }

      opts.onProgress?.(
        Math.min(96, Math.round((t / totalDur) * 95)),
        "در حال چاپ زیرنویس فارسی و میکس صدا روی ویدئو..."
      );

      if (videoEl.ended || t >= totalDur - 0.05) {
        stopped = true;
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  videoEl.pause();
  URL.revokeObjectURL(vidUrl);
  if (audioEl) audioEl.pause();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  if (audioCtx) await audioCtx.close().catch(() => {});

  opts.onProgress?.(99, "نهایی‌سازی خروجی ویدئو...");
  recorder.stop();
  return await donePromise;
}

/**
 * Combines a square Cover Art image and track audio into a downloadable MP4/WebM music video clip.
 */
export async function renderCoverWithAudioToVideo(params: {
  coverDataUrl: string;
  audioBase64: string;
  mimeType: string;
  songTitle: string;
  maxDurationSec?: number;
}): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("خطا در بارگذاری تصویر کاور."));
    img.src = params.coverDataUrl;
  });

  const binary = atob(params.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const audioBlob = new Blob([bytes], { type: params.mimeType || "audio/wav" });
  const audioUrl = URL.createObjectURL(audioBlob);
  const audioEl = document.createElement("audio");
  audioEl.src = audioUrl;

  await new Promise<void>((resolve) => {
    audioEl.onloadedmetadata = () => resolve();
    audioEl.onerror = () => resolve();
  });

  const stream = canvas.captureStream(24);
  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioContext();
    const src = audioCtx.createMediaElementSource(audioEl);
    const dest = audioCtx.createMediaStreamDestination();
    src.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch {
    // fallback video only
  }

  const chosen = chooseSupportedVideoRecorderMime();
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mimeType,
    videoBitsPerSecond: 3_200_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () =>
      resolve(
        new Blob(chunks, {
          type: chosen.ext === "mp4" ? "video/mp4" : "video/webm",
        })
      );
  });

  recorder.start(250);
  if (audioCtx && audioCtx.state === "suspended") {
    await audioCtx.resume().catch(() => {});
  }
  await audioEl.play().catch(() => {});

  const durationCap = Math.min(params.maxDurationSec || 45, Math.max(4, audioEl.duration || 15));

  await new Promise<void>((resolve) => {
    let stopped = false;
    const draw = () => {
      if (stopped) return;
      const t = audioEl.currentTime;
      const zoom = 1 + (t / durationCap) * 0.04;
      const dw = size * zoom;
      const dh = size * zoom;
      ctx.fillStyle = "#040810";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

      // Animated pulse ring around title bar
      const pulse = 0.45 + 0.35 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(16, 185, 129, ${pulse * 0.6})`;
      ctx.fillRect(100, size - 68, ((size - 200) * Math.min(1, t / durationCap)), 5);

      if (audioEl.ended || t >= durationCap - 0.05) {
        stopped = true;
        resolve();
        return;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });

  audioEl.pause();
  URL.revokeObjectURL(audioUrl);
  if (audioCtx) await audioCtx.close().catch(() => {});
  recorder.stop();
  const blob = await donePromise;
  return { blob, ext: chosen.ext };
}
