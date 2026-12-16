import type { GeneratedAudioClip, VoiceProfile } from "../types/voice.ts";
import type {
  AppSettings,
  NotebookMediaItem,
  StudioProject,
} from "../types/project.ts";

const DB_NAME = "avasaz_studio_db";
const DB_VERSION = 2;
const STORE_PROFILES = "profiles";
const STORE_CLIPS = "clips";
const STORE_PROJECTS = "projects";
const STORE_NOTEBOOK = "notebook_assets";

const LS_PROFILES_KEY = "avasaz_profiles_fallback_v1";
const LS_PROJECTS_KEY = "avasaz_projects_fallback_v1";
const LS_NOTEBOOK_KEY = "avasaz_notebook_fallback_v1";
const LS_SETTINGS_KEY = "avasaz_settings_v1";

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
      if (!db.objectStoreNames.contains(STORE_PROFILES)) {
        db.createObjectStore(STORE_PROFILES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_CLIPS)) {
        db.createObjectStore(STORE_CLIPS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_NOTEBOOK)) {
        db.createObjectStore(STORE_NOTEBOOK, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("IndexedDB open failed"));
  });
}

export async function loadProfiles(): Promise<VoiceProfile[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROFILES, "readonly");
      const store = tx.objectStore(STORE_PROFILES);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as VoiceProfile[]) || [];
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_PROFILES_KEY);
      return raw ? (JSON.parse(raw) as VoiceProfile[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveProfile(profile: VoiceProfile): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROFILES, "readwrite");
      tx.objectStore(STORE_PROFILES).put(profile);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadProfiles();
    const next = [profile, ...current.filter((p) => p.id !== profile.id)];
    localStorage.setItem(LS_PROFILES_KEY, JSON.stringify(next));
  }
}

export async function removeProfile(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROFILES, "readwrite");
      tx.objectStore(STORE_PROFILES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadProfiles();
    localStorage.setItem(
      LS_PROFILES_KEY,
      JSON.stringify(current.filter((p) => p.id !== id))
    );
  }
}

export async function loadClips(): Promise<GeneratedAudioClip[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CLIPS, "readonly");
      const req = tx.objectStore(STORE_CLIPS).getAll();
      req.onsuccess = () => {
        const list = (req.result as GeneratedAudioClip[]) || [];
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveClip(clip: GeneratedAudioClip): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CLIPS, "readwrite");
      tx.objectStore(STORE_CLIPS).put(clip);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Skip persistent clip storage if IndexedDB is blocked
  }
}

export async function removeClip(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CLIPS, "readwrite");
      tx.objectStore(STORE_CLIPS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function loadProjects(): Promise<StudioProject[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => {
        const list = (req.result as StudioProject[]) || [];
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_PROJECTS_KEY);
      return raw ? (JSON.parse(raw) as StudioProject[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveProject(project: StudioProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadProjects();
    const next = [project, ...current.filter((p) => p.id !== project.id)];
    localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(next));
  }
}

export async function removeProject(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadProjects();
    localStorage.setItem(
      LS_PROJECTS_KEY,
      JSON.stringify(current.filter((p) => p.id !== id))
    );
  }
}

export async function loadNotebookItems(): Promise<NotebookMediaItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NOTEBOOK, "readonly");
      const req = tx.objectStore(STORE_NOTEBOOK).getAll();
      req.onsuccess = () => {
        const list = (req.result as NotebookMediaItem[]) || [];
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_NOTEBOOK_KEY);
      return raw ? (JSON.parse(raw) as NotebookMediaItem[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveNotebookItem(item: NotebookMediaItem): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTEBOOK, "readwrite");
      tx.objectStore(STORE_NOTEBOOK).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadNotebookItems();
    const next = [item, ...current.filter((p) => p.id !== item.id)];
    localStorage.setItem(LS_NOTEBOOK_KEY, JSON.stringify(next));
  }
}

export async function removeNotebookItem(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NOTEBOOK, "readwrite");
      tx.objectStore(STORE_NOTEBOOK).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await loadNotebookItems();
    localStorage.setItem(
      LS_NOTEBOOK_KEY,
      JSON.stringify(current.filter((p) => p.id !== id))
    );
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
      const tx = db.transaction(
        [STORE_PROFILES, STORE_CLIPS, STORE_PROJECTS, STORE_NOTEBOOK],
        "readwrite"
      );
      tx.objectStore(STORE_PROFILES).clear();
      tx.objectStore(STORE_CLIPS).clear();
      tx.objectStore(STORE_PROJECTS).clear();
      tx.objectStore(STORE_NOTEBOOK).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
  localStorage.removeItem(LS_PROFILES_KEY);
  localStorage.removeItem(LS_PROJECTS_KEY);
  localStorage.removeItem(LS_NOTEBOOK_KEY);
}
