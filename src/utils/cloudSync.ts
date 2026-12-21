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
import type { VoiceProfile } from "../types/voice.ts";

const CLOUD_FOLDER_NAME = "MiladSuno_CloudSync";
const CLOUD_STATE_FILENAME = "miladsuno_studio_cloud_v1.json";

export interface CloudSyncSnapshot {
  version: 1 | 2;
  syncedAt: number;
  deviceLabel: string;
  projects: StudioProject[];
  profiles: VoiceProfile[];
  notebookItems: NotebookMediaItem[];
  settings?: Partial<AppSettings>;
  taskCards?: TaskBoardCard[];
  financeEntries?: FinanceEntry[];
  agents?: AgentProfile[];
  smartVideos?: SmartVideoProject[];
  saraMessages?: SaraChatMessage[];
  saraMemory?: SaraMemoryProfile;
}

async function ensureCloudSyncFolder(token: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${CLOUD_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!searchRes.ok) {
    throw new Error("دسترسی به پوشه همگام‌سازی ابری در گوگل درایو با خطا مواجه شد.");
  }
  const searchData = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: CLOUD_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) {
    throw new Error("ساخت پوشه همگام‌سازی ابری ناموفق بود.");
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function findCloudSnapshotFileId(
  token: string,
  folderId: string
): Promise<string | null> {
  const query = encodeURIComponent(
    `name = '${CLOUD_STATE_FILENAME}' and '${folderId}' in parents and trashed = false`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,modifiedTime)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id || null;
}

/**
 * Strips huge binary payloads inside remote JSON so the unified cloud snapshot stays fast & reliable,
 * while preserving covers, lyrics, engineering results, storyboards, SRTs, QA reports, tasks, finance,
 * Sara's memory/chat, specialist settings, and compact media.
 */
function prepareCompactCloudProjects(projects: StudioProject[]): StudioProject[] {
  return projects.map((p) => ({
    ...p,
    cloudSyncedAt: Date.now(),
    stemLayers: undefined,
    versions: p.versions.map((v) => ({
      ...v,
      audioBase64:
        v.audioBase64 && v.audioBase64.length <= 1_200_000
          ? v.audioBase64
          : undefined,
    })),
    teaserAudioBase64:
      p.teaserAudioBase64 && p.teaserAudioBase64.length <= 900_000
        ? p.teaserAudioBase64
        : undefined,
  }));
}

function prepareCompactTaskCards(cards: TaskBoardCard[]): TaskBoardCard[] {
  return cards.map((card) => ({
    ...card,
    // Keep image data URLs up to ~700KB; strip oversized video blobs in JSON snapshot
    mediaDataUrl:
      card.mediaDataUrl && card.mediaDataUrl.length <= 750_000
        ? card.mediaDataUrl
        : undefined,
  }));
}

function prepareCompactSmartVideos(
  videos: SmartVideoProject[]
): SmartVideoProject[] {
  return videos.map((v) => ({
    ...v,
    sourceAudioBase64:
      v.sourceAudioBase64 && v.sourceAudioBase64.length <= 900_000
        ? v.sourceAudioBase64
        : undefined,
    mixedAudioBase64:
      v.mixedAudioBase64 && v.mixedAudioBase64.length <= 900_000
        ? v.mixedAudioBase64
        : undefined,
    frames: v.frames.map((f) => ({
      ...f,
      imageDataUrl:
        f.imageDataUrl && f.imageDataUrl.length <= 650_000
          ? f.imageDataUrl
          : undefined,
    })),
  }));
}

function prepareCompactAgents(agents: AgentProfile[]): AgentProfile[] {
  return agents.map((a) => ({
    ...a,
    // Keep custom uploaded avatars if compact; Vite bundled URLs always pass through
    avatarUrl:
      a.avatarUrl && a.avatarUrl.length <= 650_000 ? a.avatarUrl : undefined,
  }));
}

function prepareCompactSaraMessages(
  messages: SaraChatMessage[]
): SaraChatMessage[] {
  return messages.slice(-80).map((m) => ({
    ...m,
    audioBase64:
      m.audioBase64 && m.audioBase64.length <= 500_000
        ? m.audioBase64
        : undefined,
  }));
}

function prepareCompactSaraMemory(
  memory: SaraMemoryProfile
): SaraMemoryProfile {
  return {
    ...memory,
    activeAvatarUrl:
      memory.activeAvatarUrl && memory.activeAvatarUrl.length <= 650_000
        ? memory.activeAvatarUrl
        : "",
  };
}

export async function pushCloudSyncSnapshot(params: {
  token: string;
  projects: StudioProject[];
  profiles: VoiceProfile[];
  notebookItems: NotebookMediaItem[];
  settings: AppSettings;
  taskCards?: TaskBoardCard[];
  financeEntries?: FinanceEntry[];
  agents?: AgentProfile[];
  smartVideos?: SmartVideoProject[];
  saraMessages?: SaraChatMessage[];
  saraMemory?: SaraMemoryProfile;
}): Promise<{ syncedAt: number; fileId: string }> {
  const folderId = await ensureCloudSyncFolder(params.token);
  const existingId = await findCloudSnapshotFileId(params.token, folderId);

  const syncedAt = Date.now();
  const snapshot: CloudSyncSnapshot = {
    version: 2,
    syncedAt,
    deviceLabel:
      typeof navigator !== "undefined"
        ? navigator.userAgent.includes("Mobile")
          ? "موبایل میلاد"
          : "دسکتاپ میلاد"
        : "دستگاه میلاد",
    projects: prepareCompactCloudProjects(params.projects),
    profiles: params.profiles,
    notebookItems: params.notebookItems,
    settings: {
      persianFontScale: params.settings.persianFontScale,
      defaultExportFormat: params.settings.defaultExportFormat,
      defaultExportQuality: params.settings.defaultExportQuality,
      sunoMcpUrl: params.settings.sunoMcpUrl,
      cloudSyncAutoEnabled: params.settings.cloudSyncAutoEnabled,
    },
    taskCards: params.taskCards
      ? prepareCompactTaskCards(params.taskCards)
      : undefined,
    financeEntries: params.financeEntries,
    agents: params.agents ? prepareCompactAgents(params.agents) : undefined,
    smartVideos: params.smartVideos
      ? prepareCompactSmartVideos(params.smartVideos)
      : undefined,
    saraMessages: params.saraMessages
      ? prepareCompactSaraMessages(params.saraMessages)
      : undefined,
    saraMemory: params.saraMemory
      ? prepareCompactSaraMemory(params.saraMemory)
      : undefined,
  };

  const boundary = "miladsuno_cloud_sync_boundary";
  const metadata = existingId
    ? { name: CLOUD_STATE_FILENAME, mimeType: "application/json" }
    : {
        name: CLOUD_STATE_FILENAME,
        mimeType: "application/json",
        parents: [folderId],
      };

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(snapshot),
    `--${boundary}--`,
  ].join("\r\n");

  const uploadUrl = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=id`
    : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";

  const res = await fetch(uploadUrl, {
    method: existingId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${params.token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`خطا در ارسال بکاپ ابری (${res.status}): ${errText.slice(0, 120)}`);
  }

  const uploaded = (await res.json()) as { id: string };
  return { syncedAt, fileId: uploaded.id };
}

export async function pullCloudSyncSnapshot(
  token: string
): Promise<CloudSyncSnapshot | null> {
  const folderId = await ensureCloudSyncFolder(token);
  const fileId = await findCloudSnapshotFileId(token, folderId);
  if (!fileId) return null;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    throw new Error("خطا در دریافت داده‌های ابری از گوگل درایو.");
  }
  const data = (await res.json()) as CloudSyncSnapshot;
  if (!data || !Array.isArray(data.projects)) return null;
  return data;
}

export function mergeCloudWithLocal<
  T extends { id: string; updatedAt?: number; createdAt: number },
>(localItems: T[], remoteItems: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (!existing) {
      map.set(remote.id, remote);
    } else {
      const remoteTs = remote.updatedAt ?? remote.createdAt;
      const localTs = existing.updatedAt ?? existing.createdAt;
      if (remoteTs >= localTs) {
        // Preserve local high-bitrate audio/stem/media payloads if remote stripped them
        const merged = { ...remote } as Record<string, unknown>;
        const prev = existing as Record<string, unknown>;
        if (!merged.stemLayers && prev.stemLayers) {
          merged.stemLayers = prev.stemLayers;
        }
        if (!merged.mediaDataUrl && prev.mediaDataUrl) {
          merged.mediaDataUrl = prev.mediaDataUrl;
        }
        if (!merged.sourceAudioBase64 && prev.sourceAudioBase64) {
          merged.sourceAudioBase64 = prev.sourceAudioBase64;
        }
        if (!merged.mixedAudioBase64 && prev.mixedAudioBase64) {
          merged.mixedAudioBase64 = prev.mixedAudioBase64;
        }
        if (!merged.audioBase64 && prev.audioBase64) {
          merged.audioBase64 = prev.audioBase64;
        }
        if (Array.isArray(merged.frames) && Array.isArray(prev.frames)) {
          merged.frames = (merged.frames as Array<Record<string, unknown>>).map(
            (frame, idx) => {
              const prevFrame = (prev.frames as Array<Record<string, unknown>>)[idx];
              if (!frame.imageDataUrl && prevFrame?.imageDataUrl) {
                return { ...frame, imageDataUrl: prevFrame.imageDataUrl };
              }
              return frame;
            }
          );
        }
        map.set(remote.id, merged as T);
      }
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt)
  );
}

export function mergeAgentsWithLocal(
  localAgents: AgentProfile[],
  remoteAgents: AgentProfile[]
): AgentProfile[] {
  const remoteMap = new Map(remoteAgents.map((a) => [a.id, a]));
  return localAgents.map((local) => {
    const remote = remoteMap.get(local.id);
    if (!remote) return local;
    return {
      ...local,
      avatarUrl: remote.avatarUrl || local.avatarUrl,
      optionalBridgeUrl: remote.optionalBridgeUrl ?? local.optionalBridgeUrl,
      systemPersonaFa: remote.systemPersonaFa || local.systemPersonaFa,
    };
  });
}

export function mergeSaraMemoryWithLocal(
  local: SaraMemoryProfile,
  remote?: SaraMemoryProfile
): SaraMemoryProfile {
  if (!remote) return local;
  if ((remote.updatedAt || 0) >= (local.updatedAt || 0)) {
    return {
      ...local,
      ...remote,
      activeAvatarUrl: remote.activeAvatarUrl || local.activeAvatarUrl,
    };
  }
  return local;
}
