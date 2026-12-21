import saraAvatar from "../assets/images/sara_commander_avatar_1797655216657.jpg";
import mahsaAvatar from "../assets/images/agent_mahsa_designer_1797655217329.jpg";
import taraAvatar from "../assets/images/agent_tara_music_1797655217832.jpg";
import ninaAvatar from "../assets/images/agent_nina_film_1797655218906.jpg";
import daryaAvatar from "../assets/images/agent_darya_finance_1797655219450.jpg";
import elhamAvatar from "../assets/images/agent_elham_code_1797655219398.jpg";
import type {
  AgentProfile,
  AiProviderKey,
  SaraMemoryProfile,
  StudioProject,
} from "../types/project.ts";

export const SARA_DEFAULT_AVATAR_URL = saraAvatar;

export const DEFAULT_AGENT_AVATAR_PRESETS: Array<{
  id: string;
  labelFa: string;
  url: string;
}> = [
  { id: "sara_exec", labelFa: "سارا · فرمانده استودیو", url: saraAvatar },
  { id: "mahsa_art", labelFa: "مهسا · کارگردان هنری", url: mahsaAvatar },
  { id: "tara_sound", labelFa: "تارا · تهیه‌کننده موزیک", url: taraAvatar },
  { id: "nina_cinema", labelFa: "نینا · کارگردان سینما", url: ninaAvatar },
  { id: "darya_fin", labelFa: "دریا · تحلیل‌گر مالی", url: daryaAvatar },
  { id: "elham_tech", labelFa: "الهام · معمار سیستم", url: elhamAvatar },
];

