export interface MasteringOptions {
  windCutHz: number; // 60 to 240 Hz (High-pass wind & rumble cut)
  noiseSuppression: number; // 0 to 100 (traffic/fan/hiss noise floor gate)
  highHissCutHz: number; // 6500 to 16000 Hz (air/sibilance smoothing)
  vocalPresenceBoost: number; // 0 to 100 (vocal clarity & chest warmth)
  compressionLevel: number; // 0 to 100 (broadcast leveling)
}

export interface MasteringResult {
  masteredBlob: Blob;
  masteredBase64: string;
  mimeType: string;
  durationSec: number;
  noiseReductionDb: number;
  peakBeforeDb: number;
  peakAfterDb: number;
  summaryFa: string;
}

export const MASTERING_PRESETS: Array<{
  id: string;
  labelFa: string;
  descriptionFa: string;
  options: MasteringOptions;
}> = [
  {
    id: "music_vocal_master",
    labelFa: "مسترینگ نهایی موزیک و تقویت وکال",
    descriptionFa: "بالانس صدای خواننده و سازها، گرمای بیس، شفافیت فرکانس بالا و افزایش ولوم",
    options: {
      windCutHz: 42,
      noiseSuppression: 14,
      highHissCutHz: 15800,
      vocalPresenceBoost: 86,
      compressionLevel: 78,
    },
  },
  {
    id: "persian_instruments_balance",
    labelFa: "شفاف‌سازی سازهای ایرانی و خواننده",
    descriptionFa: "برجسته‌کردن کمانچه و تار و سه‌تار در کنار وکال شفاف بدون دیستورشن",
    options: {
      windCutHz: 52,
      noiseSuppression: 18,
      highHissCutHz: 15000,
      vocalPresenceBoost: 80,
      compressionLevel: 64,
    },
  },
  {
    id: "outdoor_wind",
    labelFa: "حذف باد و فضای باز",
    descriptionFa: "قطع کامل صدای باد، غرش بم و نویز محیط آزاد",
    options: {
      windCutHz: 185,
      noiseSuppression: 78,
      highHissCutHz: 9500,
      vocalPresenceBoost: 72,
      compressionLevel: 68,
    },
  },
  {
    id: "traffic_street",
    labelFa: "حذف صدای ماشین و خیابان",
    descriptionFa: "تصفیه همهمه ترافیک، موتور خودرو و هیس هوا",
    options: {
      windCutHz: 150,
      noiseSuppression: 85,
      highHissCutHz: 8800,
      vocalPresenceBoost: 80,
      compressionLevel: 74,
    },
  },
  {
    id: "studio_podcast",
    labelFa: "پادکست استودیویی شفاف",
    descriptionFa: "گرمای رادیویی، حذف هیس میکروفون و تراز حرفه‌ای صدا",
    options: {
      windCutHz: 95,
      noiseSuppression: 52,
      highHissCutHz: 12500,
      vocalPresenceBoost: 75,
      compressionLevel: 70,
    },
  },
  {
    id: "gentle_clean",
    labelFa: "پاکسازی ملایم و طبیعی",
    descriptionFa: "حفظ حداکثری بافت طبیعی صدا با حذف نویز پایه",
    options: {
      windCutHz: 80,
      noiseSuppression: 38,
      highHissCutHz: 14000,
      vocalPresenceBoost: 45,
      compressionLevel: 45,
    },
  },
];

function computeDb(linear: number): number {
  if (linear <= 0.00001) return -96;
  return Math.round(20 * Math.log10(linear) * 10) / 10;
}

/**
 * Adaptive frame-based spectral/amplitude noise floor attenuator.
 * Estimates the quietest 15% of frames as ambient noise floor (wind, traffic, air hiss)
 * and smoothly attenuates sub-threshold frames using soft-knee expansion.
 */
