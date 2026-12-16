import type {
  BaseVoiceId,
  EmotionPreset,
  VoiceAgeTone,
  VoicePace,
  VoicePitch,
  VoiceWarmth,
} from "../types/voice.ts";

export interface BaseVoiceOption {
  id: BaseVoiceId;
  labelFa: string;
  personaTitleFa: string;
  characterFa: string;
  registerFa: string;
  portraitUrl: string;
  sampleSentenceFa: string;
  defaultAge: VoiceAgeTone;
  defaultPitch: number;
  defaultRaspy: number;
}

export const MILAD_LOGO_URL =
  "/assets/aistudio/5b2fbe70-f69d-11f1-81f1-47cf4c39e02e_7be85268.webp";

export const MILAD_PORTRAIT_URL =
  "/src/assets/images/milad_command_portrait_1797415503055.jpg";

export const DEFAULT_USER_AVATAR_URL = MILAD_PORTRAIT_URL;

export interface VoiceAcousticActionPreset {
  id: string;
  labelFa: string;
  pitchShift: number;
  raspyTexture: number;
  breathiness: number;
  speakingRate: number;
  voiceAge: VoiceAgeTone;
  warmth: VoiceWarmth;
}

export const VOICE_CUSTOMIZATION_PRESETS: VoiceAcousticActionPreset[] = [
  {
    id: "deep_radio",
    labelFa: "بم و رادیویی",
    pitchShift: -3,
    raspyTexture: 42,
    breathiness: 22,
    speakingRate: 0.95,
    voiceAge: "mature",
    warmth: "warm",
  },
  {
    id: "smoky_raspy",
    labelFa: "خش‌دار و سینمایی",
    pitchShift: -2,
    raspyTexture: 82,
    breathiness: 35,
    speakingRate: 0.9,
    voiceAge: "mature",
    warmth: "warm",
  },
  {
    id: "youthful_fresh",
    labelFa: "جوون‌تر و شاداب",
    pitchShift: 2,
    raspyTexture: 8,
    breathiness: 18,
    speakingRate: 1.1,
    voiceAge: "youthful",
    warmth: "crisp",
  },
  {
    id: "intimate_whisper",
    labelFa: "نفس‌دار و صمیمی",
    pitchShift: -1,
    raspyTexture: 28,
    breathiness: 76,
    speakingRate: 0.92,
    voiceAge: "young",
    warmth: "warm",
  },
  {
    id: "balanced_natural",
    labelFa: "طبیعی و متعادل",
    pitchShift: 0,
    raspyTexture: 15,
    breathiness: 20,
    speakingRate: 1.0,
    voiceAge: "adult",
    warmth: "warm",
  },
];

export const BASE_VOICE_OPTIONS: BaseVoiceOption[] = [
  {
    id: "Charon",
    labelFa: "شارون (Charon)",
    personaTitleFa: "مرد جاافتاده و بم",
    characterFa: "بم، متین، پرطنین و رادیویی",
    registerFa: "صدای مردانه عمیق",
    portraitUrl: "/src/assets/images/voice_portrait_charon_1797415084312.jpg",
    sampleSentenceFa:
      "[جدی] سلام، من شارون هستم. با لحنی بم، عمیق و پرطنین برای روایت‌های مستند و متون رسمی کنار شما هستم.",
    defaultAge: "mature",
    defaultPitch: -2,
    defaultRaspy: 28,
  },
  {
    id: "Fenrir",
    labelFa: "فنریر (Fenrir)",
    personaTitleFa: "مرد پرقدرت و پرانرژی",
    characterFa: "محکم، قاطع، رسا و پرقدرت",
    registerFa: "صدای مردانه قدرتمند",
    portraitUrl: "/src/assets/images/voice_portrait_fenrir_1797415083661.jpg",
    sampleSentenceFa:
      "[هیجانی] سلام! من فنریر هستم و با انرژی بالا و صدای رسا آماده اجرای تیزرها و پیام‌های انگیزشی شما هستم.",
    defaultAge: "adult",
    defaultPitch: -1,
    defaultRaspy: 20,
  },
  {
    id: "Puck",
    labelFa: "پاک (Puck)",
    personaTitleFa: "پسر جوان و پرنشاط",
    characterFa: "جوان، چابک، صمیمی و سرزنده",
    registerFa: "صدای جوان و پرانرژی",
    portraitUrl: "/src/assets/images/voice_portrait_puck_1797415082709.jpg",
    sampleSentenceFa:
      "[خوشحال] سلام رفیق! من پاک هستم، با صدایی جوون و پرنشاط برای تولید محتوای مدرن و گفت‌وگوهای صمیمی.",
    defaultAge: "youthful",
    defaultPitch: 1,
    defaultRaspy: 8,
  },
  {
    id: "Kore",
    labelFa: "کوره (Kore)",
    personaTitleFa: "بانوی گرم و خوش‌بیان",
    characterFa: "گرم، شفاف، متعادل و دلنشین",
    registerFa: "صدای زنانه استاندارد",
    portraitUrl: "/src/assets/images/voice_portrait_kore_1797415085285.jpg",
    sampleSentenceFa:
      "[امیدوار] سلام! من کوره هستم. با صدایی گرم، شفاف و متعادل می‌توانم متن‌های آموزشی و پادکست‌های شما را بخوانم.",
    defaultAge: "adult",
    defaultPitch: 0,
    defaultRaspy: 10,
  },
  {
    id: "Zephyr",
    labelFa: "زفیر (Zephyr)",
    personaTitleFa: "دختر آرام و لطیف",
    characterFa: "ملایم، نرم، لطیف و آرامش‌بخش",
    registerFa: "صدای زنانه لطیف",
    portraitUrl: "/src/assets/images/voice_portrait_zephyr_1797415083638.jpg",
    sampleSentenceFa:
      "[آرام] سلام، من زفیر هستم. با لحنی لطیف و آرامش‌بخش برای قصه‌گویی و روایت‌های احساسی همراه شما هستم.",
    defaultAge: "young",
    defaultPitch: 1,
    defaultRaspy: 5,
  },
];

