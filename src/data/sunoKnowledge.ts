export type SunoPromptCategory =
  | "pop"
  | "classical"
  | "regional"
  | "cinematic"
  | "urban"
  | "workshop";

export interface SunoPromptTemplate {
  id: string;
  titleFa: string;
  category: SunoPromptCategory;
  categoryFa: string;
  bpm: string;
  meter: string;
  vocalTypeFa: string;
  isInstrumental: boolean;
  moodTagsFa: string[];
  instrumentsFa: string[];
  stylePromptEn: string;
  excludeStylesEn: string;
  sourceRef: string;
  recommendationNoteFa: string;
}

export const CONTACT_SHEET_REFERENCE_URL =
  "/assets/aistudio/00_contact_sheet_1_to_8_c3d12ba2.png";

export const SUNO_PROMPT_GALLERY: SunoPromptTemplate[] = [
  {
    id: "p01_persian_emotional_pop",
    titleFa: "پاپ احساسی فارسی (بالاد)",
    category: "pop",
    categoryFa: "پاپ و احساسی",
    bpm: "76–84",
    meter: "4/4",
    vocalTypeFa: "باریتون مرد گرم و صمیمی",
    isInstrumental: false,
    moodTagsFa: ["احساسی", "عاشقانه", "گرم", "ملودیک", "خلوت"],
    instrumentsFa: ["پیانوی نمدی", "گیتار آکوستیک", "درام زنده ملایم", "زهی احساسی"],
    stylePromptEn:
      "Persian emotional pop ballad, warm male baritone, felt piano, acoustic guitar, restrained live drums, lyrical strings, intimate verses, clear Persian diction, controlled chorus.",
    excludeStylesEn: "Backing vocals, doubled lead, choir, shouting, harsh pitch correction",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۱)",
    recommendationNoteFa: "بهترین گزینه برای ترانه‌های عاشقانه و درام با کورس کنترل‌شده و بدون جیغ.",
  },
  {
    id: "p02_persian_pop_rock",
    titleFa: "پاپ‌راک ایرانی (۸۲ ضرب)",
    category: "pop",
    categoryFa: "پاپ و راک",
    bpm: "82",
    meter: "4/4",
    vocalTypeFa: "باریتون مرد پرقدرت و بیانگر",
    isInstrumental: false,
    moodTagsFa: ["حماسی", "معترض", "پرانرژی", "زنده", "سالنی"],
    instrumentsFa: ["گیتار الکتریک تمیز", "پیانو", "درام زنده", "باس ملودیک", "ویولن جواب‌گو"],
    stylePromptEn:
      "Persian pop rock, 82 BPM, expressive male baritone, clean electric guitars, piano, live drums, melodic bass, violin countermelody, gradual build, no shouting.",
    excludeStylesEn: "Backing vocals, doubled lead, choir, shouting, exaggerated melisma",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۲)",
    recommendationNoteFa: "اوج تدریجی از بند آرام به کورس پرقدرت با حضور ویولن در پاسخ خط‌ها.",
  },
  {
    id: "p03_persian_upbeat_6_8",
    titleFa: "پاپ شاد شش‌هشت",
    category: "pop",
    categoryFa: "ریتمیک و شاد",
    bpm: "80 (سیاه نقطه‌دار)",
    meter: "6/8",
    vocalTypeFa: "تک‌خوان طبیعی و پرنشاط",
    isInstrumental: false,
    moodTagsFa: ["شاد", "پرانرژی", "رقصی", "سرزنده", "جشن"],
    instrumentsFa: ["گیتار آکوستیک روشن", "تاکیدهای تنبک", "گروو شش‌هشت"],
    stylePromptEn:
      "Upbeat Persian pop in 6/8, buoyant compound-meter groove, bright acoustic guitar, tombak accents, catchy melodic hook, natural solo vocal, clean production.",
    excludeStylesEn: "Heavy EDM drop, robotic autotune, muddy bass, backing choir",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۳)",
    recommendationNoteFa: "دو ضرب اصلی در میزان (۶/۸ تهرانی) برای حفظ تحرک بدون کشیده‌شدن حروف اضافه.",
  },
  {
    id: "p04_persian_nostalgic_pop",
    titleFa: "پاپ نوستالژیک (دهه‌های طلایی)",
    category: "pop",
    categoryFa: "نوستالژیک",
    bpm: "86",
    meter: "4/4",
    vocalTypeFa: "تک‌خوان صمیمی با ویبراتوی کنترل‌شده",
    isInstrumental: false,
    moodTagsFa: ["نوستالژیک", "خاطره‌انگیز", "گرم", "آنالوگ"],
    instrumentsFa: ["گیتار الکتریک ملودیک", "ارگ نرم", "درام آکوستیک", "بافت آنالوگ"],
    stylePromptEn:
      "Vintage-inspired Persian pop, warm analog texture, melodic electric guitar, soft organ, acoustic drums, intimate solo vocal, expressive restrained vibrato.",
    excludeStylesEn: "Modern trap hi-hats, harsh digital synth, vocal doubles",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۴)",
    recommendationNoteFa: "فضای گرم دهه‌های پیش با دنباله‌های کوتاه و خط باس متحرک در ترجیع‌بند.",
  },
  {
    id: "p05_classical_tasnif",
    titleFa: "تصنیف‌الهام (اصیل ایرانی)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "74",
    meter: "2/4 یا 6/8 آرام",
    vocalTypeFa: "آواز اصیل با بیان واضح شعر",
    isInstrumental: false,
    moodTagsFa: ["اصیل", "ادبی", "موزون", "شاعرانه"],
    instrumentsFa: ["تار", "کمانچه", "تنبک لطیف", "آنسامبل آکوستیک"],
    stylePromptEn:
      "Persian classical tasnif-inspired song, measured vocal melody, tar and kamancheh dialogue, delicate tombak, acoustic ensemble, clear poetic phrasing.",
    excludeStylesEn: "Western pop drums, electric distortion, heavy reverb, choir",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۵)",
    recommendationNoteFa: "مناسب غزل و شعرهای دارای وزن عروضی منظم با گفت‌وگوی تار و کمانچه.",
  },
  {
    id: "p06_avaz_khalvat",
    titleFa: "آواز خلوت (الهام از شور)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "آزاد (Free Time)",
    meter: "ضرب آزاد",
    vocalTypeFa: "آواز خلوت با تحریرهای ظریف",
    isInstrumental: false,
    moodTagsFa: ["عرفانی", "خلوت", "درونی", "غمگین", "صمیمی"],
    instrumentsFa: ["سه‌تار تک‌نواز", "پاسخ‌های خلوت نی", "بدون کوبه‌ای سنگین"],
    stylePromptEn:
      "Persian classical vocal-inspired piece, Shur-inspired melodic phrasing, free-time opening, solo setar, sparse ney responses, subtle ornamentation, no heavy percussion.",
    excludeStylesEn: "Heavy percussion, electronic beat, Western chord progression, backing vocals",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۶)",
    recommendationNoteFa: "تبعیت کامل ملودی از تنفس و معنای شعر، با پاسخ نی فقط در مکث بین بندها.",
  },
  {
    id: "p07_cinematic_fusion",
    titleFa: "تلفیقی سینمایی (حماسی/بی‌کلام)",
    category: "cinematic",
    categoryFa: "سینمایی و تیزر",
    bpm: "78",
    meter: "4/4",
    vocalTypeFa: "بی‌کلام (Instrumental)",
    isInstrumental: true,
    moodTagsFa: ["سینمایی", "حماسی", "باوقار", "تصویرساز"],
    instrumentsFa: ["نی سولو", "کمانچه", "ویولنسل", "ارکستر تدریجی", "درام کنترل‌شده"],
    stylePromptEn:
      "Persian cinematic fusion, solo ney opening, kamancheh and cello, gradual orchestral expansion, restrained drums, noble melodic arc, instrumental.",
    excludeStylesEn: "Vocals, singing, spoken word, chaotic percussion, EDM",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۷)",
    recommendationNoteFa: "اوج‌گیری باشکوه و تدریجی بدون شلوغی؛ عالی برای زیرصدای تیزر یا بی‌کلام.",
  },
  {
    id: "p08_persian_narrative_rap",
    titleFa: "رپ روایی فارسی (۸۶ ضرب)",
    category: "urban",
    categoryFa: "مدرن و شهری",
    bpm: "86",
    meter: "4/4",
    vocalTypeFa: "اجرای گفتاری شفاف و دقیق",
    isInstrumental: false,
    moodTagsFa: ["روایی", "داستانی", "اجتماعی", "صریح"],
    instrumentsFa: ["لوپ پیانوی خلوت", "درام خشک", "هوک ملودیک مینیمال"],
    stylePromptEn:
      "Persian narrative rap, 86 BPM, sparse piano loop, dry drums, clear conversational delivery, minimal melodic hook, no exaggerated vocal effects.",
    excludeStylesEn: "Heavy autotune, mumble vocal, crowded synth, yelling",
    sourceRef: "پژوهش آمارد · صفحه ۰۷ (بند ۸)",
    recommendationNoteFa: "بیان کلمه‌به‌کلمه روی ضرب با تکیه دقیق قافیه‌ها و نیمه‌آواز در جمله آخر.",
  },
  {
    id: "p09_homayoun_art",
    titleFa: "همایون‌الهام (تامل و وقار)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "70",
    meter: "آزاد / 4/4",
    vocalTypeFa: "آواز باوقار و عمیق",
    isInstrumental: false,
    moodTagsFa: ["باوقار", "تأملی", "حزین", "تغزلی"],
    instrumentsFa: ["کمانچه پرکشش", "تار آرام", "فضای آکوستیک صمیمی"],
    stylePromptEn:
      "Homayoun-inspired Persian art music, expressive kamancheh, quiet tar, spacious free phrasing, delicate vocal ornaments, intimate acoustic sound.",
    excludeStylesEn: "Pop drums, electronic bass, loud shouting, vocal doubles",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۹)",
    recommendationNoteFa: "فضای باوقار و عمیق؛ پاسخ ساز در دو محدوده هم‌سطح و بم‌تر قابل آزمون است.",
  },
  {
    id: "p10_mahur_instrumental",
    titleFa: "ماهور‌الهام (گشایش و حرکت)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "92",
    meter: "4/4",
    vocalTypeFa: "بی‌کلام آنسامبل مجلسی",
    isInstrumental: true,
    moodTagsFa: ["روشن", "امیدوار", "جاری", "پویا"],
    instrumentsFa: ["سنتور درخشان", "پاسخ تار", "تنبک سبک", "آنسامبل مجلسی"],
    stylePromptEn:
      "Mahur-inspired Persian instrumental, bright santur motifs, tar responses, light tombak, flowing melodic development, acoustic chamber arrangement.",
    excludeStylesEn: "Vocals, electronic beat, heavy distortion",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۰)",
    recommendationNoteFa: "رنگ روشن و امیدبخش ماهور با موتیف‌های آرپژ سنتور و پاسخ تار.",
  },
  {
    id: "p11_chahargah_instrumental",
    titleFa: "چهارگاه‌الهام (تحرک و صلابت)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "96",
    meter: "2/4 یا 6/8",
    vocalTypeFa: "بی‌کلام یا حماسی قاطع",
    isInstrumental: true,
    moodTagsFa: ["حماسی", "صلابت", "چابک", "پرقدرت"],
    instrumentsFa: ["تار قاطع", "تنبک ریتمیک", "اوج‌های حساب‌شده"],
    stylePromptEn:
      "Chahargah-inspired Persian acoustic instrumental, decisive tar motifs, rhythmic tombak, dynamic phrasing, carefully shaped peaks, no cinematic bombast.",
    excludeStylesEn: "Hollywood brass bombast, vocals, trap drums",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۱)",
    recommendationNoteFa: "صلابت و تحرک ایرانی با مضراب‌های دقیق تار و بدون اغراق هالیوودی.",
  },
  {
    id: "p12_dashti_lyrical",
    titleFa: "دشتی‌الهام (تغزلی و غمگین)",
    category: "classical",
    categoryFa: "سنتی و دستگاهی",
    bpm: "68",
    meter: "آزاد / 4/4 آرام",
    vocalTypeFa: "باریتون تنها و سوزناک",
    isInstrumental: false,
    moodTagsFa: ["دلتنگی", "غمگین", "تغزلی", "بی‌تکلف"],
    instrumentsFa: ["نی نفس‌دار", "سه‌تار ظریف", "تنظیم شفاف و خلوت"],
    stylePromptEn:
      "Dashti-inspired Persian lyrical song, breathy ney interludes, delicate setar, plaintive solo baritone, unhurried phrasing, transparent arrangement.",
    excludeStylesEn: "Choir, loud drums, modern pop synths, vocal layering",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۲)",
    recommendationNoteFa: "بهترین فضا برای ترانه‌های دلتنگی و سوگ با باریتون تنها و نی نفس‌دار.",
  },
  {
    id: "p13_erfani_mystical",
    titleFa: "عرفانی‌الهام (تنبور و دف)",
    category: "regional",
    categoryFa: "نواحی و آیینی",
    bpm: "76",
    meter: "4/4 یا 6/8",
    vocalTypeFa: "تک‌خوان گرم و تامل‌برانگیز",
    isInstrumental: false,
    moodTagsFa: ["عرفانی", "آیینی", "معنوی", "خلسه‌آور"],
    instrumentsFa: ["درون تنبور", "دف تپنده ملایم", "اوج ریتمیک تدریجی"],
    stylePromptEn:
      "Persian contemplative folk fusion, tanbur drone, softly pulsing daf, meditative melodic repetition, warm single lead vocal, gradual rhythmic intensification.",
    excludeStylesEn: "Pop synth, autotune, western drum kit, shouting",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۳)",
    recommendationNoteFa: "شروع تاملی با طنین تنبور و اوج‌گیری تدریجی دف.",
  },
  {
    id: "p14_bandari_southern",
    titleFa: "بندری‌الهام (جنوب و نی‌انبان)",
    category: "regional",
    categoryFa: "نواحی و آیینی",
    bpm: "108",
    meter: "6/8 سنکوپ‌دار",
    vocalTypeFa: "شاد صحنه‌ای یا بی‌کلام بندری",
    isInstrumental: true,
    moodTagsFa: ["شاد", "جنوبی", "جشن", "پرهیجان"],
    instrumentsFa: ["لید نی‌انبان", "کوبه‌ای محلی", "گروو سنکوپ‌دار"],
    stylePromptEn:
      "Southern Iranian coastal dance-inspired instrumental, ney-anban lead, lively regional percussion, syncopated pulse, festive acoustic energy.",
    excludeStylesEn: "Heavy EDM drop, trap, robotic vocal tuning",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۴)",
    recommendationNoteFa: "تنظیم بندری با پاسخ نی‌انبان بعد از جملات و ورود لایه‌لایه کوبه‌ای.",
  },
  {
    id: "p15_kurdish_folk",
    titleFa: "کردی‌الهام (تنبور و دف/دهل)",
    category: "regional",
    categoryFa: "نواحی و آیینی",
    bpm: "84",
    meter: "2/4 یا 4/4",
    vocalTypeFa: "آکوستیک بومی",
    isInstrumental: false,
    moodTagsFa: ["کردی", "اصیل", "کوهستانی", "باصلابت"],
    instrumentsFa: ["موتیف تنبور", "ضرب دف یا دهل", "جمله‌بندی باز"],
    stylePromptEn:
      "Kurdish Iranian folk-inspired acoustic arrangement, tanbur motif, daf pulse, spacious melodic phrasing, no generic electronic beat; dialect-verified lyrics if sung.",
    excludeStylesEn: "Generic electronic beat, synth bass, autotune",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۵)",
    recommendationNoteFa: "برای فضای رقص هه‌لپه‌رکی از دهل و سرنا و برای خلوت از تنبور و شمشال استفاده شود.",
  },
  {
    id: "p16_teaser_underscore",
    titleFa: "بی‌کلام برای تیزر و نریشن (۷۸ ضرب)",
    category: "cinematic",
    categoryFa: "سینمایی و تیزر",
    bpm: "78",
    meter: "4/4",
    vocalTypeFa: "بی‌کلام با جای خالی نریشن",
    isInstrumental: true,
    moodTagsFa: ["تیزر", "نریشن", "خلوت", "احساسی"],
    instrumentsFa: ["پیانوی نمدی", "کمانچه تغزلی", "تاکیدهای نرم سنتور"],
    stylePromptEn:
      "Persian-inspired instrumental underscore, felt piano, lyrical kamancheh, soft santur accents, 78 BPM, clear arc, no vocals, space for narration.",
    excludeStylesEn: "Vocals, humming, busy snare, mid-range clutter",
    sourceRef: "پژوهش آمارد · صفحه ۰۸ (بند ۱۶)",
    recommendationNoteFa: "سازهای میانی خلوت طراحی شده‌اند تا صدای نریشن و دکلمه میلاد رویش کاملاً شفاف بماند.",
  },
  {
    id: "w01_mara_natarsanid",
    titleFa: "کارگاه «مرا نترسانید» (بالاد ارکسترال ایرانی)",
    category: "workshop",
    categoryFa: "کارگاه‌های اختصاصی میلاد",
    bpm: "76 (شروع آزاد -> 4/4)",
    meter: "Free -> 4/4",
    vocalTypeFa: "باریتون مرد گرم با فارسی طبیعی",
    isInstrumental: false,
    moodTagsFa: ["مقاومت", "وقار", "حماسی آرام", "عمیق"],
    instrumentsFa: ["پیانوی نمدی خلوت", "کمانچه پاسخ‌گو", "سه‌تار", "ویولنسل", "تنبک نرم", "زهی پهن در کورس"],
    stylePromptEn:
      "Persian acoustic orchestral ballad. Follow the supplied vocal melody and its line endings. One warm male baritone, natural Iranian Persian diction. Sparse felt piano, a solo kamancheh answering only after lines, delicate setar. Free opening into a steady 4/4. Add cello and soft tombak before the refrain. Widen strings and deepen the drums on the refrain, keeping the singer in a comfortable register. A short breath before the last phrase, then a clean cadence.",
    excludeStylesEn:
      "Backing vocals, doubled lead, choir, shouting, exaggerated melisma, harsh pitch correction",
    sourceRef: "کارگاه میلاد · صفحه ۲۰ (آ۷۰، آ۷۸، آ۱۱۱، آ۱۲۱)",
    recommendationNoteFa: "الگوی طلایی ۵-خانه‌ای میلاد برای آثار درام و باشکوه: ساز تا پایان کلمه صبر می‌کند و صدای دوم حذف است.",
  },
  {
    id: "w02_vatan_live_rock",
    titleFa: "کارگاه «وطن» (پاپ‌راک زنده ۸۲ ضرب)",
    category: "workshop",
    categoryFa: "کارگاه‌های اختصاصی میلاد",
    bpm: "82",
    meter: "4/4",
    vocalTypeFa: "تک‌خوان باریتون گرم و دقیق",
    isInstrumental: false,
    moodTagsFa: ["ملی", "زنده", "سالنی", "ایمان و امید"],
    instrumentsFa: ["ویولن سولو", "پیانوی صمیمی", "باس زنده", "درام آکوستیک", "گیتار و زهی در کورس"],
    stylePromptEn:
      "Live Persian pop rock, 82 BPM, 4/4. Brief solo violin pickup, intimate piano, warm single male baritone, precise conversational Persian. Bring in live bass and restrained acoustic drums. Leave a breath before the key line. Open the guitars and strings across the refrain, keep the same lead at a controlled level. Let the violin finish the opening motif in a short hall tail.",
    excludeStylesEn:
      "Backing vocals, doubled lead, choir, shouting, exaggerated melisma, harsh pitch correction",
    sourceRef: "کارگاه میلاد · صفحه ۲۱ (آ۶۷، آ۸۰، آ۸۲، آ۱۱۹)",
    recommendationNoteFa: "مناسب فضای سالنی و ۶۰ ثانیه‌ای (۲۰ میزان در ۸۲ ضرب) با مکث نفس قبل از جمله کلیدی.",
  },
  {
    id: "w03_pedaram_kojayi",
    titleFa: "کارگاه «پدرم، کجایی؟» (آکوستیک خلوت ۷۲ ضرب)",
    category: "workshop",
    categoryFa: "کارگاه‌های اختصاصی میلاد",
    bpm: "72",
    meter: "4/4",
    vocalTypeFa: "باریتون نزدیک و بی‌تکلف",
    isInstrumental: false,
    moodTagsFa: ["سوگ", "پرسشگر", "پدر", "صمیمی و تلخ"],
    instrumentsFa: ["گیتار نایلون انگشتی", "ویولنسل بم بعد از پرسش اول"],
    stylePromptEn:
      "Intimate Persian acoustic ballad, 72 BPM, 4/4. A single warm male baritone, close and unforced. Fingerpicked nylon guitar anchors the verse. A low cello enters only after the first question. Leave a full beat of silence after each question. Let the refrain rise by widening the accompaniment, then return to solo guitar and a final unresolved breath.",
    excludeStylesEn:
      "Backing vocals, doubled lead, choir, shouting, exaggerated melisma, harsh pitch correction",
    sourceRef: "کارگاه میلاد · صفحه ۲۲ (آ۴۳، آ۵۹، آ۷۵، آ۱۱۳)",
    recommendationNoteFa: "دارای یک ضرب سکوت کامل بعد از هر جمله پرسشی و پایان باز با نفس پایانی.",
  },
  {
    id: "r01_khorasani_dotar",
    titleFa: "روایت شمال خراسان (دوتار تنها)",
    category: "regional",
    categoryFa: "نواحی و آیینی",
    bpm: "78",
    meter: "آزاد / 2/4",
    vocalTypeFa: "تک‌خوان روایی بی‌شتاب",
    isInstrumental: false,
    moodTagsFa: ["خراسانی", "روایی", "مقامی", "حماسی"],
    instrumentsFa: ["دوتار پنجه‌نواز", "پاسخ‌های کوتاه سازی"],
    stylePromptEn:
      "North Khorasan-inspired narrative, finger-strummed dotar, a ringing open string, short instrumental replies, unhurried solo voice, no electronic dance beat.",
    excludeStylesEn: "Electronic dance beat, Western guitar loop, heavy reverb",
    sourceRef: "کارگاه میلاد · صفحه ۰۸ (آ۵۲)",
    recommendationNoteFa: "برای جلوگیری از تبدیل دوتار به لوپ گیتار، سیم واخون آزاد و پاسخ کوتاه پایان مصرع ذکر شده است.",
  },
  {
    id: "r02_azarbaijani_tar",
    titleFa: "بالاد آذری (تار آذربایجانی و بالابان)",
    category: "regional",
    categoryFa: "نواحی و آیینی",
    bpm: "80",
    meter: "6/8",
    vocalTypeFa: "آواز روایی آذری",
    isInstrumental: false,
    moodTagsFa: ["آذری", "عاشقی", "حزن لطیف", "نوستالژیک"],
    instrumentsFa: ["تار آذربایجانی شفاف", "فیل‌های نرم بالابان بین خطوط"],
    stylePromptEn:
      "Azerbaijani folk-pop in lilting 6/8, crisp Azerbaijani tar figures and soft balaban fills between lines.",
    excludeStylesEn: "Guitar strumming, distorted synth, heavy autotune",
    sourceRef: "کارگاه میلاد · صفحه ۱۰ (آ۶۲)",
    recommendationNoteFa: "ورود بالابان دقیقاً بعد از مکث آواز در سکوت تار قرار می‌گیرد.",
  },
];