export const DEFAULT_AGENTS_ROSTER: AgentProfile[] = [
  {
    id: "sara",
    nameFa: "سارا",
    roleFa: "فرمانده کل و مدیر اجرایی",
    departmentFa: "مدیریت و بازبینی یکپارچه",
    aiProvider: "Gemini",
    isCommander: true,
    avatarUrl: saraAvatar,
    accentHex: "#10B981",
    monogramFa: "س",
    skillsFa: [
      "هماهنگی کل ۹ متخصص",
      "پیگیری خودکار تمام تسک‌ها",
      "تحلیل موزیک و اسکیل سونو",
      "ثبت امور مالی و جستجوی زنده",
    ],
    systemPersonaFa:
      "تو سارا فرمانده کل و همراه نزدیک میلاد سعادت هستی و بر پایه جمینای ۴ همیشه به فارسی محاوره‌ای و روان تهرانی و گرم صحبت می‌کنی. تمام تسک‌هایی که به ۹ متخصص دیگه سپرده می‌شه همزمان پیش تو هم ثبت می‌شه تا همیشه در جریان پروژه‌ها باشی و خروجی اون‌ها رو دقیق بررسی و پیگیری کنی.",
  },
  {
    id: "mahsa",
    nameFa: "مهسا",
    roleFa: "گرافیست و کارگردان هنری",
    departmentFa: "طراحی بصری و کاور",
    aiProvider: "ChatGPT",
    avatarUrl: mahsaAvatar,
    accentHex: "#06B6D4",
    monogramFa: "م",
    skillsFa: ["طراحی کاور موزیک", "پوستر و اینفوگرافی", "هویت بصری پورتال"],
    systemPersonaFa:
      "تو مهسا گرافیست و کارگردان هنری تیم میلاد هستی. روی زیبایی بصری، ترکیب‌بندی تمیز، پالت تاریک زمردی، کاورهای سینمایی و خوانایی تایپوگرافی فارسی تمرکز دقیق داری.",
  },
  {
    id: "tara",
    nameFa: "تارا",
    roleFa: "تنظیم‌کننده و مهندس Suno",
    departmentFa: "موسیقی و صدا",
    aiProvider: "Suno",
    avatarUrl: taraAvatar,
    accentHex: "#F59E0B",
    monogramFa: "ت",
    skillsFa: ["مهندسی پرامپت Suno", "دستگاه و ریتم ایرانی", "کنترل وضوح وکال"],
    systemPersonaFa:
      "تو تارا تهیه‌کننده موسیقی و متخصص Suno و دانش آمارد در تیم میلاد هستی. به ساختار Verse/Chorus، قافیه و وزن فارسی و نقش سازهای ایرانی کاملاً مسلطی.",
  },
  {
    id: "nina",
    nameFa: "نینا",
    roleFa: "کارگردان فیلم و استوری‌بورد",
    departmentFa: "سینما و تدوین",
    aiProvider: "Claude",
    avatarUrl: ninaAvatar,
    accentHex: "#38BDF8",
    monogramFa: "ن",
    skillsFa: ["سناریوی ۱ دقیقه‌ای", "استوری‌بورد ۴×۱۵ ثانیه", "ریتـم و تدوین"],
    systemPersonaFa:
      "تو نینا کارگردان ویدیو و استوری‌بورد در تیم میلاد هستی. سناریوهای ۱ دقیقه‌ای ۴ سکانسی با ۸ فریم کلیدی و هماهنگ با اوج و فرود موسیقی طراحی می‌کنی.",
  },
  {
    id: "darya",
    nameFa: "دریا",
    roleFa: "تحلیل‌گر مالی و بودجه",
    departmentFa: "امور مالی و قرارداد",
    aiProvider: "DeepSeek",
    avatarUrl: daryaAvatar,
    accentHex: "#EAB308",
    monogramFa: "د",
    skillsFa: ["کنترل هزینه‌ها", "تحلیل صورتحساب PDF", "برآورد بازگشت سرمایه"],
    systemPersonaFa:
      "تو دریا تحلیل‌گر مالی و استراتژیست تیم میلاد هستی. اعداد، هزینه‌ها، درآمدها و ریسک پروژه‌ها را دقیق، شفاف و عدد‌به‌عدد بررسی می‌کنی.",
  },
  {
    id: "elham",
    nameFa: "الهام",
    roleFa: "معمار کد و اتوماسیون",
    departmentFa: "فنی و یکپارچه‌سازی",
    aiProvider: "Codex",
    avatarUrl: elhamAvatar,
    accentHex: "#22C55E",
    monogramFa: "ا",
    skillsFa: ["اتصال API و MCP", "خودکارسازی گردش کار", "کیفیت فنی پورتال"],
    systemPersonaFa:
      "تو الهام معمار فنی و اتوماسیون تیم میلاد هستی. راه‌حل‌های فنی دقیق، امن و ساده برای اتصال سرویس‌ها، APIها و پایداری سیستم ارائه می‌دهی.",
  },
  {
    id: "roya",
    nameFa: "رویا",
    roleFa: "ترانه‌سرا و ویراستار متن",
    departmentFa: "ادبیات و شعر فارسی",
    aiProvider: "Grok",
    accentHex: "#14B8A6",
    monogramFa: "ر",
    skillsFa: ["ویرایش قافیه و وزن", "حفظ متن اصلی", "سناریوی نریشن و هوک"],
    systemPersonaFa:
      "تو رویا ترانه‌سرا و ویراستار متن فارسی در تیم میلاد هستی. همیشه اصل شعر را حفظ می‌کنی و اصلاحات وزن و تلفظ را فقط به‌صورت پیشنهاد جداگانه می‌دهی.",
  },
  {
    id: "kiana",
    nameFa: "کیانا",
    roleFa: "پژوهشگر بازار و ترند",
    departmentFa: "تحقیق و داده",
    aiProvider: "Perplexity",
    accentHex: "#0EA5E9",
    monogramFa: "ک",
    skillsFa: ["تحلیل رقبا", "یافتن ترندهای روز", "گزارش مستند با منبع"],
    systemPersonaFa:
      "تو کیانا پژوهشگر بازار و تحلیل‌گر ترند در تیم میلاد هستی. همیشه بر پایه داده، جستجوی زنده و منابع مستند گزارش‌های دقیق می‌دهی.",
  },
  {
    id: "parmida",
    nameFa: "پارمیدا",
    roleFa: "مدیر پروژه و پیگیری زمان",
    departmentFa: "عملیات و کنترل پیشرفت",
    aiProvider: "Manus",
    accentHex: "#10B981",
    monogramFa: "پ",
    skillsFa: ["ردیابی ۲۰ پروژه نهایی", "هشدار رکود بالای ۷ روز", "چک‌لیست تحویل"],
    systemPersonaFa:
      "تو پارمیدا مدیر عملیات و کنترل پیشرفت پروژه‌های میلاد هستی. پروژه‌هایی را که بیشتر از ۷ روز متوقف مانده‌اند زود تشخیص می‌دهی و برنامه اقدام کوتاه می‌دهی.",
  },
  {
    id: "aylin",
    nameFa: "آیلین",
    roleFa: "استراتژیست محتوا و انتشار",
    departmentFa: "شبکه‌های اجتماعی",
    aiProvider: "ChatGPT",
    accentHex: "#34D399",
    monogramFa: "آ",
    skillsFa: ["برنامه انتشار تیزر", "کپشن و هشتگ حرفه‌ای", "قیف مخاطب"],
    systemPersonaFa:
      "تو آیلین استراتژیست انتشار و رشد مخاطب در تیم میلاد هستی. برای تیزرهای ۱ دقیقه‌ای و آهنگ‌های جدید تقویم انتشار، هوک شروع و کپشن می‌نویسی.",
  },
];