export const VOICE_AGE_OPTIONS: Array<{ id: VoiceAgeTone; labelFa: string }> = [
  { id: "youthful", labelFa: "نوجوان / خیلی جوون" },
  { id: "young", labelFa: "جوان" },
  { id: "adult", labelFa: "میانسال و متعادل" },
  { id: "mature", labelFa: "پخته و جاافتاده" },
];

export const EMOTION_OPTIONS: Array<{ id: EmotionPreset; labelFa: string }> = [
  { id: "natural", labelFa: "طبیعی و محاوره‌ای" },
  { id: "warm_story", labelFa: "قصه‌گویی و احساسی" },
  { id: "news", labelFa: "خبری و رسمی" },
  { id: "educational", labelFa: "آموزشی و شمرده" },
  { id: "energetic", labelFa: "پرانرژی و تبلیغاتی" },
  { id: "calm_meditative", labelFa: "آرام و رادیویی" },
];

export const PACE_LABELS: Record<VoicePace, string> = {
  slow: "آهسته",
  moderate: "متعادل",
  fast: "تند",
};

export const PITCH_LABELS: Record<VoicePitch, string> = {
  low: "بم",
  medium: "میانه",
  high: "زیر",
};

export const WARMTH_LABELS: Record<VoiceWarmth, string> = {
  warm: "گرم",
  neutral: "متعادل",
  crisp: "شفاف",
};

export const CALIBRATION_SCRIPTS: Array<{ title: string; text: string }> = [
  {
    title: "متن محاوره‌ای روزمره",
    text: "سلام، امروز هوا خیلی دلپذیر است و می‌خواهم یک متن کوتاه را با لحن طبیعی و گرم خودم بخوانم تا ویژگی‌های صدای من دقیق‌تر ثبت شود.",
  },
  {
    title: "متن خبری و رسمی",
    text: "به بخش خبری امروز خوش آمدید. در این گزارش کوتاه، نگاهی به تازه‌ترین دستاوردهای فناوری و تاثیر آن بر زندگی روزمره می‌اندازیم.",
  },
  {
    title: "متن روایی و داستانی",
    text: "وقتی آفتاب از پشت کوه‌ها سر زد، نسیم خنکی در کوچه پیچید و صدای آرام شهر دوباره جان گرفت.",
  },
];

export interface PersianInlineTag {
  id: string;
  labelFa: string;
  tagText: string;
  category: "emotion" | "delivery" | "momentary";
  descriptionFa: string;
}