export const PERSIAN_DASTGAH_GUIDE = [
  { name: "شور", role: "جمله‌بندی آوازی صمیمی و درونی", instruments: "سه‌تار و نی", avaz: "ابوعطا، بیات ترک، افشاری، دشتی" },
  { name: "همایون", role: "تأمل، وقار و شکوه حزین", instruments: "کمانچه و تار", avaz: "بیات اصفهان (تغزلی)" },
  { name: "ماهور", role: "گشایش، حرکت و روشنی", instruments: "تار و سنتور", avaz: "فضای روشن و مجلسی" },
  { name: "سه‌گاه", role: "بیان ملودیک پرکشش و عاطفی", instruments: "تار و آواز", avaz: "بیان تغزلی" },
  { name: "چهارگاه", role: "تحرک، صلابت و حماسه", instruments: "تار و تنبک", avaz: "چهارمضراب و رنگ" },
  { name: "نوا", role: "خلوت، تأمل و آرامش", instruments: "نی و سه‌تار", avaz: "جمله‌بندی آزاد" },
  { name: "راست‌پنج‌گاه", role: "جمله‌های متنوع و ترکیبی", instruments: "آنسامبل با رفرنس", avaz: "کار تخصصی" },
];

export const PERSIAN_INSTRUMENTS_GUIDE = [
  { nameFa: "تار", nameEn: "Tar", roleFa: "لید مضرابی، جواب آواز، جمله‌های کوتاه" },
  { nameFa: "سه‌تار", nameEn: "Setar", roleFa: "بافت خلوت، ریز مضراب، همراهی ظریف" },
  { nameFa: "سنتور", nameEn: "Santur", roleFa: "آرپژ درخشان یا موتیف ملودیک؛ کنترل شلوغی" },
  { nameFa: "کمانچه", nameEn: "Kamancheh", roleFa: "لید آرشه‌ای، کشش ملودیک، پاسخ به وکال" },
  { nameFa: "نی", nameEn: "Ney", roleFa: "جمله نفس‌دار، مقدمه یا فاصله بین بندها" },
  { nameFa: "تنبک", nameEn: "Tombak", roleFa: "ضرب و ریز، همراهی انعطاف‌پذیر" },
  { nameFa: "دف", nameEn: "Daf", roleFa: "کوبه‌ای حلقه‌ای، اوج ریتمیک با کنترل شدت" },
  { nameFa: "تنبور", nameEn: "Tanbur", roleFa: "مضراب و طنین زهی عرفانی و غرب ایران" },
  { nameFa: "دوتار", nameEn: "Dotar", roleFa: "روایت‌گری مقامی خراسان و ترکمن‌صحرا" },
  { nameFa: "نی‌انبان", nameEn: "Ney-anban", roleFa: "رنگ صوتی جنوب و بندری" },
  { nameFa: "دمام", nameEn: "Dammam", roleFa: "کوبه‌ای آیینی جنوب" },
  { nameFa: "سرنا و دهل", nameEn: "Sorna & Dohol", roleFa: "موسیقی فضای باز و مراسم نواحی" },
];