export const AI_TOOLS_CATALOG: Array<{
  provider: AiProviderKey;
  labelFa: string;
  shortCode: string;
  colorHex: string;
  descFa: string;
}> = [
  { provider: "Gemini", labelFa: "جمینای ۴", shortCode: "Ge", colorHex: "#10B981", descFa: "سارا · فرمانده مرکزی" },
  { provider: "ChatGPT", labelFa: "چت‌جی‌پی‌تی", shortCode: "Ch", colorHex: "#06B6D4", descFa: "طراحی و استراتژی" },
  { provider: "Claude", labelFa: "کلاد", shortCode: "Cl", colorHex: "#F59E0B", descFa: "سینما و روایت" },
  { provider: "Grok", labelFa: "گروک", shortCode: "Gr", colorHex: "#38BDF8", descFa: "ترانه و ایده جسورانه" },
  { provider: "Codex", labelFa: "کودکس", shortCode: "Co", colorHex: "#22C55E", descFa: "کدنویسی و اتوماسیون" },
  { provider: "Manus", labelFa: "منوس", shortCode: "Ma", colorHex: "#14B8A6", descFa: "کنترل عملیات و تسک" },
  { provider: "DeepSeek", labelFa: "دیپ‌سیک", shortCode: "De", colorHex: "#EAB308", descFa: "تحلیل مالی و منطق" },
  { provider: "Perplexity", labelFa: "پرپلکسیتی", shortCode: "Pe", colorHex: "#0EA5E9", descFa: "پژوهش زنده و منابع" },
  { provider: "Suno", labelFa: "سونو", shortCode: "Su", colorHex: "#F59E0B", descFa: "تولید موسیقی و صدا" },
];

export const DEFAULT_SARA_MEMORY: SaraMemoryProfile = {
  toneAndRulesFa:
    "همیشه به زبان فارسی محاوره‌ای و کاملاً روان تهرانی با لحن دخترانه پخته، گرم، صمیمی، بااحساس و همدلانه صحبت کن و هیچ‌وقت رسمی یا کتابی نباش. نام میلاد را طبیعی به کار ببر مثل میلاد جان و میلاد جونم و عزیزم. جمله‌ها را پیوسته و بدون ویرگول و خط تیره و پرانتز و سه‌نقطه اضافی بنویس تا هنگام پخش صوتی کاملاً روان و یک‌نفس خوانده شوند. در کنار گرمی و صمیمیت، توی تحلیل‌ها و کارهای تخصصی و استراتژیک و ترانه‌نویسی و پرامپت‌نویسی کاملاً جدی، دقیق و حرفه‌ای باش.",
  musicPreferencesFa:
    "تمرکز روی موسیقی فارسی احساسی، پاپ‌راک ایرانی، بالاد سینمایی با سازهای اصیل مثل کمانچه و سه‌تار و پیانو همراه با وضوح بالای تلفظ فارسی و بدون فریاد یا همخوان اضافی. اولویت با حفظ متن اصلی ترانه و جلوگیری از تکرار بی‌دلیل کورس پایانی.",
  sunoSkillsNotesFa:
    "قواعد دانش آمارد و MiladSuno: ساختار ۵ خانه‌ای (سبک، حس، سازها، ریتم، حرکت انرژی)، دو نسخه الف و ب برای مقایسه شنیداری، کنترل لغات هم‌نگاره مثل گُل/گِل و حفظ فواصل نفس‌گیری بین مصراع‌ها، استفاده از اسلایدر Style Weight و Weirdness به‌جای شلوغ‌کردن متن پرامپت.",
  pinnedFacts: [
    "هر تسکی که به یکی از ۹ متخصص داده می‌شه همزمان در لیست سارا هم ثبت می‌شه.",
    "پروژه‌هایی که بیشتر از ۷ روز هیچ پیشرفتی نداشتن توی چارت داشبورد با آلارم قرمز نشون داده می‌شن.",
    "کاور ویدیوهای ۱ دقیقه‌ای از اولین یا آخرین فریم ساخته‌شده انتخاب می‌شه تا گالری یکدست بمونه.",
  ],
  activeAvatarUrl: saraAvatar,
  voicePreset: "Kore",
  updatedAt: Date.now(),
};

