import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const GOOGLE_DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.activity",
  "https://www.googleapis.com/auth/drive.activity.readonly",
  "https://www.googleapis.com/auth/drive.appdata",
  "https://www.googleapis.com/auth/drive.apps.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.install",
  "https://www.googleapis.com/auth/drive.meet.readonly",
  "https://www.googleapis.com/auth/drive.metadata",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
  "https://www.googleapis.com/auth/drive.photos.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.scripts",
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => {
  provider.addScope(scope);
});

let isSigningIn = false;
// In-memory token cache only (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
  webViewLink?: string;
  iconLink?: string;
}

export class DriveUnauthorizedError extends Error {
  constructor(message = "نشست گوگل درایو منقضی شده است. لطفاً دوباره وارد شوید.") {
    super(message);
    this.name = "DriveUnauthorizedError";
  }
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleDriveSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("توکن دسترسی گوگل درایو دریافت نشد.");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleDriveSignOut(): Promise<void> {
  await signOut(auth);
  cachedAccessToken = null;
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export function isDriveFolder(item: DriveItem): boolean {
  return item.mimeType === "application/vnd.google-apps.folder";
}

export function isDriveAudioFile(item: DriveItem): boolean {
  return (
    item.mimeType.startsWith("audio/") ||
    /\.(mp3|wav|m4a|ogg|webm|flac|aac)$/i.test(item.name)
  );
}

export function isDriveTextOrDocFile(item: DriveItem): boolean {
  return (
    item.mimeType === "application/vnd.google-apps.document" ||
    item.mimeType.startsWith("text/") ||
    item.mimeType === "application/json" ||
    /\.(txt|md|srt|json)$/i.test(item.name)
  );
}

async function driveFetch(
  url: string,
  token: string,
  init?: RequestInit
): Promise<globalThis.Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveUnauthorizedError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `خطا در ارتباط با گوگل درایو (${res.status})${errText ? `: ${errText.slice(0, 140)}` : ""}`
    );
  }
  return res;
}

export async function listDriveItems(params: {
  token: string;
  folderId?: string | null;
  searchQuery?: string;
  onlyFolders?: boolean;
  pageSize?: number;
}): Promise<DriveItem[]> {
  const qParts: string[] = ["trashed = false"];

  if (params.onlyFolders) {
    qParts.push("mimeType = 'application/vnd.google-apps.folder'");
  }

  if (params.folderId) {
    const safeId = params.folderId.replace(/'/g, "\\'");
    qParts.push(`'${safeId}' in parents`);
  } else if (!params.searchQuery?.trim() && !params.onlyFolders) {
    qParts.push("'root' in parents");
  }

  if (params.searchQuery?.trim()) {
    const safeTerm = params.searchQuery.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${safeTerm}'`);
  }

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", qParts.join(" and "));
  url.searchParams.set("pageSize", String(params.pageSize ?? 50));
  url.searchParams.set("orderBy", "folder,modifiedTime desc");
  url.searchParams.set(
    "fields",
    "files(id,name,mimeType,modifiedTime,size,parents,webViewLink,iconLink)"
  );

  const res = await driveFetch(url.toString(), params.token);
  const data = (await res.json()) as { files?: DriveItem[] };
  return data.files || [];
}

export async function findCommandReferenceFolders(
  token: string
): Promise<DriveItem[]> {
  const keywords = [
    "کامند",
    "نمونه",
    "رفرنس",
    "Command",
    "Sample",
    "Reference",
    "Milad",
    "Voice",
    "Audio",
  ];
  const nameClauses = keywords
    .map((kw) => `name contains '${kw}'`)
    .join(" or ");
  const q = `trashed = false and mimeType = 'application/vnd.google-apps.folder' and (${nameClauses})`;

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", q);
  url.searchParams.set("pageSize", "24");
  url.searchParams.set("orderBy", "modifiedTime desc");
  url.searchParams.set(
    "fields",
    "files(id,name,mimeType,modifiedTime,parents,webViewLink)"
  );

  const res = await driveFetch(url.toString(), token);
  const data = (await res.json()) as { files?: DriveItem[] };
  return data.files || [];
}

export async function downloadDriveFileBlob(
  token: string,
  fileId: string
): Promise<Blob> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    token
  );
  return await res.blob();
}

export async function downloadDriveFileText(
  token: string,
  fileId: string,
  mimeType: string
): Promise<string> {
  const isGoogleDoc = mimeType === "application/vnd.google-apps.document";
  const endpoint = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

  const res = await driveFetch(endpoint, token);
  return await res.text();
}

export async function createDriveFolder(params: {
  token: string;
  name: string;
  parentId?: string | null;
}): Promise<DriveItem> {
  const metadata: {
    name: string;
    mimeType: string;
    parents?: string[];
  } = {
    name: params.name.trim(),
    mimeType: "application/vnd.google-apps.folder",
  };
  if (params.parentId) {
    metadata.parents = [params.parentId];
  }

  const res = await driveFetch("https://www.googleapis.com/drive/v3/files", params.token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(metadata),
  });
  return (await res.json()) as DriveItem;
}

export async function uploadAudioToDrive(params: {
  token: string;
  blob: Blob;
  filename: string;
  folderId?: string | null;
}): Promise<DriveItem> {
  const metadata: {
    name: string;
    mimeType: string;
    parents?: string[];
  } = {
    name: params.filename,
    mimeType: params.blob.type || "audio/wav",
  };
  if (params.folderId) {
    metadata.parents = [params.folderId];
  }

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json" })
  );
  form.append("file", params.blob, params.filename);

  const res = await driveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink",
    params.token,
    {
      method: "POST",
      body: form,
    }
  );
  return (await res.json()) as DriveItem;
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    token,
    { method: "DELETE" }
  );
}
