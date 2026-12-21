import type { GeneratedAudioClip, VoiceProfile } from "../types/voice.ts";
import type {
  AgentProfile,
  AppSettings,
  FinanceEntry,
  NotebookMediaItem,
  SaraChatMessage,
  SaraMemoryProfile,
  SmartVideoProject,
  StudioProject,
  TaskBoardCard,
} from "../types/project.ts";
import { DEFAULT_AGENTS_ROSTER, DEFAULT_SARA_MEMORY } from "../data/agents.ts";

const DB_NAME = "avasaz_studio_db";
const DB_VERSION = 3;
const STORE_PROFILES = "profiles";
const STORE_CLIPS = "clips";
const STORE_PROJECTS = "projects";
const STORE_NOTEBOOK = "notebook_assets";
const STORE_AGENTS = "agents_meta";
const STORE_TASKS = "task_cards";
const STORE_FINANCE = "finance_entries";
const STORE_SMART_VIDEOS = "smart_videos";
const STORE_SARA_MESSAGES = "sara_messages";

const LS_PROFILES_KEY = "avasaz_profiles_fallback_v1";
const LS_PROJECTS_KEY = "avasaz_projects_fallback_v1";
const LS_NOTEBOOK_KEY = "avasaz_notebook_fallback_v1";
const LS_SETTINGS_KEY = "avasaz_settings_v1";
const LS_SARA_MEMORY_KEY = "avasaz_sara_memory_v1";
const LS_AGENTS_KEY = "avasaz_agents_v1";
const LS_TASKS_KEY = "avasaz_tasks_v1";
const LS_FINANCE_KEY = "avasaz_finance_v1";
const LS_SMART_VIDEOS_KEY = "avasaz_smart_videos_v1";
const LS_SARA_MESSAGES_KEY = "avasaz_sara_messages_v1";

export const DEFAULT_APP_SETTINGS: AppSettings = {
  persianFontScale: "standard",
  defaultExportFormat: "wav",
  defaultExportQuality: "studio_48k",
  consentConfirmedByMilad: true,
  consentNoteFa:
    "تأیید می‌کنم که کلون صدا، بازتنظیم و تولید نمونه صوتی فقط با اجازه رسمی صاحب صدا انجام می‌شود.",
  sunoMcpUrl: "",
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const stores = [
        STORE_PROFILES,
        STORE_CLIPS,
        STORE_PROJECTS,
        STORE_NOTEBOOK,
        STORE_AGENTS,
        STORE_TASKS,
        STORE_FINANCE,
        STORE_SMART_VIDEOS,
        STORE_SARA_MESSAGES,
      ];
      for (const name of stores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id" });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("IndexedDB open failed"));
  });
}

async function idbGetAll<T>(storeName: string, lsFallbackKey?: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    if (!lsFallbackKey) return [];
    try {
      const raw = localStorage.getItem(lsFallbackKey);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
}

async function idbPut<T extends { id: string }>(
  storeName: string,
  item: T,
  lsFallbackKey?: string
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    if (!lsFallbackKey) return;
    try {
      const current = await idbGetAll<T>(storeName, lsFallbackKey);
      const next = [item, ...current.filter((p) => p.id !== item.id)];
      localStorage.setItem(lsFallbackKey, JSON.stringify(next));
    } catch {
      // Ignore quota issues
    }
  }
}

async function idbDelete<T extends { id: string }>(
  storeName: string,
  id: string,
  lsFallbackKey?: string
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    if (!lsFallbackKey) return;
    try {
      const current = await idbGetAll<T>(storeName, lsFallbackKey);
      localStorage.setItem(
        lsFallbackKey,
        JSON.stringify(current.filter((p) => p.id !== id))
      );
    } catch {
      // Ignore
    }
  }
}

