import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Archive,
  AudioLines,
  Bot,
  CheckSquare,
  Clapperboard,
  Cloud,
  Disc3,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  Loader2,
  Menu,
  Mic,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Subtitles,
  Tag,
  Wallet,
  WifiOff,
  Wind,
  X,
} from "lucide-react";
import { AgentsHubPanel } from "./components/AgentsHubPanel.tsx";
import { ArchivePanel } from "./components/ArchivePanel.tsx";
import { AudioEditorPanel } from "./components/AudioEditorPanel.tsx";
import {
  CommandCenterPanel,
  type PortalTab,
  type VoiceOverrideConfig,
} from "./components/CommandCenterPanel.tsx";
import { ExecutiveDashboardPanel } from "./components/ExecutiveDashboardPanel.tsx";
import { FinanceLedgerPanel } from "./components/FinanceLedgerPanel.tsx";
import { GoogleDrivePanel } from "./components/GoogleDrivePanel.tsx";
import {
  MasteringStudioPanel,
  type MasteringInputAudio,
} from "./components/MasteringStudioPanel.tsx";
import { MusicMediaStudioPanel } from "./components/MusicMediaStudioPanel.tsx";
import { PortalEntryHub } from "./components/PortalEntryHub.tsx";
import { ProjectLibraryPanel } from "./components/ProjectLibraryPanel.tsx";
import {
  SaraAssistantPanel,
  type SaraActionItem,
} from "./components/SaraAssistantPanel.tsx";
import { SettingsPanel } from "./components/SettingsPanel.tsx";
import { SmartVideoStudioPanel } from "./components/SmartVideoStudioPanel.tsx";
import { SpatialTaskBoardPanel } from "./components/SpatialTaskBoardPanel.tsx";
import { SpeechStudioPanel } from "./components/SpeechStudioPanel.tsx";
import { SunoStudioPanel } from "./components/SunoStudioPanel.tsx";
import { TagsGuidePanel } from "./components/TagsGuidePanel.tsx";
import { VideoTextPanel } from "./components/VideoTextPanel.tsx";
import { VoiceRecorderPanel } from "./components/VoiceRecorderPanel.tsx";
import { DEFAULT_AGENTS_ROSTER, DEFAULT_SARA_MEMORY } from "./data/agents.ts";
import {
  MILAD_LOGO_URL,
  MILAD_PORTRAIT_URL,
  PERSIAN_INLINE_TAGS,
} from "./data/presets.ts";
import type {
  AgentProfile,
  AppSettings,
  FinanceEntry,
  NotebookMediaItem,
  ProjectCategory,
  SaraChatMessage,
  SaraMemoryProfile,
  SmartVideoProject,
  StudioProject,
  TaskBoardCard,
} from "./types/project.ts";
import type { GeneratedAudioClip, VoiceProfile } from "./types/voice.ts";
import {
  mergeAgentsWithLocal,
  mergeCloudWithLocal,
  mergeSaraMemoryWithLocal,
  pullCloudSyncSnapshot,
  pushCloudSyncSnapshot,
} from "./utils/cloudSync.ts";
import {
  googleDriveSignIn,
  googleDriveSignOut,
  initDriveAuth,
} from "./utils/googleDrive.ts";
import {
  clearAllStudioData,
  clearSaraMessages,
  loadAgents,
  loadAppSettings,
  loadClips,
  loadFinanceEntries,
  loadNotebookItems,
  loadProfiles,
  loadProjects,
  loadSaraMemory,
  loadSaraMessages,
  loadSmartVideos,
  loadTaskCards,
  removeClip,
  removeFinanceEntry,
  removeNotebookItem,
  removeProfile,
  removeProject,
  removeTaskCard,
  saveAgent,
  saveAppSettings,
  saveClip,
  saveFinanceEntry,
  saveNotebookItem,
  saveProfile,
  saveProject,
  saveSaraMemory,
  saveSaraMessage,
  saveSmartVideo,
  saveTaskCard,
} from "./utils/storage.ts";