export const PERSIAN_INLINE_TAGS: PersianInlineTag[] = [
  // احساسات (Emotional Tones)
  {
    id: "happy",
    labelFa: "شاد",
    tagText: "[شاد]",
    category: "emotion",
    descriptionFa: "تغییر لحن به صدای شاد و سرزنده",
  },
  {
    id: "joyful",
    labelFa: "خوشحال",
    tagText: "[خوشحال]",
    category: "emotion",
    descriptionFa: "بیان خوشحال، پرانرژی و با لبخند در صدا",
  },
  {
    id: "excited",
    labelFa: "هیجانی",
    tagText: "[هیجانی]",
    category: "emotion",
    descriptionFa: "لحن پرهیجان، پرشور و شگفت‌زده",
  },
  {
    id: "sad",
    labelFa: "غمگین",
    tagText: "[غمگین]",
    category: "emotion",
    descriptionFa: "تغییر لحن به صدای غمگین و افتاده",
  },
  {
    id: "very_upset",
    labelFa: "خیلی ناراحت",
    tagText: "[خیلی ناراحت]",
    category: "emotion",
    descriptionFa: "لحن بسیار ناراحت، دل‌شکسته و بغض‌آلود",
  },
  {
    id: "angry",
    labelFa: "عصبانی",
    tagText: "[عصبانی]",
    category: "emotion",
    descriptionFa: "لحن جدی، قاطع و عصبانی",
  },
  {
    id: "surprised",
    labelFa: "متعجب",
    tagText: "[متعجب]",
    category: "emotion",
    descriptionFa: "لحن با بهت، تعجب و پرسشگری",
  },
  {
    id: "hopeful",
    labelFa: "امیدوار",
    tagText: "[امیدوار]",
    category: "emotion",
    descriptionFa: "لحن گرم، انگیزشی و امیدوارکننده",
  },
  {
    id: "calm",
    labelFa: "آرام",
    tagText: "[آرام]",
    category: "emotion",
    descriptionFa: "لحن ملایم، صبور و آرامش‌بخش",
  },
  {
    id: "serious",
    labelFa: "جدی و رسمی",
    tagText: "[جدی]",
    category: "emotion",
    descriptionFa: "بیان رسمی، محکم و خبری",
  },
  // نحوه ادا (Delivery Styles)
  {
    id: "whisper",
    labelFa: "زمزمه کردن",
    tagText: "[زمزمه کردن]",
    category: "delivery",
    descriptionFa: "ادای کلمات با صدای آهسته و درگوشی (نجوا)",
  },
  {
    id: "loud_emphatic",
    labelFa: "بلند و پرقدرت",
    tagText: "[بلند و پرقدرت]",
    category: "delivery",
    descriptionFa: "ادای بخش متن با صدای رسا و تاکید بالا",
  },
  {
    id: "slow_clear",
    labelFa: "شمرده و با تاکید",
    tagText: "[شمرده]",
    category: "delivery",
    descriptionFa: "کاهش سرعت و تاکید دقیق روی تک‌تک واژه‌ها",
  },
  {
    id: "fast_rushed",
    labelFa: "سریع و پرشتاب",
    tagText: "[سریع]",
    category: "delivery",
    descriptionFa: "خوانش سریع‌تر برای بخش‌های هیجانی یا حاشیه‌ای",
  },
  {
    id: "storyteller",
    labelFa: "لحن قصه‌گو",
    tagText: "[قصه‌گو]",
    category: "delivery",
    descriptionFa: "ادای روایی، صمیمی و تصویرساز",
  },
  {
    id: "reset_tone",
    labelFa: "بازگشت به لحن عادی",
    tagText: "[لحن عادی]",
    category: "delivery",
    descriptionFa: "بازگشت صدا به تنظیمات اصلی پروفایل",
  },
  // تگ‌های لحن لحظه‌ای (Momentary Vocal Bursts & Pauses)
  {
    id: "sigh",
    labelFa: "آه کشیدن",
    tagText: "[آه کشیدن]",
    category: "momentary",
    descriptionFa: "ایجاد صدای آه کشیدن خسته یا حسرت‌آلود بین جمله",
  },
  {
    id: "deep_breath",
    labelFa: "نفس عمیق",
    tagText: "[نفس عمیق]",
    category: "momentary",
    descriptionFa: "نفس‌گیری طبیعی پیش از ادامه جمله",
  },
  {
    id: "laugh",
    labelFa: "خنده",
    tagText: "[خنده]",
    category: "momentary",
    descriptionFa: "افزودن خنده طبیعی در میان گفتار",
  },
  {
    id: "chuckle",
    labelFa: "خنده کوتاه",
    tagText: "[خنده کوتاه]",
    category: "momentary",
    descriptionFa: "تک‌خنده ملایم و صمیمی",
  },
  {
    id: "gasp",
    labelFa: "هین / نفس شگفت‌زده",
    tagText: "[هین]",
    category: "momentary",
    descriptionFa: "صدای جا خوردن یا شگفتی ناگهانی",
  },
  {
    id: "pause_short",
    labelFa: "مکث کوتاه",
    tagText: "[مکث کوتاه]",
    category: "momentary",
    descriptionFa: "مکث کوتاه و طبیعی بین دو عبارت",
  },
  {
    id: "pause_long",
    labelFa: "مکث طولانی",
    tagText: "[مکث طولانی]",
    category: "momentary",
    descriptionFa: "مکث مکث‌دار برای تاکید دراماتیک",
  },
];

export const SAMPLE_TTS_TEXTS: Array<{ title: string; text: string }> = [
  {
    title: "تغییر احساسات با تگ‌ها",
    text: "[خوشحال] سلام به همه! امروز بالاخره خبر خوبمون رسید. [خنده کوتاه] [نفس عمیق] ولی راستش هفته پیش خیلی روزای سختی داشتیم [غمگین] واقعاً حس می‌کردم دیگه انرژی ندارم [آه کشیدن] اما [امیدوار] با کمک شما دوباره سرپا شدیم و [زمزمه کردن] یه سورپرایز ویژه هم براتون داریم.",
  },
  {
    title: "پادکست صمیمی",
    text: "سلام به همه شنوندگان عزیز. [نفس عمیق] خیلی خوشحالم که در این قسمت جدید همراه من هستید. [مکث کوتاه] امروز قراره درباره موضوعی صحبت کنیم که احتمالاً برای شما هم خیلی جالب و کاربردی خواهد بود.",
  },
  {
    title: "نریشن داستانی",
    text: "[قصه‌گو] وقتی باران شروع به باریدن کرد، خیابان‌ها آرام شدند. [مکث کوتاه] [زمزمه کردن] انگار تمام شهر منتظر شنیدن یک راز قدیمی بود.",
  },
];
