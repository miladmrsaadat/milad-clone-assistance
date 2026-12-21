import type { StemLayerSet, StemMixSettings } from "../types/project.ts";
import { blobToBase64 } from "./audio.ts";
import { encodeAudioBufferToWav } from "./audioExport.ts";

export const DEFAULT_STEM_MIX_SETTINGS: StemMixSettings = {
  vocalGainDb: 1.5,
  instrumentsGainDb: 0,
  bassDrumsGainDb: 0.5,
  presenceBoostDb: 2.0,
  warmthGainDb: 1.0,
  reverbMix: 0.14,
};

function createStudioReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.65,
  decay = 2.6
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] =
        (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay) * 0.45;
    }
  }
  return impulse;
}

/**
 * Separates a stereo or mono song into 4 workable stems using Mid/Side vocal-center extraction
 * plus Linkwitz-Riley 4th-order spectral crossover bands inside Web Audio OfflineAudioContext.
 */
export async function separateAudioIntoStems(
  audioBlob: Blob
): Promise<StemLayerSet> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const tempCtx = new AudioCtx();
  const decoded = await tempCtx.decodeAudioData(await audioBlob.arrayBuffer());
  await tempCtx.close().catch(() => {});

  const sr = decoded.sampleRate;
  const len = decoded.length;
  const L = decoded.getChannelData(0);
  const R = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : L;

  // Build Mid/Side raw signals for phase vocal-center separation
  const vocalRawBuf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sr });
  const sideRawBuf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sr });
  const karaokeRawBuf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sr });
  const fullStereoBuf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sr });

  const vL = vocalRawBuf.getChannelData(0);
  const vR = vocalRawBuf.getChannelData(1);
  const sL = sideRawBuf.getChannelData(0);
  const sR = sideRawBuf.getChannelData(1);
  const kL = karaokeRawBuf.getChannelData(0);
  const kR = karaokeRawBuf.getChannelData(1);
  const fL = fullStereoBuf.getChannelData(0);
  const fR = fullStereoBuf.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const left = L[i];
    const right = R[i];
    const mid = (left + right) * 0.5;
    const side = (left - right) * 0.5;
    // Center-focused vocal isolates common-mode energy while attenuating hard-panned stereo instruments
    const centerVocal = mid - Math.abs(side) * 0.45 * Math.sign(mid);
    vL[i] = centerVocal;
    vR[i] = centerVocal;

    // Stereo instrument side spread + subtle mid bleed suppression
    sL[i] = left - centerVocal * 0.72;
    sR[i] = right - centerVocal * 0.72;

    // Karaoke / Instrumental preserves bass + stereo instruments with center suppressed in vocal band
    kL[i] = left - mid * 0.68;
    kR[i] = right - mid * 0.68;

    fL[i] = left;
    fR[i] = right;
  }

  // 1) Lead Vocal Band (200Hz HPF + 6.5kHz LPF + vocal presence lift)
  const renderVocal = async () => {
    const off = new OfflineAudioContext(2, len, sr);
    const src = off.createBufferSource();
    src.buffer = vocalRawBuf;
    const hp = off.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 195;
    hp.Q.value = 0.85;
    const lp = off.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6800;
    lp.Q.value = 0.75;
    const pres = off.createBiquadFilter();
    pres.type = "peaking";
    pres.frequency.value = 2650;
    pres.Q.value = 1.1;
    pres.gain.value = 3.2;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(pres);
    pres.connect(off.destination);
    src.start(0);
    return off.startRendering();
  };

  // 2) Bass & Drums (< 225Hz tight sub + transient low-mid punch)
  const renderBassDrums = async () => {
    const off = new OfflineAudioContext(2, len, sr);
    const src = off.createBufferSource();
    src.buffer = fullStereoBuf;
    const lp1 = off.createBiquadFilter();
    lp1.type = "lowpass";
    lp1.frequency.value = 230;
    lp1.Q.value = 0.85;
    const lp2 = off.createBiquadFilter();
    lp2.type = "lowpass";
    lp2.frequency.value = 250;
    lp2.Q.value = 0.75;
    const subWarmth = off.createBiquadFilter();
    subWarmth.type = "peaking";
    subWarmth.frequency.value = 88;
    subWarmth.gain.value = 2.5;
    src.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(subWarmth);
    subWarmth.connect(off.destination);
    src.start(0);
    return off.startRendering();
  };

  // 3) Melodic & Traditional Instruments (> 235Hz stereo residual + airy shimmer)
  const renderInstruments = async () => {
    const off = new OfflineAudioContext(2, len, sr);
    const src = off.createBufferSource();
    src.buffer = sideRawBuf;
    const hp = off.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 235;
    hp.Q.value = 0.75;
    const air = off.createBiquadFilter();
    air.type = "highshelf";
    air.frequency.value = 5500;
    air.gain.value = 2.0;
    src.connect(hp);
    hp.connect(air);
    air.connect(off.destination);
    src.start(0);
    return off.startRendering();
  };

  // 4) Full Instrumental Bed (preserves <190Hz bass cleanly + center-suppressed >190Hz)
  const renderInstrumentalBed = async () => {
    const off = new OfflineAudioContext(2, len, sr);
    const lowSrc = off.createBufferSource();
    lowSrc.buffer = fullStereoBuf;
    const lowPass = off.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 195;

    const midSrc = off.createBufferSource();
    midSrc.buffer = karaokeRawBuf;
    const highPass = off.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 195;

    lowSrc.connect(lowPass);
    lowPass.connect(off.destination);
    midSrc.connect(highPass);
    highPass.connect(off.destination);

    lowSrc.start(0);
    midSrc.start(0);
    return off.startRendering();
  };

  const [vocalBuf, bassBuf, instBuf, karaokeBuf] = await Promise.all([
    renderVocal(),
    renderBassDrums(),
    renderInstruments(),
    renderInstrumentalBed(),
  ]);

  const [vocalBase64, bassDrumsBase64, instrumentsBase64, instrumentalBase64] =
    await Promise.all([
      blobToBase64(encodeAudioBufferToWav(vocalBuf)),
      blobToBase64(encodeAudioBufferToWav(bassBuf)),
      blobToBase64(encodeAudioBufferToWav(instBuf)),
      blobToBase64(encodeAudioBufferToWav(karaokeBuf)),
    ]);

  return {
    vocalBase64,
    bassDrumsBase64,
    instrumentsBase64,
    instrumentalBase64,
    mimeType: "audio/wav",
    durationSec: decoded.duration,
    methodLabelFa: "جداسازی ۴ لایه DSP (Mid/Side و فیلترهای باند فرکانسی استودیویی)",
    createdAt: Date.now(),
  };
}

