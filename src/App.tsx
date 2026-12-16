import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Archive,
  AudioLines,
  Clapperboard,
  Disc3,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  Menu,
  Mic,
  Plus,
  Scissors,
  Search,
  Settings,
  Subtitles,
  Tag,
  WifiOff,
  Wind,
  X,
} from "lucide-react";
import { ArchivePanel } from "./components/ArchivePanel.tsx";
import { AudioEditorPanel } from "./components/AudioEditorPanel.tsx";
import {
  CommandCenterPanel,
  type PortalTab,
  type VoiceOverrideConfig,
} from "./components/CommandCenterPanel.tsx";
import { GoogleDrivePanel } from "./components/GoogleDrivePanel.tsx";
import {
  MasteringStudioPanel,
  type MasteringInputAudio,
} from "./components/MasteringStudioPanel.tsx";
import { MusicMediaStudioPanel } from "./components/MusicMediaStudioPanel.tsx";
import { ProjectLibraryPanel } from "./components/ProjectLibraryPanel.tsx";
import { SettingsPanel } from "./components/SettingsPanel.tsx";
import { SpeechStudioPanel } from "./components/SpeechStudioPanel.tsx";
import { SunoStudioPanel } from "./components/SunoStudioPanel.tsx";
import { TagsGuidePanel } from "./components/TagsGuidePanel.tsx";
import { VideoTextPanel } from "./components/VideoTextPanel.tsx";
import { VoiceRecorderPanel } from "./components/VoiceRecorderPanel.tsx";
import {
  MILAD_LOGO_URL,
  MILAD_PORTRAIT_URL,
  PERSIAN_INLINE_TAGS,
} from "./data/presets.ts";
import type {
  AppSettings,
  NotebookMediaItem,
  ProjectCategory,
  StudioProject,
} from "./types/project.ts";
import type { GeneratedAudioClip, VoiceProfile } from "./types/voice.ts";
import {
  googleDriveSignIn,
  googleDriveSignOut,
  initDriveAuth,
} from "./utils/googleDrive.ts";
import {
  clearAllStudioData,
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  loadClips,
  loadNotebookItems,
  loadProfiles,
  loadProjects,
  removeClip,
  removeNotebookItem,
  removeProfile,
  removeProject,
  saveAppSettings,
  saveClip,
  saveNotebookItem,
  saveProfile,
  saveProject,
} from "./utils/storage.ts";

const TAB_TITLES: Record<PortalTab, string> = {
  dashboard: "مرکز فرماندهی و خانه",
  suno: "پنل Suno و مهندسی سبک",
  media_studio: "کاور و استوری‌بورد ۸ فریم",
  studio: "استودیو گفتار و دکلمه",
  recorder: "ضبط و کلون صدای من",
  video_text: "تبدیل ویدئو و متن SRT",
  audio_editor: "دوبله و تایم‌لاین صدا",
  mastering: "مسترینگ و تصفیه صدا",
  library: "کتابخانه پروژه‌ها و نوت‌بوک",
  drive: "پوشه‌های کامند و درایو",
  archive: "گالری صوتی تولیدات",
  tags: "فهرست تگ‌های لحن",
  settings: "تنظیمات و حریم صدا",
};