function applyAdaptiveNoiseGate(
  buffer: AudioBuffer,
  strengthPct: number
): { estimatedNoiseReductionDb: number } {
  if (strengthPct <= 0) return { estimatedNoiseReductionDb: 0 };

  const sampleRate = buffer.sampleRate;
  const frameSize = Math.max(128, Math.floor(sampleRate * 0.015)); // 15ms frames
  const strength = Math.min(1, Math.max(0, strengthPct / 100));

  let totalGainDropDb = 0;
  let channelCounted = 0;

  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    const numFrames = Math.ceil(data.length / frameSize);
    const frameRms = new Float32Array(numFrames);

    for (let f = 0; f < numFrames; f++) {
      const start = f * frameSize;
      const end = Math.min(data.length, start + frameSize);
      let sumSq = 0;
      for (let i = start; i < end; i++) {
        sumSq += data[i] * data[i];
      }
      frameRms[f] = Math.sqrt(sumSq / Math.max(1, end - start));
    }

    // Estimate ambient noise floor from 18th percentile RMS frame
    const sorted = Float32Array.from(frameRms).sort();
    const noiseFloor = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.18))];
    const speechRef = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.85))];

    // Threshold sits comfortably above ambient noise floor, below vocal peaks
    const threshold = Math.min(
      speechRef * 0.35,
      Math.max(0.004, noiseFloor * (1.8 + strength * 2.2))
    );
    const floorAttenuation = 1 - strength * 0.88; // down to -18dB during silence/noise

    // Compute target gain per frame with hangover smoothing (prevents chopping word endings)
    const targetGains = new Float32Array(numFrames);
    let hangover = 0;
    for (let f = 0; f < numFrames; f++) {
      const rms = frameRms[f];
      if (rms >= threshold) {
        targetGains[f] = 1;
        hangover = 5; // ~75ms smooth release tail
      } else if (hangover > 0) {
        hangover--;
        targetGains[f] = 0.82 + 0.18 * (hangover / 5);
      } else {
        const ratio = Math.max(0, rms / Math.max(0.0001, threshold));
        targetGains[f] = floorAttenuation + (1 - floorAttenuation) * (ratio * ratio);
      }
    }

    // Smooth gain transitions across samples
    let smoothedGain = targetGains[0] ?? 1;
    let suppressedSamples = 0;
    let suppressedGainSum = 0;

    for (let i = 0; i < data.length; i++) {
      const fIdx = Math.min(numFrames - 1, Math.floor(i / frameSize));
      const desired = targetGains[fIdx];
      const coeff = desired > smoothedGain ? 0.015 : 0.003; // fast attack, smooth release
      smoothedGain += (desired - smoothedGain) * coeff;
      data[i] *= smoothedGain;
      if (smoothedGain < 0.7) {
        suppressedSamples++;
        suppressedGainSum += smoothedGain;
      }
    }

    const avgAtten =
      suppressedSamples > 0 ? suppressedGainSum / suppressedSamples : 1 - strength * 0.4;
    totalGainDropDb += Math.abs(computeDb(Math.max(0.08, avgAtten)));
    channelCounted++;
  }

  return {
    estimatedNoiseReductionDb: Math.round(
      (totalGainDropDb / Math.max(1, channelCounted)) * 10
    ) / 10,
  };
}

function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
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