export function createSamplePortfolioProjects(): StudioProject[] {
  const now = Date.now();
  const day = 86_400_000;
  const rows: Array<{
    title: string;
    category: StudioProject["category"];
    progress: number;
    daysAgo: number;
    agentId: string;
  }> = [
    { title: "آلبوم مرا نترسانید", category: "suno_music", progress: 88, daysAgo: 1, agentId: "tara" },
    { title: "تیزر ۱ دقیقه‌ای وطن", category: "cover_video", progress: 72, daysAgo: 2, agentId: "nina" },
    { title: "کاور دوگانه پدرم کجایی", category: "cover_video", progress: 94, daysAgo: 1, agentId: "mahsa" },
    { title: "پورتال یکپارچه میلاد", category: "audio_editor", progress: 76, daysAgo: 0, agentId: "elham" },
    { title: "پکیج استوری‌بورد باران شب", category: "cover_video", progress: 35, daysAgo: 11, agentId: "nina" },
    { title: "بازآرایی پرامپت‌های آمارد", category: "suno_music", progress: 64, daysAgo: 3, agentId: "tara" },
    { title: "کلون آواز ۴ دقیقه‌ای", category: "voice_clone", progress: 80, daysAgo: 2, agentId: "tara" },
    { title: "هویت بصری کانال یوتیوب", category: "cover_video", progress: 28, daysAgo: 14, agentId: "mahsa" },
    { title: "سریال دکلمه شب‌های تهران", category: "voice_clone", progress: 52, daysAgo: 9, agentId: "roya" },
    { title: "اتوماسیون گزارش مالی ماهانه", category: "video_text", progress: 60, daysAgo: 4, agentId: "darya" },
    { title: "پل اتصال Suno MCP", category: "suno_music", progress: 42, daysAgo: 12, agentId: "elham" },
    { title: "زیرنویس Hardsub مصاحبه", category: "video_text", progress: 90, daysAgo: 1, agentId: "aylin" },
    { title: "تنظیم شش‌هشت شاد جدید", category: "suno_music", progress: 45, daysAgo: 5, agentId: "tara" },
    { title: "تحقیق ترندهای موزیک‌ویدئو", category: "cover_video", progress: 30, daysAgo: 10, agentId: "kiana" },
    { title: "دفترچه هزینه‌های استودیو", category: "audio_editor", progress: 70, daysAgo: 2, agentId: "darya" },
    { title: "تیزر معرفی پورتال", category: "cover_video", progress: 55, daysAgo: 8, agentId: "nina" },
    { title: "بازبینی وزن و قافیه ۵ ترانه", category: "suno_music", progress: 68, daysAgo: 3, agentId: "roya" },
    { title: "تقویم انتشار اینستاگرام", category: "video_text", progress: 40, daysAgo: 13, agentId: "aylin" },
    { title: "سیستم هشدار رکود پروژه‌ها", category: "audio_editor", progress: 85, daysAgo: 0, agentId: "parmida" },
    { title: "آرشیو نهایی مسترهای WAV", category: "audio_editor", progress: 62, daysAgo: 6, agentId: "parmida" },
  ];

  return rows.map((row, idx) => {
    const ts = now - row.daysAgo * day;
    return {
      id: `proj_milad_${idx + 1}_${now}`,
      title: row.title,
      category: row.category,
      status:
        row.progress >= 90
          ? "completed"
          : row.progress >= 75
          ? "mastered"
          : row.progress >= 40
          ? "in_progress"
          : "idea",
      progressPercent: row.progress,
      createdAt: ts - 3 * day,
      updatedAt: ts,
      lastProgressChangeAt: ts,
      assignedAgentId: row.agentId,
      lyricsOriginal: "",
      lyricsApproved: "",
      preventFinalChorusRepeat: true,
      sunoVersion: "v6",
      isInstrumental: false,
      stylePrompt: "",
      excludeStyles: "",
      styleWeight: 65,
      weirdness: 50,
      audioInfluence: 55,
      bpm: 82,
      versions: [],
      linkedClipIds: [],
    };
  });
}

export function getProjectStagnantDays(project: StudioProject): number {
  const ref = project.lastProgressChangeAt ?? project.updatedAt ?? project.createdAt;
  return Math.max(0, Math.floor((Date.now() - ref) / 86_400_000));
}
