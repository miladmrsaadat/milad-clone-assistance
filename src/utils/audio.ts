export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("خطا در خواندن فایل صوتی."));
        return;
      }
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error("خطا در تبدیل فایل صوتی."));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export async function decodeAudioPeaks(
  source: Blob | string,
  mimeType = "audio/wav",
  barCount = 84
): Promise<{ peaks: number[]; durationSec: number }> {
  const blob = typeof source === "string" ? base64ToBlob(source, mimeType) : source;
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const rawValues: number[] = [];
    let maxVal = 0;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let peak = 0;
      let sumSquares = 0;
      const count = Math.max(1, end - start);
      for (let j = start; j < end; j++) {
        const val = Math.abs(channelData[j]);
        if (val > peak) peak = val;
        sumSquares += val * val;
      }
      const rms = Math.sqrt(sumSquares / count);
      const blended = peak * 0.58 + rms * 0.42;
      rawValues.push(blended);
      if (blended > maxVal) maxVal = blended;
    }

    const normalizer = maxVal > 0.008 ? maxVal : 1;
    const normalized = rawValues.map((p) => {
      const ratio = p / normalizer;
      return Math.max(0.07, Math.min(1, Math.pow(ratio, 0.88)));
    });

    return {
      peaks: normalized,
      durationSec: audioBuffer.duration,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function triggerAudioDownload(base64: string, mimeType: string, filename: string) {
  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