/**
 * Re-mixes and masters the separated Vocal, Instruments, and Bass/Drums layers
 * with individual gains, vocal presence, warmth, algorithmic hall reverb, and soft-knee limiter.
 */
export async function mixAndMasterStems(
  stems: StemLayerSet,
  mix: StemMixSettings
): Promise<{ blob: Blob; base64: string; durationSec: number }> {
  const decodeBase64 = async (b64: string, ctx: AudioContext) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return ctx.decodeAudioData(bytes.buffer);
  };

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const tempCtx = new AudioCtx();
  const [vocalBuf, instBuf, bassBuf] = await Promise.all([
    decodeBase64(stems.vocalBase64, tempCtx),
    decodeBase64(stems.instrumentsBase64, tempCtx),
    decodeBase64(stems.bassDrumsBase64, tempCtx),
  ]);
  await tempCtx.close().catch(() => {});

  const sr = vocalBuf.sampleRate;
  const len = Math.max(vocalBuf.length, instBuf.length, bassBuf.length);
  const off = new OfflineAudioContext(2, len, sr);

  const dbToLinear = (db: number) => Math.pow(10, db / 20);

  // Master bus: compressor + soft-knee saturation guard
  const masterBus = off.createGain();
  masterBus.gain.value = 0.96;

  const comp = off.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 8;
  comp.ratio.value = 3.2;
  comp.attack.value = 0.008;
  comp.release.value = 0.16;

  const limiter = off.createDynamicsCompressor();
  limiter.threshold.value = -1.2;
  limiter.knee.value = 2;
  limiter.ratio.value = 18;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;

  masterBus.connect(comp);
  comp.connect(limiter);
  limiter.connect(off.destination);

  // Vocal chain (with presence + studio reverb send)
  const vSrc = off.createBufferSource();
  vSrc.buffer = vocalBuf;
  const vPresence = off.createBiquadFilter();
  vPresence.type = "peaking";
  vPresence.frequency.value = 3100;
  vPresence.Q.value = 1.0;
  vPresence.gain.value = mix.presenceBoostDb;
  const vGain = off.createGain();
  vGain.gain.value = dbToLinear(mix.vocalGainDb);

  const convolver = off.createConvolver();
  convolver.buffer = createStudioReverbImpulse(off);
  const reverbWet = off.createGain();
  reverbWet.gain.value = Math.max(0, Math.min(0.45, mix.reverbMix));

  vSrc.connect(vPresence);
  vPresence.connect(vGain);
  vGain.connect(masterBus);
  vGain.connect(convolver);
  convolver.connect(reverbWet);
  reverbWet.connect(masterBus);

  // Instruments chain
  const iSrc = off.createBufferSource();
  iSrc.buffer = instBuf;
  const iGain = off.createGain();
  iGain.gain.value = dbToLinear(mix.instrumentsGainDb);
  iSrc.connect(iGain);
  iGain.connect(masterBus);

  // Bass & Drums chain (with warmth shelf)
  const bSrc = off.createBufferSource();
  bSrc.buffer = bassBuf;
  const bWarmth = off.createBiquadFilter();
  bWarmth.type = "lowshelf";
  bWarmth.frequency.value = 110;
  bWarmth.gain.value = mix.warmthGainDb;
  const bGain = off.createGain();
  bGain.gain.value = dbToLinear(mix.bassDrumsGainDb);
  bSrc.connect(bWarmth);
  bWarmth.connect(bGain);
  bGain.connect(masterBus);

  vSrc.start(0);
  iSrc.start(0);
  bSrc.start(0);

  const rendered = await off.startRendering();
  const wavBlob = encodeAudioBufferToWav(rendered);
  const base64 = await blobToBase64(wavBlob);

  return {
    blob: wavBlob,
    base64,
    durationSec: rendered.duration,
  };
}