export async function masterVoiceAudio(
  sourceBlob: Blob,
  options: MasteringOptions
): Promise<MasteringResult> {
  const rawArrayBuffer = await sourceBlob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();

  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(rawArrayBuffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  // Measure input peak
  let peakBefore = 0;
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    const chData = decoded.getChannelData(ch);
    for (let i = 0; i < chData.length; i++) {
      const abs = Math.abs(chData[i]);
      if (abs > peakBefore) peakBefore = abs;
    }
  }

  // Clone buffer for offline DSP chain
  const offlineCtx = new OfflineAudioContext(
    decoded.numberOfChannels,
    decoded.length,
    decoded.sampleRate
  );

  // Step 1: Adaptive noise floor gate on a working copy
  const workingBuffer = offlineCtx.createBuffer(
    decoded.numberOfChannels,
    decoded.length,
    decoded.sampleRate
  );
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    workingBuffer.copyToChannel(decoded.getChannelData(ch), ch);
  }
  const gateStats = applyAdaptiveNoiseGate(workingBuffer, options.noiseSuppression);

  const source = offlineCtx.createBufferSource();
  source.buffer = workingBuffer;

  // Step 2: Steep Wind & Sub-Bass High-Pass (2 cascaded 2nd-order HPF = 24dB/oct)
  const hpf1 = offlineCtx.createBiquadFilter();
  hpf1.type = "highpass";
  hpf1.frequency.value = options.windCutHz;
  hpf1.Q.value = 0.707;

  const hpf2 = offlineCtx.createBiquadFilter();
  hpf2.type = "highpass";
  hpf2.frequency.value = options.windCutHz;
  hpf2.Q.value = 0.707;

  // Step 3: Mud Cut (340Hz) + Chest Warmth (185Hz) + Vocal Presence (3.2kHz)
  const presenceFactor = options.vocalPresenceBoost / 100;

  const warmthEq = offlineCtx.createBiquadFilter();
  warmthEq.type = "peaking";
  warmthEq.frequency.value = 185;
  warmthEq.Q.value = 1.1;
  warmthEq.gain.value = 2.2 * presenceFactor;

  const mudCutEq = offlineCtx.createBiquadFilter();
  mudCutEq.type = "peaking";
  mudCutEq.frequency.value = 340;
  mudCutEq.Q.value = 1.4;
  mudCutEq.gain.value = -2.8 * presenceFactor;

  const clarityEq = offlineCtx.createBiquadFilter();
  clarityEq.type = "peaking";
  clarityEq.frequency.value = 3200;
  clarityEq.Q.value = 1.0;
  clarityEq.gain.value = 3.6 * presenceFactor;

  // Step 4: Air Sheen Shelf + High-Frequency Hiss & Wind Sibilance Filter
  const airShelfEq = offlineCtx.createBiquadFilter();
  airShelfEq.type = "highshelf";
  airShelfEq.frequency.value = 10500;
  airShelfEq.gain.value = options.noiseSuppression <= 30 ? 2.4 * presenceFactor : 0.6;

  const deEssEq = offlineCtx.createBiquadFilter();
  deEssEq.type = "peaking";
  deEssEq.frequency.value = 6400;
  deEssEq.Q.value = 2.2;
  deEssEq.gain.value = -2.4 * (options.noiseSuppression / 100);

  const lpf = offlineCtx.createBiquadFilter();
  lpf.type = "lowpass";
  lpf.frequency.value = options.highHissCutHz;
  lpf.Q.value = 0.707;

  // Step 5: Broadcast & Music Compressor
  const compFactor = options.compressionLevel / 100;
  const compressor = offlineCtx.createDynamicsCompressor();
  compressor.threshold.value = -14 - compFactor * 14;
  compressor.knee.value = 16;
  compressor.ratio.value = 2 + compFactor * 4.5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.16;

  // Chain nodes
  source.connect(hpf1);
  hpf1.connect(hpf2);
  hpf2.connect(warmthEq);
  warmthEq.connect(mudCutEq);
  mudCutEq.connect(clarityEq);
  clarityEq.connect(airShelfEq);
  airShelfEq.connect(deEssEq);
  deEssEq.connect(lpf);
  lpf.connect(compressor);
  compressor.connect(offlineCtx.destination);

  source.start(0);
  const rendered = await offlineCtx.startRendering();

  // Final Soft-Knee Loudness Maximizer & Peak Normalization (-0.7 dBFS)
  let peakAfterRaw = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const chData = rendered.getChannelData(ch);
    for (let i = 0; i < chData.length; i++) {
      const abs = Math.abs(chData[i]);
      if (abs > peakAfterRaw) peakAfterRaw = abs;
    }
  }

  const loudnessDrive = 1 + compFactor * 0.55;
  const targetPeak = 0.92;
  const normGain =
    peakAfterRaw > 0.01 ? Math.min(4.2, targetPeak / peakAfterRaw) : 1.0;
  let peakAfter = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const chData = rendered.getChannelData(ch);
    for (let i = 0; i < chData.length; i++) {
      const pre = chData[i] * normGain * loudnessDrive;
      // Soft-saturation harmonic warmth prevents harsh clipping while lifting perceived volume
      const v = Math.max(-0.96, Math.min(0.96, Math.tanh(pre * 0.96) / Math.tanh(0.96)));
      chData[i] = v;
      if (Math.abs(v) > peakAfter) peakAfter = Math.abs(v);
    }
  }

  const masteredBlob = encodeAudioBufferToWavBlob(rendered);
  const masteredBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result;
      if (typeof res !== "string") {
        reject(new Error("خطا در آماده‌سازی خروجی مسترشده."));
        return;
      }
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("خطا در تبدیل فایل مستر."));
    reader.readAsDataURL(masteredBlob);
  });

  const summaryParts = [
    `برش باد زیر ${options.windCutHz}Hz`,
    `حذف نویز ${options.noiseSuppression}%`,
    `وضوح وکال ${options.vocalPresenceBoost}%`,
  ];

  return {
    masteredBlob,
    masteredBase64,
    mimeType: "audio/wav",
    durationSec: rendered.duration,
    noiseReductionDb: gateStats.estimatedNoiseReductionDb,
    peakBeforeDb: computeDb(peakBefore),
    peakAfterDb: computeDb(peakAfter),
    summaryFa: summaryParts.join(" · "),
  };
}