const PROJECT_WIZARD_TYPES: Array<{
  category: ProjectCategory;
  titleFa: string;
  descFa: string;
  targetTab: PortalTab;
}> = [
  {
    category: "suno_music",
    titleFa: "ساخت آهنگ جدید با Suno (v6 / v6.1)",
    descFa: "تحلیل شعر، مهندسی ۵-خانه‌ای، ۳ ساختار پیشنهادی و اتصال به سونو",
    targetTab: "suno",
  },
  {
    category: "voice_clone",
    titleFa: "کلون صدا و دکلمه اختصاصی",
    descFa: "ضبط نمونه، حذف نویز، تایید مالکیت صدا و دکلمه فارسی",
    targetTab: "recorder",
  },
  {
    category: "video_text",
    titleFa: "متن، هوک و زیرنویس SRT ویدئو",
    descFa: "تبدیل ویدئو به متن با گوینده یا ساخت نریشن و کپشن زمان‌بندی‌شده",
    targetTab: "video_text",
  },
  {
    category: "audio_editor",
    titleFa: "دوبله و تدوین تایم‌لاین صوتی",
    descFa: "برش، فید، افزودن مکث و هماهنگ‌سازی دقیق نریشن با ویدئو",
    targetTab: "audio_editor",
  },
  {
    category: "cover_video",
    titleFa: "کاور موزیک و ویدئو کلیپ ۸ فریمی",
    descFa: "ساخت کاور با تایپوگرافی فارسی، سناریو ۶۰ث و میکس ۴ ویدئو",
    targetTab: "media_studio",
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<PortalTab>("dashboard");
  const [profiles, setProfiles] = useState<VoiceProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedAudioClip[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [notebookItems, setNotebookItems] = useState<NotebookMediaItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  // New Project Wizard Modal
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjTitle, setNewProjTitle] = useState("");
  const [newProjCategory, setNewProjCategory] =
    useState<ProjectCategory>("suno_music");

  // Cross-module handoff states
  const [pendingScript, setPendingScript] = useState<string | null>(null);
  const [pendingVoiceOverride, setPendingVoiceOverride] =
    useState<VoiceOverrideConfig | null>(null);
  const [pendingMasteringAudio, setPendingMasteringAudio] =
    useState<MasteringInputAudio | null>(null);
  const [pendingCloneAudio, setPendingCloneAudio] = useState<{
    id: string;
    blob: Blob;
    mimeType: string;
    filename: string;
  } | null>(null);

  // Google Drive Auth state (in-memory token only)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setDriveUser(signedInUser);
        setDriveToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setDriveUser(null);
        setDriveToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      loadProfiles(),
      loadClips(),
      loadProjects(),
      loadNotebookItems(),
    ])
      .then(([loadedProfiles, loadedClips, loadedProjects, loadedNotebook]) => {
        if (!mounted) return;
        setProfiles(loadedProfiles);
        setClips(loadedClips);
        setProjects(loadedProjects);
        setNotebookItems(loadedNotebook);
        if (loadedProfiles.length > 0) {
          setActiveProfileId(loadedProfiles[0].id);
        }
        if (loadedProjects.length > 0) {
          setActiveProjectId(loadedProjects[0].id);
        }
      })
      .finally(() => {
        if (mounted) setIsLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleDriveSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleDriveSignIn();
      setDriveUser(result.user);
      setDriveToken(result.accessToken);
      setNeedsAuth(false);
    } catch {
      setAuthNotice(
        "ورود به حساب گوگل لغو شد یا پنجره بازشو مسدود شده است. لطفاً مجدداً تلاش کنید."
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleDriveSignOut = async () => {
    await googleDriveSignOut();
    setDriveUser(null);
    setDriveToken(null);
    setNeedsAuth(true);
  };

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || null,
    [profiles, activeProfileId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const handleSaveProfile = async (profile: VoiceProfile) => {
    await saveProfile(profile);
    setProfiles((prev) => [profile, ...prev.filter((p) => p.id !== profile.id)]);
    setActiveProfileId(profile.id);
  };

  const handleUpdateProfile = async (profile: VoiceProfile) => {
    await saveProfile(profile);
    setProfiles((prev) =>
      prev.map((p) => (p.id === profile.id ? profile : p))
    );
  };

  const handleDeleteProfile = async (id: string) => {
    await removeProfile(id);
    setProfiles((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activeProfileId === id) {
        setActiveProfileId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleClipGenerated = async (clip: GeneratedAudioClip) => {
    await saveClip(clip);
    setClips((prev) => [clip, ...prev]);
  };

  const handleDeleteClip = async (id: string) => {
    await removeClip(id);
    setClips((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveProject = async (project: StudioProject) => {
    await saveProject(project);
    setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
    setActiveProjectId(project.id);
  };

  const handleDeleteProject = async (id: string) => {
    await removeProject(id);
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activeProjectId === id) {
        setActiveProjectId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleContinueProject = (project: StudioProject) => {
    setActiveProjectId(project.id);
    const map: Record<ProjectCategory, PortalTab> = {
      suno_music: "suno",
      voice_clone: "recorder",
      video_text: "video_text",
      audio_editor: "audio_editor",
      cover_video: "media_studio",
    };
    navigateTo(map[project.category] || "suno");
  };

  const handleDuplicateProjectVersion = async (project: StudioProject) => {
    const now = Date.now();
    const cloned: StudioProject = {
      ...project,
      id: `proj_${now}`,
      title: `${project.title} (نسخه تازه)`,
      status: "in_progress",
      progressPercent: 40,
      createdAt: now,
      updatedAt: now,
    };
    await handleSaveProject(cloned);
    handleContinueProject(cloned);
  };

  const handleSaveNotebookItem = async (item: NotebookMediaItem) => {
    await saveNotebookItem(item);
    setNotebookItems((prev) => [item, ...prev.filter((n) => n.id !== item.id)]);
  };

  const handleDeleteNotebookItem = async (id: string) => {
    await removeNotebookItem(id);
    setNotebookItems((prev) => prev.filter((n) => n.id !== id));
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveAppSettings(next);
  };

  const handleClearAllData = async () => {
    await clearAllStudioData();
    setProfiles([]);
    setClips([]);
    setProjects([]);
    setNotebookItems([]);
    setActiveProfileId(null);
    setActiveProjectId(null);
  };

  const handleCreateProjectFromWizard = async () => {
    const chosenMeta =
      PROJECT_WIZARD_TYPES.find((w) => w.category === newProjCategory) ||
      PROJECT_WIZARD_TYPES[0];
    const now = Date.now();
    const created: StudioProject = {
      id: `proj_${now}`,
      title: newProjTitle.trim() || `${chosenMeta.titleFa.split("(")[0].trim()} جدید`,
      category: newProjCategory,
      status: "idea",
      progressPercent: 15,
      createdAt: now,
      updatedAt: now,
      lyricsOriginal: "",
      lyricsApproved: "",
      preventFinalChorusRepeat: true,
      sunoVersion: "v6",
      isInstrumental: false,
      stylePrompt: "",
      excludeStyles: "",
      styleWeight: 65,
      weirdness: 50,
      audioInfluence: 60,
      bpm: 80,
      versions: [],
      linkedClipIds: [],
    };
    await handleSaveProject(created);
    setNewProjectModalOpen(false);
    setNewProjTitle("");
    navigateTo(chosenMeta.targetTab);
  };

  const navigateTo = (tab: PortalTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handoffToMastering = (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => {
    setPendingMasteringAudio({
      id: `master_in_${Date.now()}`,
      blob,
      mimeType,
      filename,
      sourceLabel,
    });
    navigateTo("mastering");
  };

  const handoffToClone = (blob: Blob, mimeType: string, filename: string) => {
    setPendingCloneAudio({
      id: `clone_in_${Date.now()}`,
      blob,
      mimeType,
      filename,
    });
    navigateTo("recorder");
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { profiles: [], tags: [], clips: [], projects: [] };
    return {
      projects: projects
        .filter((p) => p.title.toLowerCase().includes(q))
        .slice(0, 3),
      profiles: profiles
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.baseVoice.toLowerCase().includes(q)
        )
        .slice(0, 3),
      tags: PERSIAN_INLINE_TAGS.filter(
        (t) =>
          t.labelFa.toLowerCase().includes(q) ||
          t.tagText.toLowerCase().includes(q) ||
          t.descriptionFa.toLowerCase().includes(q)
      ).slice(0, 3),
      clips: clips
        .filter(
          (c) =>
            c.text.toLowerCase().includes(q) ||
            c.profileName.toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [searchQuery, profiles, clips, projects]);

  const hasSearchHits =
    searchResults.projects.length > 0 ||
    searchResults.profiles.length > 0 ||
    searchResults.tags.length > 0 ||
    searchResults.clips.length > 0;

  const persianDate = useMemo(
    () =>
      new Intl.DateTimeFormat("fa-IR", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now),
    [now]
  );

  const persianTime = useMemo(
    () =>
      new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(now),
    [now]
  );

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: "dashboard", label: "خانه و فرماندهی", icon: LayoutDashboard },
    {
      id: "suno",
      label: "استودیو Suno",
      icon: Disc3,
      count: projects.filter((p) => p.category === "suno_music").length,
    },
    { id: "media_studio", label: "کاور و ویدئو ۸ فریم", icon: Clapperboard },
    { id: "studio", label: "استودیو گفتار و دکلمه", icon: AudioLines },
    {
      id: "recorder",
      label: "ضبط و کلون صدا",
      icon: Mic,
      count: profiles.length,
    },
    { id: "video_text", label: "ویدئو به متن و SRT", icon: Subtitles },
    { id: "audio_editor", label: "دوبله و تایم‌لاین", icon: Scissors },
    { id: "mastering", label: "مسترینگ و تصفیه ویس", icon: Wind },
    {
      id: "library",
      label: "کتابخانه و نوت‌بوک",
      icon: FolderKanban,
      count: projects.length,
    },
    {
      id: "archive",
      label: "گالری صوتی تولیدات",
      icon: Archive,
      count: clips.length,
    },
    { id: "drive", label: "گوگل درایو و رفرنس‌ها", icon: FolderOpen },
    {
      id: "tags",
      label: "فهرست تگ‌های لحن",
      icon: Tag,
      count: PERSIAN_INLINE_TAGS.length,
    },
    { id: "settings", label: "تنظیمات و حریم صدا", icon: Settings },
  ];

  const fontScaleClass =
    settings.persianFontScale === "compact"
      ? "text-[13px]"
      : settings.persianFontScale === "large"
      ? "text-[15.5px]"
      : "text-[14px]";

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-4 overflow-y-auto">
      <div className="space-y-4">
        {/* Milad Saadat Official Circular Crest & Portal Title */}
        <button
          type="button"
          onClick={() => navigateTo("dashboard")}
          className="w-full flex items-center gap-3 px-1.5 py-1 text-right group"
        >
          <div className="relative w-11 h-11 rounded-full shrink-0">
            <img
              src={MILAD_LOGO_URL}
              alt="لوگوی میلاد سعادت"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover shadow-[0_0_20px_rgba(245,158,11,0.28)]"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white tracking-tight group-hover:text-amber-300 transition-colors truncate">
              پورتال میلاد سعادت
            </div>
            <div className="text-[11px] text-emerald-300/80 truncate">
              VoiceClone & MiladSuno
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setNewProjectModalOpen(true);
          }}
          className="w-full h-9 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>پروژهٔ جدید</span>
        </button>

        {/* Primary Navigation */}
        <nav aria-label="منوی اصلی پورتال" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full h-9 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? "bg-gradient-to-l from-emerald-500/20 via-emerald-500/10 to-transparent border border-emerald-400/40 text-white shadow-[0_0_16px_rgba(16,185,129,0.14)]"
                    : "text-slate-300 border border-transparent hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-emerald-400" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {typeof item.count === "number" && (
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                    {item.count.toLocaleString("fa-IR")}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Active Voice Profile Summary with Seamless Portrait */}
      <div className="pt-4 mt-4 border-t border-white/10 space-y-2.5">
        <div className="portal-subsurface rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-2.5">
            <img
              src={activeProfile?.avatarDataUrl || MILAD_PORTRAIT_URL}
              alt={activeProfile?.name || "میلاد سعادت"}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover portrait-fade-mask shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-slate-400">پروفایل فعال</div>
              <div className="text-xs font-bold text-white truncate">
                {activeProfile ? activeProfile.name : "هسته پایه استودیو"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo("recorder")}
            className="w-full h-8 rounded-lg bg-white/[0.06] border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors"
          >
            {activeProfile ? "مدیریت صداهای کلون" : "کلون صدای میلاد"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen portal-bg text-slate-100 flex ${fontScaleClass}`}>
      {/* Desktop Right Sidebar (RTL) */}
      <aside className="hidden lg:block w-[256px] shrink-0 border-l border-white/10 bg-[#060C16]/90 backdrop-blur-md sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full bg-[#060C16] border-l border-white/15">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="بستن منو"
              className="absolute top-4 left-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-white/10 bg-[#050A12]/88 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="باز کردن منو"
              className="lg:hidden p-2 rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo("dashboard")}
              className="flex items-center gap-2.5 shrink-0"
              aria-label="بازگشت به مرکز فرماندهی میلاد"
            >
              <img
                src={MILAD_LOGO_URL}
                alt="لوگوی میلاد سعادت"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover shadow-[0_0_16px_rgba(245,158,11,0.35)]"
              />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => navigateTo("dashboard")}
                className="text-amber-300/90 hover:text-amber-200 font-bold transition-colors hidden sm:inline whitespace-nowrap"
              >
                پورتال میلاد
              </button>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-bold text-white truncate">
                {TAB_TITLES[activeTab]}
              </span>
            </div>
          </div>

          {/* Center Zone: Live Portal Search */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="جستجو در پروژه‌ها، صداها، تگ‌ها و گالری..."
              className="w-full h-10 pr-10 pl-4 rounded-xl bg-[#0A1320] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
            />

            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute top-12 inset-x-0 rounded-xl bg-[#091322] border border-white/15 shadow-2xl p-2 space-y-2 z-50">
                {!hasSearchHits ? (
                  <p className="text-xs text-slate-400 p-3 text-center">
                    موردی با این عبارت پیدا نشد.
                  </p>
                ) : (
                  <>
                    {searchResults.projects.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-amber-300">
                          پروژه‌ها
                        </div>
                        {searchResults.projects.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setSearchQuery("");
                              handleContinueProject(p);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-right text-xs text-slate-200 hover:bg-amber-500/15 hover:text-white flex items-center justify-between"
                          >
                            <span className="truncate">{p.title}</span>
                            <span className="text-[10px] font-mono text-emerald-300">
                              {p.progressPercent}%
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.profiles.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                          پروفایل‌های صوتی
                        </div>
                        {searchResults.profiles.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setActiveProfileId(p.id);
                              setSearchFocused(false);
                              setSearchQuery("");
                              navigateTo("studio");
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-right text-xs text-slate-200 hover:bg-emerald-500/15 hover:text-white flex items-center justify-between"
                          >
                            <span className="truncate">{p.name}</span>
                            <span className="text-[10px] font-mono text-emerald-400">
                              {p.baseVoice}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.tags.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                          تگ‌های لحن
                        </div>
                        {searchResults.tags.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setPendingScript((prev) =>
                                prev ? `${prev} ${t.tagText} ` : `${t.tagText} `
                              );
                              setSearchFocused(false);
                              setSearchQuery("");
                              navigateTo("studio");
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-right text-xs text-slate-200 hover:bg-emerald-500/15 hover:text-white flex items-center justify-between gap-2"
                          >
                            <span className="text-emerald-300 font-medium">
                              {t.tagText}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {t.descriptionFa}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.clips.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[10px] font-semibold text-slate-400">
                          گالری تولیدات
                        </div>
                        {searchResults.clips.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setSearchQuery("");
                              navigateTo("archive");
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-right text-xs text-slate-200 hover:bg-emerald-500/15 hover:text-white truncate"
                          >
                            {c.text}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Left Zone: Persian Date/Clock + Google Drive Shortcut + New Project CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0A1320] border border-white/10 text-xs text-slate-300 tabular-nums">
              <span>{persianDate}</span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-emerald-300">{persianTime}</span>
            </div>

            <button
              type="button"
              onClick={() => navigateTo("drive")}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                driveToken
                  ? "border-cyan-400/40 bg-cyan-500/12 text-cyan-200 hover:bg-cyan-500/20"
                  : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">
                {driveToken ? "درایو متصل" : "گوگل درایو"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNewProjectModalOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>پروژهٔ جدید</span>
            </button>
          </div>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-2 text-xs text-rose-200 flex items-center justify-center gap-2"
          >
            <WifiOff className="w-4 h-4" />
            <span>
              اتصال اینترنت قطع است؛ پروژه‌های محلی، گالری و تنظیمات در دسترس هستند اما مدل‌های جمینای و Suno پس از اتصال مجدد کار می‌کنند.
            </span>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
          {!isLoaded ? (
            <div className="portal-card rounded-2xl p-10 text-center text-sm text-slate-400">
              در حال آماده‌سازی پورتال استودیوی صدای میلاد...
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <CommandCenterPanel
                  profiles={profiles}
                  activeProfile={activeProfile}
                  clips={clips}
                  projects={projects}
                  onSelectProfile={(id) => setActiveProfileId(id)}
                  onUpdateProfile={handleUpdateProfile}
                  onNavigate={navigateTo}
                  onOpenNewProjectWizard={() => setNewProjectModalOpen(true)}
                  onContinueProject={handleContinueProject}
                  onClipGenerated={handleClipGenerated}
                  onUseScriptInStudio={(script, override) => {
                    setPendingScript(script);
                    if (override) setPendingVoiceOverride(override);
                    navigateTo("studio");
                  }}
                />
              )}

              {activeTab === "suno" && (
                <SunoStudioPanel
                  project={activeProject}
                  sunoMcpUrl={settings.sunoMcpUrl}
                  onSaveProject={handleSaveProject}
                  onSendAudioToMastering={handoffToMastering}
                  onOpenMediaStudio={(projId) => {
                    setActiveProjectId(projId);
                    navigateTo("media_studio");
                  }}
                />
              )}

              {activeTab === "media_studio" && (
                <MusicMediaStudioPanel
                  projects={projects}
                  activeProjectId={activeProjectId}
                  onSelectProject={(id) => setActiveProjectId(id)}
                  onSaveProject={handleSaveProject}
                />
              )}

              {activeTab === "studio" && (
                <SpeechStudioPanel
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={(id) => setActiveProfileId(id)}
                  onGoToRecorder={() => navigateTo("recorder")}
                  onClipGenerated={handleClipGenerated}
                  externalScript={pendingScript}
                  externalVoiceOverride={pendingVoiceOverride}
                  onExternalScriptConsumed={() => {
                    setPendingScript(null);
                    setPendingVoiceOverride(null);
                  }}
                />
              )}

              {activeTab === "recorder" && (
                <VoiceRecorderPanel
                  profiles={profiles}
                  activeProfileId={activeProfileId}
                  externalAudio={pendingCloneAudio}
                  onExternalAudioConsumed={() => setPendingCloneAudio(null)}
                  onSelectProfile={(id) => setActiveProfileId(id)}
                  onSaveProfile={handleSaveProfile}
                  onDeleteProfile={handleDeleteProfile}
                  onSendToMastering={handoffToMastering}
                  onGoToCommandCenter={() => navigateTo("dashboard")}
                  onGoToStudio={() => navigateTo("studio")}
                />
              )}

              {activeTab === "video_text" && (
                <VideoTextPanel
                  activeProject={activeProject}
                  onSaveProject={handleSaveProject}
                  onSendNarrationToStudio={(scriptText) => {
                    setPendingScript(scriptText);
                    navigateTo("studio");
                  }}
                />
              )}

              {activeTab === "audio_editor" && (
                <AudioEditorPanel
                  clips={clips}
                  projects={projects}
                  onClipGenerated={handleClipGenerated}
                  onSendToMastering={handoffToMastering}
                />
              )}

              {activeTab === "mastering" && (
                <MasteringStudioPanel
                  incomingAudio={pendingMasteringAudio}
                  recentClips={clips}
                  projects={projects}
                  onSaveToGallery={handleClipGenerated}
                  onSendCleanToClone={handoffToClone}
                  onGoToGallery={() => navigateTo("archive")}
                  driveToken={driveToken}
                  onRequestDriveConnect={() => navigateTo("drive")}
                />
              )}

              {activeTab === "library" && (
                <ProjectLibraryPanel
                  projects={projects}
                  notebookItems={notebookItems}
                  onContinueProject={handleContinueProject}
                  onDuplicateProjectVersion={handleDuplicateProjectVersion}
                  onUpdateProject={handleSaveProject}
                  onDeleteProject={handleDeleteProject}
                  onSaveNotebookItem={handleSaveNotebookItem}
                  onDeleteNotebookItem={handleDeleteNotebookItem}
                  onNewProjectClick={() => setNewProjectModalOpen(true)}
                />
              )}

              {activeTab === "drive" && (
                <GoogleDrivePanel
                  user={driveUser}
                  token={driveToken}
                  isCheckingAuth={isCheckingAuth}
                  needsAuth={needsAuth}
                  isSigningIn={isSigningIn}
                  authNotice={authNotice}
                  onSignIn={handleDriveSignIn}
                  onSignOut={handleDriveSignOut}
                  onTokenExpired={() => {
                    setDriveToken(null);
                    setNeedsAuth(true);
                    setAuthNotice(
                      "نشست گوگل درایو منقضی شد. لطفاً مجدداً وارد شوید."
                    );
                  }}
                  onImportAudioToMastering={(blob, mimeType, filename) =>
                    handoffToMastering(
                      blob,
                      mimeType,
                      filename,
                      "پوشه گوگل درایو"
                    )
                  }
                  onImportAudioToClone={handoffToClone}
                  onImportScriptToStudio={(scriptText) => {
                    setPendingScript(scriptText);
                    navigateTo("studio");
                  }}
                />
              )}

              {activeTab === "archive" && (
                <ArchivePanel
                  clips={clips}
                  onDeleteClip={handleDeleteClip}
                  onSendClipToMastering={handoffToMastering}
                  driveToken={driveToken}
                  onRequestDriveConnect={() => navigateTo("drive")}
                  onGoToStudio={() => navigateTo("studio")}
                />
              )}

              {activeTab === "tags" && (
                <TagsGuidePanel
                  onUseExampleInStudio={(example) => {
                    setPendingScript(example);
                    navigateTo("studio");
                  }}
                />
              )}

              {activeTab === "settings" && (
                <SettingsPanel
                  settings={settings}
                  profiles={profiles}
                  isOnline={isOnline}
                  driveConnected={Boolean(driveToken)}
                  onUpdateSettings={handleUpdateSettings}
                  onDeleteProfile={handleDeleteProfile}
                  onClearAllData={handleClearAllData}
                  onOpenDriveTab={() => navigateTo("drive")}
                />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-white/10 bg-[#050A12]/80 mt-auto">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>پورتال صدای میلاد سعادت · MiladSuno، کلون صدا، تدوین و مسترینگ</span>
            <span>فایل‌ها و پروفایل‌ها به‌صورت محلی و با رضایت شما نگهداری می‌شوند.</span>
          </div>
        </footer>
      </div>

      {/* New Project Wizard Modal */}
      {newProjectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="portal-card-accent rounded-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white">
                ساخت پروژهٔ جدید — چه کاری را شروع کنیم؟
              </h2>
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                نام پروژه یا اثر
              </label>
              <input
                type="text"
                value={newProjTitle}
                onChange={(e) => setNewProjTitle(e.target.value)}
                placeholder="مثلاً: مرا نترسانید — نسخه پاییز"
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">
                نوع کار را انتخاب کنید تا فرم تخصصی همان باز شود:
              </span>
              <div className="space-y-2">
                {PROJECT_WIZARD_TYPES.map((item) => {
                  const active = newProjCategory === item.category;
                  return (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => setNewProjCategory(item.category)}
                      className={`w-full p-3 rounded-xl border text-right transition-all ${
                        active
                          ? "bg-amber-400/15 border-amber-400/55 text-white"
                          : "bg-[#060D17] border-white/10 text-slate-300 hover:border-emerald-400/30"
                      }`}
                    >
                      <div className="text-xs font-extrabold">{item.titleFa}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {item.descFa}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-white/15 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void handleCreateProjectFromWizard()}
                className="h-10 px-5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300"
              >
                ایجاد و ورود به پنل تخصصی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