const TAB_TITLES: Record<PortalTab, string> = {
  hub: "پورتال مرکزی میلاد و تیم هوش مصنوعی",
  exec_dashboard: "داشبورد ۲۰ پروژه و هشدار رکود",
  sara: "دستیار شخصی سارا",
  task_board: "برد آزاد برچسب و تسک‌ها",
  agents_hub: "ایستگاه ۱۰ متخصص (پوشه‌های سه‌بعدی)",
  finance: "دفترچه مالی و PDF",
  smart_video: "استودیو ویدیو هوشمند ۴×۱۵ ثانیه",
  dashboard: "مرکز کلون صدای میلاد",
  suno: "پنل Suno و مهندسی سبک",
  media_studio: "کاور، تیزر ۱دقیقه و ویدئو",
  studio: "استودیو گفتار و دکلمه",
  recorder: "ضبط و کلون صدای من",
  video_text: "زیرنویس ویدئو و SRT",
  audio_editor: "دوبله و تایم‌لاین صدا",
  mastering: "تفکیک استم و مسترینگ",
  library: "کتابخانه پروژه‌ها و ابری",
  drive: "پوشه‌های کامند و درایو",
  archive: "گالری یکپارچه صدا و ویدیو",
  tags: "فهرست تگ‌های لحن",
  settings: "تنظیمات، MCP و حریم صدا",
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
    descFa: "مهندسی ۱۰ جعبه‌ای، ۳ ساختار + گزینه ۴ دلخواه، دو خروجی الف/ب و دانلود UseSuno",
    targetTab: "suno",
  },
  {
    category: "voice_clone",
    titleFa: "کلون صدا و رفرنس آواز (صدای من)",
    descFa: "ضبط ۱۵ث تا ۴دقیقه آواز یا گفتار، برش تمیز WAV و دکلمه اختصاصی",
    targetTab: "recorder",
  },
  {
    category: "video_text",
    titleFa: "متن، تایم‌لاین صدا و زیرنویس Hardsub",
    descFa: "رونویسی SRT، انتخاب صدای گالری و چاپ مستقیم زیرنویس فارسی روی ویدئو",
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
    titleFa: "کاور دوگانه، تیزر ۱دقیقه و ویدئو ۸ فریم",
    descFa: "ساخت ۲ کاور، اسلایسر ۱ دقیقه‌ای آهنگ، ۸ فریم و میکس ۴ ویدئو با MP4",
    targetTab: "media_studio",
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<PortalTab>("hub");
  const [profiles, setProfiles] = useState<VoiceProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedAudioClip[]>([]);
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [notebookItems, setNotebookItems] = useState<NotebookMediaItem[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>(DEFAULT_AGENTS_ROSTER);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [taskCards, setTaskCards] = useState<TaskBoardCard[]>([]);
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>([]);
  const [smartVideos, setSmartVideos] = useState<SmartVideoProject[]>([]);
  const [saraMessages, setSaraMessages] = useState<SaraChatMessage[]>([]);
  const [saraMemory, setSaraMemory] = useState<SaraMemoryProfile>(() =>
    loadSaraMemory()
  );
  const [saraDrawerOpen, setSaraDrawerOpen] = useState(false);
  const [pendingSaraPrompt, setPendingSaraPrompt] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  // Desktop slim Milad Glass dock (false = 68px slim rail, true = expanded 304px launcher)
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  // Google Drive Auth + Cloud Sync states
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const autoSyncedOnConnectRef = useRef(false);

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
        autoSyncedOnConnectRef.current = false;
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
      loadAgents(),
      loadTaskCards(),
      loadFinanceEntries(),
      loadSmartVideos(),
      loadSaraMessages(),
    ])
      .then(
        ([
          loadedProfiles,
          loadedClips,
          loadedProjects,
          loadedNotebook,
          loadedAgents,
          loadedTasks,
          loadedFinance,
          loadedSmartVideos,
          loadedSaraMessages,
        ]) => {
          if (!mounted) return;
          setProfiles(loadedProfiles);
          setClips(loadedClips);
          setProjects(loadedProjects);
          setNotebookItems(loadedNotebook);
          setAgents(loadedAgents.length > 0 ? loadedAgents : DEFAULT_AGENTS_ROSTER);
          setTaskCards(loadedTasks);
          setFinanceEntries(loadedFinance);
          setSmartVideos(loadedSmartVideos);
          setSaraMessages(loadedSaraMessages);
          if (loadedProfiles.length > 0) {
            setActiveProfileId(loadedProfiles[0].id);
          }
          if (loadedProjects.length > 0) {
            setActiveProjectId(loadedProjects[0].id);
          }
        }
      )
      .finally(() => {
        if (mounted) setIsLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveAppSettings(next);
  };

  const handleCloudPull = async (silent = false) => {
    if (!driveToken) {
      if (!silent) {
        setCloudNotice("برای همگام‌سازی بین دستگاه‌ها ابتدا گوگل درایو را متصل کنید.");
        navigateTo("drive");
      }
      return;
    }
    setIsSyncingCloud(true);
    try {
      const remote = await pullCloudSyncSnapshot(driveToken);
      if (remote) {
        const mergedProjects = mergeCloudWithLocal(projects, remote.projects || []);
        const mergedProfiles = mergeCloudWithLocal(profiles, remote.profiles || []);
        const mergedNotebook = mergeCloudWithLocal(
          notebookItems,
          remote.notebookItems || []
        );
        const mergedTasks = mergeCloudWithLocal(taskCards, remote.taskCards || []);
        const mergedFinance = mergeCloudWithLocal(
          financeEntries,
          remote.financeEntries || []
        );
        const mergedAgents = mergeAgentsWithLocal(agents, remote.agents || []);
        const mergedSmartVideos = mergeCloudWithLocal(
          smartVideos,
          remote.smartVideos || []
        );
        const mergedSaraMessages = mergeCloudWithLocal(
          saraMessages,
          remote.saraMessages || []
        ).sort((a, b) => a.createdAt - b.createdAt);
        const mergedSaraMemory = mergeSaraMemoryWithLocal(
          saraMemory,
          remote.saraMemory
        );

        await Promise.all([
          ...mergedProjects.map((p) => saveProject(p)),
          ...mergedProfiles.map((pr) => saveProfile(pr)),
          ...mergedNotebook.map((nb) => saveNotebookItem(nb)),
          ...mergedTasks.map((t) => saveTaskCard(t)),
          ...mergedFinance.map((f) => saveFinanceEntry(f)),
          ...mergedAgents.map((a) => saveAgent(a)),
          ...mergedSmartVideos.map((v) => saveSmartVideo(v)),
          ...mergedSaraMessages.map((m) => saveSaraMessage(m)),
        ]);
        saveSaraMemory(mergedSaraMemory);

        setProjects(mergedProjects);
        setProfiles(mergedProfiles);
        setNotebookItems(mergedNotebook);
        setTaskCards(mergedTasks);
        setFinanceEntries(mergedFinance);
        setAgents(mergedAgents);
        setSmartVideos(mergedSmartVideos);
        setSaraMessages(mergedSaraMessages);
        setSaraMemory(mergedSaraMemory);

        if (!activeProjectId && mergedProjects.length > 0) {
          setActiveProjectId(mergedProjects[0].id);
        }
        if (!activeProfileId && mergedProfiles.length > 0) {
          setActiveProfileId(mergedProfiles[0].id);
        }
        if (remote.settings) {
          const nextSettings: AppSettings = {
            ...settings,
            ...remote.settings,
            lastCloudSyncAt: remote.syncedAt,
          };
          handleUpdateSettings(nextSettings);
        }
        setCloudNotice(
          `همگام‌سازی کامل از فضای ابری انجام شد (${mergedProjects.length.toLocaleString("fa-IR")} پروژه · ${mergedTasks.length.toLocaleString("fa-IR")} تسک · ${mergedFinance.length.toLocaleString("fa-IR")} سند مالی).`
        );
      } else if (!silent) {
        setCloudNotice("هنوز نسخه ابری ذخیره نشده بود؛ از دکمه ارسال بکاپ ابری استفاده کنید.");
      }
    } catch (err) {
      if (!silent) {
        setCloudNotice(
          err instanceof Error ? err.message : "خطا در همگام‌سازی ابری."
        );
      }
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleCloudPush = async () => {
    if (!driveToken) {
      setCloudNotice("برای ذخیره روی فضای ابری ابتدا گوگل درایو را متصل کنید.");
      navigateTo("drive");
      return;
    }
    setIsSyncingCloud(true);
    try {
      const { syncedAt } = await pushCloudSyncSnapshot({
        token: driveToken,
        projects,
        profiles,
        notebookItems,
        settings,
        taskCards,
        financeEntries,
        agents,
        smartVideos,
        saraMessages,
        saraMemory,
      });
      handleUpdateSettings({ ...settings, lastCloudSyncAt: syncedAt });
      setCloudNotice(
        "همه پروژه‌ها، تسک‌ها، امور مالی، حافظه و چت سارا، متخصصان و تنظیمات روی فضای ابری ذخیره شدند."
      );
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "خطا در ذخیره بکاپ ابری."
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleBidirectionalSync = async () => {
    if (!driveToken) {
      navigateTo("drive");
      return;
    }
    setIsSyncingCloud(true);
    try {
      const remote = await pullCloudSyncSnapshot(driveToken);
      const mergedProjects = remote
        ? mergeCloudWithLocal(projects, remote.projects || [])
        : projects;
      const mergedProfiles = remote
        ? mergeCloudWithLocal(profiles, remote.profiles || [])
        : profiles;
      const mergedNotebook = remote
        ? mergeCloudWithLocal(notebookItems, remote.notebookItems || [])
        : notebookItems;
      const mergedTasks = remote
        ? mergeCloudWithLocal(taskCards, remote.taskCards || [])
        : taskCards;
      const mergedFinance = remote
        ? mergeCloudWithLocal(financeEntries, remote.financeEntries || [])
        : financeEntries;
      const mergedAgents = remote
        ? mergeAgentsWithLocal(agents, remote.agents || [])
        : agents;
      const mergedSmartVideos = remote
        ? mergeCloudWithLocal(smartVideos, remote.smartVideos || [])
        : smartVideos;
      const mergedSaraMessages = (
        remote
          ? mergeCloudWithLocal(saraMessages, remote.saraMessages || [])
          : saraMessages
      ).sort((a, b) => a.createdAt - b.createdAt);
      const mergedSaraMemory = remote
        ? mergeSaraMemoryWithLocal(saraMemory, remote.saraMemory)
        : saraMemory;

      await Promise.all([
        ...mergedProjects.map((p) => saveProject(p)),
        ...mergedProfiles.map((pr) => saveProfile(pr)),
        ...mergedNotebook.map((nb) => saveNotebookItem(nb)),
        ...mergedTasks.map((t) => saveTaskCard(t)),
        ...mergedFinance.map((f) => saveFinanceEntry(f)),
        ...mergedAgents.map((a) => saveAgent(a)),
        ...mergedSmartVideos.map((v) => saveSmartVideo(v)),
        ...mergedSaraMessages.map((m) => saveSaraMessage(m)),
      ]);
      saveSaraMemory(mergedSaraMemory);

      setProjects(mergedProjects);
      setProfiles(mergedProfiles);
      setNotebookItems(mergedNotebook);
      setTaskCards(mergedTasks);
      setFinanceEntries(mergedFinance);
      setAgents(mergedAgents);
      setSmartVideos(mergedSmartVideos);
      setSaraMessages(mergedSaraMessages);
      setSaraMemory(mergedSaraMemory);

      const { syncedAt } = await pushCloudSyncSnapshot({
        token: driveToken,
        projects: mergedProjects,
        profiles: mergedProfiles,
        notebookItems: mergedNotebook,
        settings,
        taskCards: mergedTasks,
        financeEntries: mergedFinance,
        agents: mergedAgents,
        smartVideos: mergedSmartVideos,
        saraMessages: mergedSaraMessages,
        saraMemory: mergedSaraMemory,
      });
      handleUpdateSettings({ ...settings, lastCloudSyncAt: syncedAt });
      setCloudNotice(
        "همگام‌سازی کامل دوطرفه انجام شد و کل اطلاعات پورتال روی گوگل درایو ذخیره گردید."
      );
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "خطا در همگام‌سازی دوطرفه."
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  // Auto-sync silently once Drive connects
  useEffect(() => {
    if (
      driveToken &&
      isLoaded &&
      settings.cloudSyncAutoEnabled !== false &&
      !autoSyncedOnConnectRef.current
    ) {
      autoSyncedOnConnectRef.current = true;
      void handleCloudPull(true);
    }
  }, [driveToken, isLoaded]);

  useEffect(() => {
    if (!cloudNotice) return;
    const t = window.setTimeout(() => setCloudNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [cloudNotice]);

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
    const existing = projects.find((p) => p.id === project.id);
    const enriched: StudioProject = {
      ...project,
      lastProgressChangeAt:
        !existing || existing.progressPercent !== project.progressPercent
          ? Date.now()
          : project.lastProgressChangeAt ?? existing.lastProgressChangeAt ?? Date.now(),
    };
    await saveProject(enriched);
    setProjects((prev) => [enriched, ...prev.filter((p) => p.id !== enriched.id)]);
    setActiveProjectId(enriched.id);
  };

  const handleUpdateProjectProgressQuick = async (
    projectId: string,
    progress: number
  ) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    await handleSaveProject({
      ...target,
      progressPercent: clamped,
      status: clamped >= 95 ? "completed" : target.status,
      updatedAt: Date.now(),
      lastProgressChangeAt: Date.now(),
    });
  };

  const handleSeedPortfolioProjects = async (samples: StudioProject[]) => {
    await Promise.all(samples.map((s) => saveProject(s)));
    setProjects((prev) => {
      const ids = new Set(prev.map((p) => p.id));
      return [...prev, ...samples.filter((s) => !ids.has(s.id))];
    });
  };

  const handleSaveAgent = async (agent: AgentProfile) => {
    await saveAgent(agent);
    setAgents((prev) => prev.map((a) => (a.id === agent.id ? agent : a)));
  };

  const handleSaveTaskCard = async (card: TaskBoardCard) => {
    await saveTaskCard(card);
    setTaskCards((prev) => [card, ...prev.filter((c) => c.id !== card.id)]);
  };

  const handleDeleteTaskCard = async (id: string) => {
    await removeTaskCard(id);
    setTaskCards((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveFinanceEntry = async (entry: FinanceEntry) => {
    await saveFinanceEntry(entry);
    setFinanceEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)]);
  };

  const handleDeleteFinanceEntry = async (id: string) => {
    await removeFinanceEntry(id);
    setFinanceEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleSaveSmartVideo = async (video: SmartVideoProject) => {
    await saveSmartVideo(video);
    setSmartVideos((prev) => [video, ...prev.filter((v) => v.id !== video.id)]);
  };

  const handleAddSaraMessage = async (msg: SaraChatMessage) => {
    await saveSaraMessage(msg);
    setSaraMessages((prev) => [...prev, msg]);
  };

  const handleClearSaraMessages = async () => {
    await clearSaraMessages();
    setSaraMessages([]);
  };

  const handleSaveSaraMemory = (mem: SaraMemoryProfile) => {
    setSaraMemory(mem);
    saveSaraMemory(mem);
  };

  const handleSaraExecuteActions = (actions: SaraActionItem[]) => {
    const nowTs = Date.now();
    actions.forEach((action, idx) => {
      const p = action.payload || {};
      if (action.type === "create_task_for_agent") {
        const title = String(p.title || "تسک جدید از سارا").trim();
        const agentId = String(p.agentId || "sara");
        const checklistRaw = Array.isArray(p.checklist) ? p.checklist : [];
        const card: TaskBoardCard = {
          id: `task_sara_${nowTs}_${idx}`,
          type: "task",
          orientation: "square",
          title,
          content: String(p.content || ""),
          checklistItems: checklistRaw.map((txt, ci) => ({
            id: `chk_${nowTs}_${ci}`,
            text: String(txt),
            done: false,
          })),
          x: 32 + ((taskCards.length + idx) % 4) * 56,
          y: 32 + ((taskCards.length + idx) % 4) * 44,
          colorTheme: agentId === "sara" ? "emerald" : "amber",
          assignedAgentId: agentId,
          mirroredToSara: true,
          status: "todo",
          priority:
            p.priority === "urgent" ||
            p.priority === "high" ||
            p.priority === "low"
              ? p.priority
              : "normal",
          createdAt: nowTs + idx,
          updatedAt: nowTs + idx,
        };
        void handleSaveTaskCard(card);
      } else if (action.type === "log_finance_entry") {
        const entry: FinanceEntry = {
          id: `fin_sara_${nowTs}_${idx}`,
          title: String(p.title || "تراکنش ثبت‌شده توسط سارا"),
          amount: Math.max(0, Number(p.amount) || 0),
          currency:
            p.currency === "دلار" || p.currency === "یورو"
              ? p.currency
              : "تومان",
          entryType: p.entryType === "income" ? "income" : "expense",
          category: String(p.category || "ثبت توسط سارا"),
          dateIso: new Date().toISOString().slice(0, 10),
          source: "sara_agent",
          note: p.note ? String(p.note) : undefined,
          createdAt: nowTs + idx,
        };
        void handleSaveFinanceEntry(entry);
      } else if (action.type === "update_project_progress") {
        const pid = String(p.projectId || "");
        const prog = Number(p.progressPercent);
        if (pid && Number.isFinite(prog)) {
          void handleUpdateProjectProgressQuick(pid, prog);
        }
      } else if (action.type === "save_memory_fact") {
        const fact = String(p.factFa || "").trim();
        if (fact) {
          handleSaveSaraMemory({
            ...saraMemory,
            pinnedFacts: Array.from(new Set([fact, ...saraMemory.pinnedFacts])).slice(
              0,
              30
            ),
            updatedAt: nowTs,
          });
        }
      } else if (action.type === "navigate_portal_tab") {
        const tab = String(p.tab || "") as PortalTab;
        if (tab && tab in TAB_TITLES) {
          navigateTo(tab);
        }
      }
    });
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
    const nowTs = Date.now();
    const cloned: StudioProject = {
      ...project,
      id: `proj_${nowTs}`,
      title: `${project.title} (نسخه تازه)`,
      status: "in_progress",
      progressPercent: 40,
      createdAt: nowTs,
      updatedAt: nowTs,
      lastProgressChangeAt: nowTs,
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

  const handleClearAllData = async () => {
    await clearAllStudioData();
    setProfiles([]);
    setClips([]);
    setProjects([]);
    setNotebookItems([]);
    setTaskCards([]);
    setFinanceEntries([]);
    setSmartVideos([]);
    setSaraMessages([]);
    setAgents(DEFAULT_AGENTS_ROSTER);
    setSaraMemory(DEFAULT_SARA_MEMORY);
    setActiveProfileId(null);
    setActiveProjectId(null);
  };

  const handleCreateProjectFromWizard = async () => {
    const chosenMeta =
      PROJECT_WIZARD_TYPES.find((w) => w.category === newProjCategory) ||
      PROJECT_WIZARD_TYPES[0];
    const nowTs = Date.now();
    const baseName =
      newProjTitle.trim() || `${chosenMeta.titleFa.split("(")[0].trim()} جدید`;
    const created: StudioProject = {
      id: `proj_${nowTs}`,
      title:
        newProjCategory === "suno_music" && !baseName.endsWith("(G)")
          ? `${baseName} (G)`
          : baseName,
      category: newProjCategory,
      status: "idea",
      progressPercent: 15,
      createdAt: nowTs,
      updatedAt: nowTs,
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

  const navCards: Array<{
    id: PortalTab;
    label: string;
    sublabel: string;
    icon: typeof LayoutDashboard;
    count?: number;
    glowClass: string;
    bgImg?: string;
    span2?: boolean;
  }> = [
    {
      id: "hub",
      label: "ورودی مداری تیم",
      sublabel: "میلاد و ۱۰ متخصص",
      icon: Orbit,
      glowClass: "from-emerald-500/25 to-teal-900/25 text-emerald-300",
      bgImg: MILAD_PORTRAIT_URL,
      span2: true,
    },
    {
      id: "exec_dashboard",
      label: "داشبورد ۲۰ پروژه",
      sublabel: "چارت و آلارم رکود",
      icon: LayoutDashboard,
      count: projects.length,
      glowClass: "from-emerald-500/25 to-cyan-950/20 text-emerald-300",
    },
    {
      id: "smart_video",
      label: "ویدیو ۴×۱۵ ثانیه",
      sublabel: "۸ فریم و موزیک",
      icon: Clapperboard,
      glowClass: "from-cyan-500/25 to-slate-950/20 text-cyan-300",
    },
    {
      id: "agents_hub",
      label: "ایستگاه متخصصان",
      sublabel: "پوشه‌های سه‌بعدی",
      icon: Bot,
      count: agents.length,
      glowClass: "from-amber-500/20 to-slate-950/20 text-amber-300",
    },
    {
      id: "task_board",
      label: "برد تسک‌های آزاد",
      sublabel: "برچسب و چک‌لیست",
      icon: CheckSquare,
      count: taskCards.filter((t) => t.status !== "done").length,
      glowClass: "from-teal-500/25 to-slate-950/20 text-teal-300",
    },
    {
      id: "finance",
      label: "دفترچه مالی",
      sublabel: "ورود PDF و تراز",
      icon: Wallet,
      count: financeEntries.length,
      glowClass: "from-emerald-500/20 to-slate-950/20 text-emerald-300",
    },
    {
      id: "sara",
      label: "دستیار سارا",
      sublabel: "گفتگوی صوتی و متن",
      icon: Sparkles,
      glowClass: "from-emerald-400/25 to-teal-950/20 text-emerald-200",
      bgImg: saraMemory.activeAvatarUrl,
    },
    {
      id: "dashboard",
      label: "مرکز کلون صدا",
      sublabel: "چهره‌ها و تست سریع",
      icon: Mic,
      glowClass: "from-emerald-500/20 to-teal-900/20 text-emerald-300",
    },
    {
      id: "suno",
      label: "استودیو Suno",
      sublabel: "۱۰ جعبه و دانلود",
      icon: Disc3,
      count: projects.filter((p) => p.category === "suno_music").length,
      glowClass: "from-amber-500/25 to-orange-950/20 text-amber-300",
      bgImg: "/assets/aistudio/contact_0_d8882b98.jpg",
    },
    {
      id: "media_studio",
      label: "کاور و تیزر ۱دقیقه",
      sublabel: "۸ فریم و ۴ ویدئو",
      icon: Clapperboard,
      glowClass: "from-amber-400/20 to-rose-950/20 text-amber-200",
      bgImg: "/assets/aistudio/00_contact_sheet_1_to_8_c3d12ba2.png",
    },
    {
      id: "studio",
      label: "گفتار و دکلمه",
      sublabel: "متن به ویس",
      icon: AudioLines,
      glowClass: "from-emerald-500/20 to-cyan-950/20 text-emerald-300",
    },
    {
      id: "recorder",
      label: "ضبط و صدای من",
      sublabel: "کلون آواز ۱۵ث–۴د",
      icon: Mic,
      count: profiles.length,
      glowClass: "from-cyan-500/20 to-slate-950/20 text-cyan-300",
    },
    {
      id: "mastering",
      label: "استم و مسترینگ",
      sublabel: "تفکیک و ۲ رنگ",
      icon: Wind,
      glowClass: "from-teal-500/25 to-emerald-950/20 text-teal-300",
    },
    {
      id: "video_text",
      label: "ویدئو و Hardsub",
      sublabel: "SRT + چاپ زیرنویس",
      icon: Subtitles,
      glowClass: "from-sky-500/20 to-indigo-950/20 text-sky-300",
    },
    {
      id: "audio_editor",
      label: "دوبله و تایم‌لاین",
      sublabel: "برش، فید و سینک",
      icon: Scissors,
      glowClass: "from-indigo-500/20 to-slate-950/20 text-indigo-300",
    },
    {
      id: "library",
      label: "کتابخانه و نوت‌بوک",
      sublabel: "آرشیو و ابری",
      icon: FolderKanban,
      count: projects.length,
      glowClass: "from-amber-500/20 to-slate-950/20 text-amber-300",
    },
    {
      id: "archive",
      label: "گالری تولیدات",
      sublabel: "پخش موج و خروجی",
      icon: Archive,
      count: clips.length,
      glowClass: "from-emerald-500/20 to-slate-950/20 text-emerald-300",
    },
    {
      id: "drive",
      label: "گوگل درایو",
      sublabel: "فولدرها و بکاپ",
      icon: FolderOpen,
      glowClass: "from-cyan-500/20 to-blue-950/20 text-cyan-300",
    },
    {
      id: "tags",
      label: "تگ‌های لحن",
      sublabel: "فهرست بیان فارسی",
      icon: Tag,
      count: PERSIAN_INLINE_TAGS.length,
      glowClass: "from-slate-500/20 to-slate-950/20 text-slate-300",
    },
    {
      id: "settings",
      label: "تنظیمات و MCP",
      sublabel: "اتصال و حریم صدا",
      icon: Settings,
      glowClass: "from-emerald-500/15 to-slate-950/20 text-slate-200",
    },
  ];

  const fontScaleClass =
    settings.persianFontScale === "compact"
      ? "text-[13px]"
      : settings.persianFontScale === "large"
      ? "text-[15.5px]"
      : "text-[14px]";

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-3.5 overflow-y-auto">
      <div className="space-y-3.5">
        {/* Milad Saadat Brand Bar inside Drawer */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo("dashboard")}
            className="flex items-center gap-2.5 text-right group min-w-0"
          >
            <img
              src={MILAD_LOGO_URL}
              alt="لوگوی میلاد سعادت"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover shadow-[0_0_20px_rgba(245,158,11,0.3)] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white group-hover:text-amber-300 transition-colors truncate">
                پورتال میلاد سعادت
              </div>
              <div className="text-[10px] text-emerald-300/85 truncate font-mono">
                MiladSuno · VoiceClone
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDesktopSidebarOpen(false)}
            aria-label="بستن پنل کناری"
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setNewProjectModalOpen(true);
          }}
          className="w-full h-9 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(245,158,11,0.28)]"
        >
          <Plus className="w-4 h-4" />
          <span>پروژهٔ جدید</span>
        </button>

        {/* 2-Column 3D Visual Card Navigation Grid (replacing plain vertical links) */}
        <nav aria-label="منوی کارتی پورتال" className="grid grid-cols-2 gap-2">
          {navCards.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`${
                  item.span2 ? "col-span-2" : ""
                } portal-3d-card relative overflow-hidden rounded-xl p-2.5 text-right flex flex-col justify-between gap-1.5 min-h-[66px] ${
                  active
                    ? "border-emerald-400/70 ring-1 ring-emerald-400/40 bg-gradient-to-br from-emerald-500/20 via-[#091A28] to-[#050C16]"
                    : "hover:border-amber-400/45"
                }`}
              >
                {item.bgImg && (
                  <img
                    src={item.bgImg}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-y-0 left-0 w-20 h-full object-cover opacity-28 studio-bg-fade pointer-events-none select-none"
                  />
                )}
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${item.glowClass} opacity-35 pointer-events-none`}
                  aria-hidden="true"
                />

                <div className="relative z-10 flex items-center justify-between gap-1 w-full">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                      active
                        ? "bg-emerald-400 text-slate-950"
                        : "bg-white/[0.08] text-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  {typeof item.count === "number" && (
                    <span className="text-[10px] font-mono font-bold text-amber-300 tabular-nums">
                      {item.count.toLocaleString("fa-IR")}
                    </span>
                  )}
                </div>

                <div className="relative z-10 min-w-0">
                  <div className="text-[11px] font-extrabold text-white truncate">
                    {item.label}
                  </div>
                  <div className="text-[9px] text-slate-400 truncate">
                    {item.sublabel}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Active Voice Profile Card with Seamless Faded Portrait */}
      <div className="pt-3 mt-3 border-t border-white/10">
        <div className="portal-3d-card rounded-xl overflow-hidden relative p-3 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-[#050A12]">
              <img
                src={activeProfile?.avatarDataUrl || MILAD_PORTRAIT_URL}
                alt={activeProfile?.name || "میلاد سعادت"}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover portrait-box-fade"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-emerald-300">پروفایل فعال</div>
              <div className="text-xs font-extrabold text-white truncate">
                {activeProfile ? activeProfile.name : "هسته پایه استودیو"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo("recorder")}
            className="w-full h-8 rounded-lg bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-slate-200 hover:bg-emerald-500/15 hover:text-white transition-colors"
          >
            {activeProfile ? "مدیریت صدا و رفرنس آواز" : "ساخت کلون صدای میلاد"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen portal-bg text-slate-100 flex ${fontScaleClass}`}>
      {/* Collapsible Floating Milad Glass Dock (68px slim rail <-> 304px launcher) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-3 h-[calc(100vh-24px)] mr-3 z-40 transition-all duration-300 ${
          desktopSidebarOpen ? "w-[304px]" : "w-[68px]"
        }`}
      >
        <div
          className={`h-full overflow-hidden flex flex-col ${
            desktopSidebarOpen
              ? "glass-dock-shell rounded-3xl"
              : "curved-edge-dock rounded-[34px]"
          }`}
        >
          {desktopSidebarOpen ? (
            <SidebarContent />
          ) : (
            <div className="flex flex-col items-center justify-between h-full py-3.5 px-2 gap-2">
              <div className="flex flex-col items-center gap-2.5 w-full">
                <button
                  type="button"
                  onClick={() => setDesktopSidebarOpen(true)}
                  title="باز کردن منوی کامل پورتال"
                  className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-400/45 flex items-center justify-center text-emerald-300 hover:bg-emerald-500/25 shadow-[0_0_16px_rgba(16,185,129,0.28)] transition-all"
                >
                  <PanelRightOpen className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo("hub")}
                  title="پورتال مرکزی میلاد"
                  className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-amber-400/50 shadow-[0_0_16px_rgba(245,158,11,0.3)] hover:scale-105 transition-transform"
                >
                  <img
                    src={MILAD_LOGO_URL}
                    alt="میلاد"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="w-7 h-px bg-white/12 my-0.5" />

                <nav className="flex flex-col items-center gap-2 overflow-y-auto max-h-[calc(100vh-260px)] py-0.5">
                  {navCards.slice(0, 10).map((item, idx) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const ringPalette = [
                      "#10b981",
                      "#a3e635",
                      "#38bdf8",
                      "#f59e0b",
                      "#fb7185",
                    ];
                    const ringColor = ringPalette[idx % ringPalette.length];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        title={item.label}
                        className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all ${
                          active
                            ? "text-white scale-105"
                            : "text-slate-300 hover:text-white hover:bg-white/[0.08]"
                        }`}
                        style={
                          active
                            ? {
                                background: "rgba(16,185,129,0.16)",
                                boxShadow: `0 0 0 2px ${ringColor}, 0 0 18px ${ringColor}66`,
                              }
                            : {
                                boxShadow: `0 0 0 1.5px rgba(255,255,255,0.12)`,
                              }
                        }
                      >
                        <Icon className="w-[18px] h-[18px]" />
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Floating Sara Quick Drawer Trigger */}
              <button
                type="button"
                onClick={() => setSaraDrawerOpen((v) => !v)}
                title="گفتگوی فوری با سارا"
                className="relative w-12 h-12 rounded-full overflow-hidden ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.52)] hover:scale-105 transition-transform shrink-0"
              >
                <img
                  src={saraMemory.activeAvatarUrl}
                  alt="سارا"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[304px] max-w-[88vw] h-full bg-[#050B14] border-l border-white/15">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="بستن منو"
              className="absolute top-3.5 left-3.5 z-20 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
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
        <header className="sticky top-0 z-30 h-16 border-b border-white/10 bg-[#050A12]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="باز کردن منوی کارتی"
              className="lg:hidden p-2 rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo("hub")}
              className="flex items-center gap-2 shrink-0"
              aria-label="بازگشت به پورتال مرکزی میلاد"
            >
              <img
                src={MILAD_LOGO_URL}
                alt="لوگوی میلاد سعادت"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover shadow-[0_0_16px_rgba(245,158,11,0.35)]"
              />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => navigateTo("dashboard")}
                className="text-amber-300/90 hover:text-amber-200 font-extrabold transition-colors hidden sm:inline whitespace-nowrap"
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
          <div ref={searchBoxRef} className="relative flex-1 max-w-sm hidden md:block">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="جستجو در پروژه‌ها، صداها، تگ‌ها..."
              className="w-full h-9 pr-10 pl-4 rounded-xl bg-[#0A1320] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
            />

            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute top-11 inset-x-0 rounded-xl bg-[#091322] border border-white/15 shadow-2xl p-2 space-y-2 z-50">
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

          {/* Left Zone: Persian Date/Clock + Cloud Sync + Google Drive + New Project CTA */}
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
              onClick={() => void handleBidirectionalSync()}
              disabled={isSyncingCloud}
              title="همگام‌سازی ابری پروژه‌ها و صداها روی تمام دستگاه‌ها"
              className={`h-9 px-3 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                driveToken
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  : "border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              {isSyncingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="hidden sm:inline">همگام‌سازی ابری</span>
            </button>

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
              className="h-9 px-3.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-[0_6px_16px_rgba(245,158,11,0.28)]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>پروژهٔ جدید</span>
            </button>
          </div>
        </header>

        {cloudNotice && (
          <div
            role="status"
            className="bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-2 text-xs text-emerald-200 flex items-center justify-center gap-2"
          >
            <Cloud className="w-4 h-4 text-emerald-300" />
            <span>{cloudNotice}</span>
          </div>
        )}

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
        <main className="flex-1 w-full max-w-[1460px] mx-auto px-4 sm:px-6 py-5">
          {!isLoaded ? (
            <div className="portal-3d-card rounded-2xl p-10 text-center text-sm text-slate-400">
              در حال آماده‌سازی پورتال استودیوی صدای میلاد...
            </div>
          ) : (
            <>
              {activeTab === "hub" && (
                <PortalEntryHub
                  agents={agents}
                  projects={projects}
                  tasks={taskCards}
                  financeEntries={financeEntries}
                  persianDate={persianDate}
                  persianTime={persianTime}
                  saraAvatarUrl={saraMemory.activeAvatarUrl}
                  onNavigate={navigateTo}
                  onOpenSaraDrawer={() => setSaraDrawerOpen(true)}
                  onSelectAgentId={(id) => setSelectedAgentId(id)}
                />
              )}

              {activeTab === "exec_dashboard" && (
                <ExecutiveDashboardPanel
                  projects={projects}
                  tasks={taskCards}
                  agents={agents}
                  financeEntries={financeEntries}
                  onOpenProject={handleContinueProject}
                  onUpdateProjectProgress={(id, prog) =>
                    void handleUpdateProjectProgressQuick(id, prog)
                  }
                  onSeedPortfolioProjects={(samples) =>
                    void handleSeedPortfolioProjects(samples)
                  }
                  onNavigate={navigateTo}
                />
              )}

              {activeTab === "task_board" && (
                <SpatialTaskBoardPanel
                  cards={taskCards}
                  agents={agents}
                  projects={projects}
                  onSaveCard={(card) => void handleSaveTaskCard(card)}
                  onDeleteCard={(id) => void handleDeleteTaskCard(id)}
                  onSendToSara={(prompt) => {
                    setPendingSaraPrompt(prompt);
                    setSaraDrawerOpen(true);
                  }}
                />
              )}

              {activeTab === "agents_hub" && (
                <AgentsHubPanel
                  agents={agents}
                  tasks={taskCards}
                  projects={projects}
                  initialAgentId={selectedAgentId}
                  onSaveAgent={(agent) => void handleSaveAgent(agent)}
                  onSaveTask={(card) => void handleSaveTaskCard(card)}
                  onOpenSaraDrawer={() => setSaraDrawerOpen(true)}
                />
              )}

              {activeTab === "finance" && (
                <FinanceLedgerPanel
                  entries={financeEntries}
                  onSaveEntry={(entry) => void handleSaveFinanceEntry(entry)}
                  onDeleteEntry={(id) => void handleDeleteFinanceEntry(id)}
                />
              )}

              {activeTab === "smart_video" && (
                <SmartVideoStudioPanel
                  smartVideos={smartVideos}
                  onSaveSmartVideo={(vid) => void handleSaveSmartVideo(vid)}
                  onSaveVideoToGallery={handleClipGenerated}
                  onOpenGallery={() => navigateTo("archive")}
                />
              )}

              {activeTab === "sara" && (
                <SaraAssistantPanel
                  mode="tab"
                  messages={saraMessages}
                  memory={saraMemory}
                  agents={agents}
                  projects={projects}
                  tasks={taskCards}
                  financeEntries={financeEntries}
                  pendingPrompt={pendingSaraPrompt}
                  onPendingPromptConsumed={() => setPendingSaraPrompt(null)}
                  onAddMessage={(msg) => void handleAddSaraMessage(msg)}
                  onClearMessages={() => void handleClearSaraMessages()}
                  onSaveMemory={handleSaveSaraMemory}
                  onExecuteActions={handleSaraExecuteActions}
                />
              )}

              {activeTab === "hub" && (
                <PortalEntryHub
                  agents={agents}
                  projects={projects}
                  tasks={taskCards}
                  financeEntries={financeEntries}
                  persianDate={persianDate}
                  persianTime={persianTime}
                  saraAvatarUrl={saraMemory.activeAvatarUrl}
                  onNavigate={navigateTo}
                  onOpenSaraDrawer={() => setSaraDrawerOpen(true)}
                  onSelectAgentId={(id) => setSelectedAgentId(id)}
                />
              )}

              {activeTab === "exec_dashboard" && (
                <ExecutiveDashboardPanel
                  projects={projects}
                  tasks={taskCards}
                  agents={agents}
                  financeEntries={financeEntries}
                  onOpenProject={handleContinueProject}
                  onUpdateProjectProgress={(id, prog) =>
                    void handleUpdateProjectProgressQuick(id, prog)
                  }
                  onSeedPortfolioProjects={(samples) =>
                    void handleSeedPortfolioProjects(samples)
                  }
                  onNavigate={navigateTo}
                />
              )}

              {activeTab === "task_board" && (
                <SpatialTaskBoardPanel
                  cards={taskCards}
                  agents={agents}
                  projects={projects}
                  onSaveCard={(card) => void handleSaveTaskCard(card)}
                  onDeleteCard={(id) => void handleDeleteTaskCard(id)}
                  onSendToSara={(prompt) => {
                    setPendingSaraPrompt(prompt);
                    setSaraDrawerOpen(true);
                  }}
                />
              )}

              {activeTab === "agents_hub" && (
                <AgentsHubPanel
                  agents={agents}
                  tasks={taskCards}
                  projects={projects}
                  initialAgentId={selectedAgentId}
                  onSaveAgent={(agent) => void handleSaveAgent(agent)}
                  onSaveTask={(card) => void handleSaveTaskCard(card)}
                  onOpenSaraDrawer={() => setSaraDrawerOpen(true)}
                />
              )}

              {activeTab === "finance" && (
                <FinanceLedgerPanel
                  entries={financeEntries}
                  onSaveEntry={(entry) => void handleSaveFinanceEntry(entry)}
                  onDeleteEntry={(id) => void handleDeleteFinanceEntry(id)}
                />
              )}

              {activeTab === "smart_video" && (
                <SmartVideoStudioPanel
                  smartVideos={smartVideos}
                  onSaveSmartVideo={(vid) => void handleSaveSmartVideo(vid)}
                  onSaveVideoToGallery={handleClipGenerated}
                  onOpenGallery={() => navigateTo("archive")}
                />
              )}

              {activeTab === "sara" && (
                <SaraAssistantPanel
                  mode="tab"
                  messages={saraMessages}
                  memory={saraMemory}
                  agents={agents}
                  projects={projects}
                  tasks={taskCards}
                  financeEntries={financeEntries}
                  pendingPrompt={pendingSaraPrompt}
                  onPendingPromptConsumed={() => setPendingSaraPrompt(null)}
                  onAddMessage={(msg) => void handleAddSaraMessage(msg)}
                  onClearMessages={() => void handleClearSaraMessages()}
                  onSaveMemory={handleSaveSaraMemory}
                  onExecuteActions={handleSaraExecuteActions}
                />
              )}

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
                  projects={projects}
                  clips={clips}
                  profiles={profiles}
                  sunoMcpUrl={settings.sunoMcpUrl}
                  onSelectProject={(id) => setActiveProjectId(id)}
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
                  clips={clips}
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
                  driveConnected={Boolean(driveToken)}
                  isSyncingCloud={isSyncingCloud}
                  lastCloudSyncAt={settings.lastCloudSyncAt}
                  onCloudPush={handleCloudPush}
                  onCloudPull={() => handleCloudPull(false)}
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
                  isSyncingCloud={isSyncingCloud}
                  onCloudPush={handleCloudPush}
                  onCloudPull={() => handleCloudPull(false)}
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
          <div className="max-w-[1460px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>پورتال صدای میلاد سعادت · MiladSuno، کلون آواز، مسترینگ استم و Hardsub</span>
            <span>فایل‌ها و پروفایل‌ها به‌صورت محلی و همگام‌سازی ابری گوگل درایو ذخیره می‌شوند.</span>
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
      {/* Floating Half-Screen Glass Sara Drawer (accessible from any tab) */}
      {saraDrawerOpen && activeTab !== "sara" && (
        <div className="fixed bottom-4 left-4 z-50 w-[92vw] sm:w-[460px] h-[72vh] max-h-[680px] glass-dock-shell rounded-3xl overflow-hidden shadow-[0_28px_60px_rgba(0,0,0,0.9)]">
          <SaraAssistantPanel
            mode="drawer"
            messages={saraMessages}
            memory={saraMemory}
            agents={agents}
            projects={projects}
            tasks={taskCards}
            financeEntries={financeEntries}
            pendingPrompt={pendingSaraPrompt}
            onPendingPromptConsumed={() => setPendingSaraPrompt(null)}
            onAddMessage={(msg) => void handleAddSaraMessage(msg)}
            onClearMessages={() => void handleClearSaraMessages()}
            onSaveMemory={handleSaveSaraMemory}
            onExecuteActions={handleSaraExecuteActions}
            onCloseDrawer={() => setSaraDrawerOpen(false)}
          />
        </div>
      )}

      {/* Mobile Floating Sara Avatar Button */}
      {!saraDrawerOpen && activeTab !== "sara" && (
        <button
          type="button"
          onClick={() => setSaraDrawerOpen(true)}
          title="گفتگوی فوری با سارا"
          className="fixed bottom-5 left-5 z-40 lg:hidden w-14 h-14 rounded-full overflow-hidden ring-2 ring-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.5)]"
        >
          <img
            src={saraMemory.activeAvatarUrl}
            alt="سارا"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </button>
      )}
    </div>
  );
}