export async function loadProfiles(): Promise<VoiceProfile[]> {
  const list = await idbGetAll<VoiceProfile>(STORE_PROFILES, LS_PROFILES_KEY);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
export const saveProfile = (profile: VoiceProfile) =>
  idbPut(STORE_PROFILES, profile, LS_PROFILES_KEY);
export const removeProfile = (id: string) =>
  idbDelete<VoiceProfile>(STORE_PROFILES, id, LS_PROFILES_KEY);

export async function loadClips(): Promise<GeneratedAudioClip[]> {
  const list = await idbGetAll<GeneratedAudioClip>(STORE_CLIPS);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
export const saveClip = (clip: GeneratedAudioClip) => idbPut(STORE_CLIPS, clip);
export const removeClip = (id: string) => idbDelete<GeneratedAudioClip>(STORE_CLIPS, id);

export async function loadProjects(): Promise<StudioProject[]> {
  const list = await idbGetAll<StudioProject>(STORE_PROJECTS, LS_PROJECTS_KEY);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}
export const saveProject = (project: StudioProject) =>
  idbPut(STORE_PROJECTS, project, LS_PROJECTS_KEY);
export const removeProject = (id: string) =>
  idbDelete<StudioProject>(STORE_PROJECTS, id, LS_PROJECTS_KEY);

export async function loadNotebookItems(): Promise<NotebookMediaItem[]> {
  const list = await idbGetAll<NotebookMediaItem>(STORE_NOTEBOOK, LS_NOTEBOOK_KEY);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
export const saveNotebookItem = (item: NotebookMediaItem) =>
  idbPut(STORE_NOTEBOOK, item, LS_NOTEBOOK_KEY);
export const removeNotebookItem = (id: string) =>
  idbDelete<NotebookMediaItem>(STORE_NOTEBOOK, id, LS_NOTEBOOK_KEY);

export async function loadAgents(): Promise<AgentProfile[]> {
  const stored = await idbGetAll<AgentProfile>(STORE_AGENTS, LS_AGENTS_KEY);
  if (stored.length === 0) return DEFAULT_AGENTS_ROSTER;
  // Merge saved overrides (custom avatars, bridge URLs) over default roster so new fields always exist
  const map = new Map(stored.map((a) => [a.id, a]));
  return DEFAULT_AGENTS_ROSTER.map((def) => {
    const ov = map.get(def.id);
    if (!ov) return def;
    return {
      ...def,
      avatarUrl: ov.avatarUrl || def.avatarUrl,
      optionalBridgeUrl: ov.optionalBridgeUrl ?? def.optionalBridgeUrl,
      systemPersonaFa: ov.systemPersonaFa || def.systemPersonaFa,
    };
  });
}
export const saveAgent = (agent: AgentProfile) =>
  idbPut(STORE_AGENTS, agent, LS_AGENTS_KEY);

export async function loadTaskCards(): Promise<TaskBoardCard[]> {
  const list = await idbGetAll<TaskBoardCard>(STORE_TASKS, LS_TASKS_KEY);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}
export const saveTaskCard = (card: TaskBoardCard) =>
  idbPut(STORE_TASKS, card, LS_TASKS_KEY);
export const removeTaskCard = (id: string) =>
  idbDelete<TaskBoardCard>(STORE_TASKS, id, LS_TASKS_KEY);

export async function loadFinanceEntries(): Promise<FinanceEntry[]> {
  const list = await idbGetAll<FinanceEntry>(STORE_FINANCE, LS_FINANCE_KEY);
  return list.sort((a, b) => b.dateIso.localeCompare(a.dateIso) || b.createdAt - a.createdAt);
}
export const saveFinanceEntry = (entry: FinanceEntry) =>
  idbPut(STORE_FINANCE, entry, LS_FINANCE_KEY);
export const removeFinanceEntry = (id: string) =>
  idbDelete<FinanceEntry>(STORE_FINANCE, id, LS_FINANCE_KEY);

export async function loadSmartVideos(): Promise<SmartVideoProject[]> {
  const list = await idbGetAll<SmartVideoProject>(STORE_SMART_VIDEOS, LS_SMART_VIDEOS_KEY);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}
export const saveSmartVideo = (video: SmartVideoProject) =>
  idbPut(STORE_SMART_VIDEOS, video, LS_SMART_VIDEOS_KEY);
export const removeSmartVideo = (id: string) =>
  idbDelete<SmartVideoProject>(STORE_SMART_VIDEOS, id, LS_SMART_VIDEOS_KEY);

export async function loadSaraMessages(): Promise<SaraChatMessage[]> {
  const list = await idbGetAll<SaraChatMessage>(STORE_SARA_MESSAGES, LS_SARA_MESSAGES_KEY);
  return list.sort((a, b) => a.createdAt - b.createdAt);
}
export const saveSaraMessage = (msg: SaraChatMessage) =>
  idbPut(STORE_SARA_MESSAGES, msg, LS_SARA_MESSAGES_KEY);
export const clearSaraMessages = async (): Promise<void> => {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SARA_MESSAGES, "readwrite");
      tx.objectStore(STORE_SARA_MESSAGES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  localStorage.removeItem(LS_SARA_MESSAGES_KEY);
};

export function loadSaraMemory(): SaraMemoryProfile {
  try {
    const raw = localStorage.getItem(LS_SARA_MEMORY_KEY);
    if (!raw) return DEFAULT_SARA_MEMORY;
    return {
      ...DEFAULT_SARA_MEMORY,
      ...(JSON.parse(raw) as Partial<SaraMemoryProfile>),
    };
  } catch {
    return DEFAULT_SARA_MEMORY;
  }
}

export function saveSaraMemory(memory: SaraMemoryProfile): void {
  try {
    localStorage.setItem(LS_SARA_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // ignore
  }
}

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    return { ...DEFAULT_APP_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export async function clearAllStudioData(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const storeNames = [
        STORE_PROFILES,
        STORE_CLIPS,
        STORE_PROJECTS,
        STORE_NOTEBOOK,
        STORE_AGENTS,
        STORE_TASKS,
        STORE_FINANCE,
        STORE_SMART_VIDEOS,
        STORE_SARA_MESSAGES,
      ];
      const tx = db.transaction(storeNames, "readwrite");
      for (const s of storeNames) {
        tx.objectStore(s).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
  [
    LS_PROFILES_KEY,
    LS_PROJECTS_KEY,
    LS_NOTEBOOK_KEY,
    LS_AGENTS_KEY,
    LS_TASKS_KEY,
    LS_FINANCE_KEY,
    LS_SMART_VIDEOS_KEY,
    LS_SARA_MESSAGES_KEY,
  ].forEach((k) => localStorage.removeItem(k));
}