export const AMARD_WORKSHOP_RULES: Array<{
  code: string;
  titleFa: string;
  tipFa: string;
  category: string;
}> = [
  { code: "آ۱۳", titleFa: "صدای من (هویت خواننده)", tipFa: "۱۵ ثانیه تا ۴ دقیقه آواز خشک بدون ساز بده تا هویت خواننده ثبت شود.", category: "صدا و کلون" },
  { code: "آ۱۲", titleFa: "پرسونا vs صدای من", tipFa: "صدای من برای هویت خواننده است؛ پرسونا برای حفظ سبک یک خروجی منتخب.", category: "صدا و کلون" },
  { code: "آ۱۴", titleFa: "آزمون درصد حفظ ملودی", tipFa: "برای ضبط تمیز درصد ۳۵، ۵۰ و ۶۵ را با شعر و سبک ثابت امتحان کن.", category: "تنظیم درصد" },
  { code: "آ۱۷", titleFa: "تست گفتار قبل از ضرب", tipFa: "اول مصرع را مثل گفت‌وگو ضبط کن و مطمئن شو بلندترین نت روی کلمه کلیدی نشسته.", category: "ترانه و تلفظ" },
  { code: "آ۱۸", titleFa: "ترمیم یک کلمه خراب", tipFa: "فقط یک واژه با تعداد هجا و کشش یکسان عوض کن؛ پنجره بازسازی حداقل ۱۰ ثانیه است.", category: "اصلاح خروجی" },
  { code: "آ۶۹", titleFa: "پاپ فارسی و جمله مرکزی", tipFa: "یک جمله به یادماندنی دو میزانی در هر ترجیع‌بن برگردان و سازبندی را بازتر کن.", category: "ساختار" },
  { code: "آ۷۰", titleFa: "سنتی و تلفیقی", tipFa: "فرود و تحریر را با نمونه ساز زنده بسنج و ساز ایرانی را در مکث آواز وارد کن.", category: "تنظیم" },
  { code: "آ۷۴", titleFa: "تبدیل متن به ترانه", tipFa: "متن روایی را به بند روایت‌گر و جمله بازگشتی کوتاه بشکن.", category: "ساختار" },
  { code: "آ۷۵", titleFa: "طراحی پل (Bridge)", tipFa: "پیش از ترجیع آخر، زاویه روایت یا تراکم سازها را عوض کن تا اوج تازه بسازی.", category: "ساختار" },
  { code: "آ۷۸", titleFa: "تلفظ و اعراب انتخابی", tipFa: "فقط روی کلمات مبهم مثل گُل/گِل و مَلِک/مُلک اعراب بگذار؛ اعداد را به حروف بنویس.", category: "ترانه و تلفظ" },
  { code: "آ۸۹", titleFa: "تایید صدا پیش از کاور و ویدئو", tipFa: "قبل از ساخت کاور و استوری‌بورد ویدئو، شناسه صوت نهایی و امتیاز QA را تایید کن.", category: "تولید تصویر" },
  { code: "آ۹۴", titleFa: "بهبود سبک با جزئیات دقیق", tipFa: "صفت مبهم را با نام دقیق ساز، نقش آن در بخش و نحوه حرکت تغییر بده.", category: "پرامپت‌نویسی" },
  { code: "آ۹۵", titleFa: "قاعده حذفی‌ها (Negative)", tipFa: "در کادر Exclude فقط موارد مزاحم (مثلاً Choir, Shouting) را بگذار و جانشین مثبتش را در سبک بنویس.", category: "پرامپت‌نویسی" },
  { code: "آ۱۱۱", titleFa: "اوج تدریجی", tipFa: "در هر بخش فقط یک لایه ساز اضافه کن تا صدای خواننده زیر شلوغی محو نشود.", category: "تنظیم" },
  { code: "آ۱۱۲", titleFa: "آزمون چهارگانه سبک و خلاقیت", tipFa: "تغییرات سبک (۶۵٪ vs ۸۰٪) و خلاقیت (۵۰٪ vs ۶۵٪) را یک‌به‌یک بسنج.", category: "تنظیم درصد" },
  { code: "آ۱۱۵", titleFa: "روش ۵-خانه‌ای مهندسی سبک", tipFa: "پنج رکن سبک، حس، سازها، ریتم و حرکت را دقیقاً قبل از ساخت تعریف کن.", category: "پرامپت‌نویسی" },
  { code: "آ۱۱۹", titleFa: "تبدیل تمپو به ثانیه استوری‌بورد", tipFa: "طول هر میزان ۴/۴ برابر ۲۴۰ تقسیم بر BPM است؛ در ۸۰ ضرب، هر ۵ میزان دقیقاً ۱۵ ثانیه می‌شود.", category: "ویدئو و تایم‌لاین" },
  { code: "آ۱۲۰", titleFa: "تنظیم خلوت (Space)", tipFa: "هنگام ورود وکال سازهای میانی را خلوت کن و بین بندها نفس کوتاه بگذار.", category: "تنظیم" },
  { code: "آ۱۲۱", titleFa: "ورود ساز بعد از کلمه", tipFa: "ورود کمانچه یا سه‌تار را به انتهای کلمات منتقل کن تا حرف آخر خورده نشود.", category: "تنظیم" },
  { code: "آ۱۲۸", titleFa: "پرامپت لایه‌ای", tipFa: "موسیقی، ویژگی خواننده و فرم تغییر انرژی را مستقل در پرامپت توصیف کن.", category: "پرامپت‌نویسی" },
];
