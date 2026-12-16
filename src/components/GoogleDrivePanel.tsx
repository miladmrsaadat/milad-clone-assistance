import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  AudioLines,
  ChevronLeft,
  Folder,
  FolderPlus,
  Loader2,
  LogOut,
  Mic,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wind,
  FileText,
} from "lucide-react";
import {
  createDriveFolder,
  deleteDriveFile,
  downloadDriveFileBlob,
  downloadDriveFileText,
  DriveUnauthorizedError,
  findCommandReferenceFolders,
  isDriveAudioFile,
  isDriveFolder,
  isDriveTextOrDocFile,
  listDriveItems,
  type DriveItem,
} from "../utils/googleDrive.ts";

interface GoogleDrivePanelProps {
  user: User | null;
  token: string | null;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onTokenExpired: () => void;
  onImportAudioToMastering: (blob: Blob, mimeType: string, filename: string) => void;
  onImportAudioToClone: (blob: Blob, mimeType: string, filename: string) => void;
  onImportScriptToStudio: (scriptText: string) => void;
}

interface BreadcrumbNode {
  id: string | null;
  name: string;
}

export function GoogleDrivePanel({
  user,
  token,
  isCheckingAuth,
  needsAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onTokenExpired,
  onImportAudioToMastering,
  onImportAudioToClone,
  onImportScriptToStudio,
}: GoogleDrivePanelProps) {
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { id: null, name: "درایو اصلی (My Drive)" },
  ]);
  const [items, setItems] = useState<DriveItem[]>([]);
  const [commandFolders, setCommandFolders] = useState<DriveItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "folders" | "audio" | "docs">("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Create folder UI
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  // Explicit destructive confirmation dialog (mandatory before deleting Drive files)
  const [deleteTarget, setDeleteTarget] = useState<DriveItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  const loadDriveContents = async (
    folderId: string | null,
    queryText = searchQuery
  ) => {
    if (!token) return;
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const [listed, priorityFolders] = await Promise.all([
        listDriveItems({
          token,
          folderId: queryText.trim() ? null : folderId,
          searchQuery: queryText,
        }),
        commandFolders.length === 0
          ? findCommandReferenceFolders(token)
          : Promise.resolve(commandFolders),
      ]);
      setItems(listed);
      if (commandFolders.length === 0) {
        setCommandFolders(priorityFolders);
      }
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        onTokenExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در خواندن فایل‌های گوگل درایو."
        );
      }
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (!needsAuth && token) {
      void loadDriveContents(currentFolder.id, "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsAuth, token, currentFolder.id]);

  const filteredItems = useMemo(() => {
    if (filterMode === "all") return items;
    if (filterMode === "folders") return items.filter(isDriveFolder);
    if (filterMode === "audio") return items.filter(isDriveAudioFile);
    return items.filter(isDriveTextOrDocFile);
  }, [items, filterMode]);

  const openFolder = (folder: DriveItem) => {
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const openPriorityFolder = (folder: DriveItem) => {
    setBreadcrumbs([
      { id: null, name: "درایو اصلی (My Drive)" },
      { id: folder.id, name: folder.name },
    ]);
  };

  const navigateBreadcrumb = (index: number) => {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handleCreateFolder = async () => {
    if (!token || !newFolderName.trim()) return;
    setCreatingFolder(true);
    setErrorMsg(null);
    try {
      const created = await createDriveFolder({
        token,
        name: newFolderName.trim(),
        parentId: currentFolder.id,
      });
      setItems((prev) => [created, ...prev]);
      setNewFolderName("");
      setShowNewFolder(false);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        onTokenExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در ساخت پوشه جدید در درایو."
        );
      }
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await deleteDriveFile(token, deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setCommandFolders((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        setDeleteTarget(null);
        onTokenExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در حذف فایل از گوگل درایو."
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleImportAudio = async (
    item: DriveItem,
    destination: "mastering" | "clone"
  ) => {
    if (!token) return;
    setActionBusyId(`${item.id}_${destination}`);
    setErrorMsg(null);
    try {
      const blob = await downloadDriveFileBlob(token, item.id);
      const mime = item.mimeType || "audio/wav";
      if (destination === "mastering") {
        onImportAudioToMastering(blob, mime, item.name);
      } else {
        onImportAudioToClone(blob, mime, item.name);
      }
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        onTokenExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در دریافت فایل صوتی از درایو."
        );
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleImportDoc = async (item: DriveItem) => {
    if (!token) return;
    setActionBusyId(`${item.id}_doc`);
    setErrorMsg(null);
    try {
      const text = await downloadDriveFileText(token, item.id, item.mimeType);
      onImportScriptToStudio(text.slice(0, 4000));
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        onTokenExpired();
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در خواندن متن از گوگل درایو."
        );
      }
    } finally {
      setActionBusyId(null);
    }
  };

  // Loading auth state
  if (isCheckingAuth) {
    return (
      <section className="portal-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
        <p className="text-sm text-slate-300">
          در حال بررسی وضعیت اتصال به گوگل درایو...
        </p>
      </section>
    );
  }

  // Signed-Out Gate (Zero fake/mock Drive data; clean official Google Sign-In UI)
  if (needsAuth || !token) {
    return (
      <section className="portal-card-accent rounded-2xl p-8 sm:p-12 max-w-2xl mx-auto text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center mx-auto">
          <Folder className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-white">
            اتصال به گوگل درایو (پوشه‌های کامند، نمونه‌ها و رفرنس‌ها)
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
            با اتصال حساب گوگل خود می‌توانید مستقیماً به پوشه‌های کامند، نمونه‌های صوتی و متون رفرنس در Google Drive دسترسی داشته باشید، فایل‌های ویس را به بخش مسترینگ یا کلون صدا بیاورید و خروجی‌های تمیز را در درایو ذخیره کنید.
          </p>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={isSigningIn}
            className="gsi-material-button"
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: "block" }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isSigningIn ? "در حال اتصال..." : "Sign in with Google"}
              </span>
            </div>
          </button>
        </div>

        {authNotice && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200 max-w-md mx-auto"
          >
            {authNotice}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Connected Account & Toolbar */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || "Google Account"}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full border border-emerald-400/50 object-cover shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 font-bold shrink-0">
              G
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white truncate">
              پوشه‌های کامند، نمونه‌ها و رفرنس‌ها در گوگل درایو
            </h1>
            <p className="text-xs text-slate-300 truncate">
              متصل با حساب: {user?.displayName || user?.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNewFolder((prev) => !prev)}
            className="h-9 px-3.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>پوشه جدید</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDriveContents(currentFolder.id)}
            disabled={loadingList}
            className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 text-xs font-medium hover:bg-white/[0.1] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`}
            />
            <span>بروزرسانی</span>
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="h-9 px-3 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-200 text-xs font-medium hover:bg-rose-500/20 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>قطع اتصال</span>
          </button>
        </div>
      </section>

      {/* Quick Access: Command / Samples / References Folders found in User's Drive */}
      {commandFolders.length > 0 && (
        <section className="portal-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Sparkles className="w-4 h-4" />
              <span>دسترسی سریع به پوشه‌های کامند، نمونه‌ها و رفرنس‌ها</span>
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {commandFolders.length.toLocaleString("fa-IR")} پوشه یافت شد
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {commandFolders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => openPriorityFolder(folder)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-2 whitespace-nowrap ${
                  currentFolder.id === folder.id
                    ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                    : "bg-[#060D17] border-white/10 text-slate-200 hover:border-amber-400/40"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-amber-400" />
                <span>{folder.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* New Folder Form */}
      {showNewFolder && (
        <div className="portal-card rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="نام پوشه جدید (مثلاً: نمونه‌های صدای میلاد)..."
            className="flex-1 min-w-[200px] h-10 px-3.5 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            onClick={() => void handleCreateFolder()}
            disabled={creatingFolder || !newFolderName.trim()}
            className="h-10 px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 disabled:opacity-50"
          >
            {creatingFolder ? "در حال ساخت..." : "ایجاد پوشه"}
          </button>
        </div>
      )}

      {/* Search, Filter & Breadcrumbs */}
      <section className="portal-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Breadcrumbs */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {breadcrumbs.map((bc, idx) => (
              <div key={`${bc.id || "root"}-${idx}`} className="flex items-center gap-1.5">
                {idx > 0 && <ChevronLeft className="w-3.5 h-3.5 text-slate-500" />}
                <button
                  type="button"
                  onClick={() => navigateBreadcrumb(idx)}
                  className={`px-2 py-1 rounded-lg transition-colors ${
                    idx === breadcrumbs.length - 1
                      ? "bg-emerald-500/15 text-emerald-300 font-bold"
                      : "text-slate-300 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {bc.name}
                </button>
              </div>
            ))}
          </div>

          {/* Search & File Type Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDriveContents(currentFolder.id, searchQuery);
              }}
              className="relative"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در کل درایو..."
                className="h-9 w-52 pr-9 pl-3 rounded-xl bg-[#060D17] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </form>

            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#050A12] border border-white/10">
              {(
                [
                  { id: "all", label: "همه" },
                  { id: "folders", label: "پوشه‌ها" },
                  { id: "audio", label: "فایل‌های صوتی" },
                  { id: "docs", label: "متن و رفرنس" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    filterMode === tab.id
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {/* Drive Items List */}
        {loadingList ? (
          <div className="space-y-2 py-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="h-12 rounded-xl bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-300">
              در این پوشه یا با این فیلتر موردی پیدا نشد.
            </p>
            <p className="text-xs text-slate-500">
              می‌توانید جستجو را پاک کنید یا پوشه جدیدی بسازید.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {filteredItems.map((item) => {
              const folder = isDriveFolder(item);
              const audio = isDriveAudioFile(item);
              const doc = isDriveTextOrDocFile(item);

              return (
                <div
                  key={item.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        folder
                          ? "bg-amber-500/12 border-amber-400/30 text-amber-400"
                          : audio
                          ? "bg-emerald-500/12 border-emerald-400/30 text-emerald-400"
                          : "bg-cyan-500/12 border-cyan-400/30 text-cyan-400"
                      }`}
                    >
                      {folder ? (
                        <Folder className="w-4 h-4" />
                      ) : audio ? (
                        <AudioLines className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      {folder ? (
                        <button
                          type="button"
                          onClick={() => openFolder(item)}
                          className="text-sm font-bold text-white hover:text-emerald-300 transition-colors truncate block text-right"
                        >
                          {item.name}
                        </button>
                      ) : (
                        <div className="text-sm font-semibold text-white truncate">
                          {item.name}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span>
                          {folder
                            ? "پوشه گوگل درایو"
                            : audio
                            ? "فایل صوتی"
                            : doc
                            ? "متن / رفرنس"
                            : item.mimeType}
                        </span>
                        {item.size && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums" dir="ltr">
                              {(Number(item.size) / 1024).toFixed(0)} KB
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Direct Integration Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {folder && (
                      <button
                        type="button"
                        onClick={() => openFolder(item)}
                        className="h-8 px-3 rounded-lg bg-white/[0.06] text-xs font-medium text-white hover:bg-white/[0.12] transition-colors"
                      >
                        باز کردن پوشه
                      </button>
                    )}

                    {audio && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleImportAudio(item, "mastering")}
                          disabled={actionBusyId === `${item.id}_mastering`}
                          className="h-8 px-3 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {actionBusyId === `${item.id}_mastering` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Wind className="w-3.5 h-3.5" />
                          )}
                          <span>ارسال به مسترینگ</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleImportAudio(item, "clone")}
                          disabled={actionBusyId === `${item.id}_clone`}
                          className="h-8 px-3 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {actionBusyId === `${item.id}_clone` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Mic className="w-3.5 h-3.5" />
                          )}
                          <span>کلون صدا</span>
                        </button>
                      </>
                    )}

                    {doc && (
                      <button
                        type="button"
                        onClick={() => void handleImportDoc(item)}
                        disabled={actionBusyId === `${item.id}_doc`}
                        className="h-8 px-3 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {actionBusyId === `${item.id}_doc` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" />
                        )}
                        <span>ارسال متن به استودیو</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`حذف ${item.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Mandatory Explicit Confirmation Dialog for Destructive Drive Operations */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div className="portal-card rounded-2xl max-w-md w-full p-6 space-y-4 border border-rose-500/35">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 id="drive-delete-title" className="text-base font-bold text-white">
                تایید حذف از گوگل درایو
              </h2>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              آیا مطمئن هستید که می‌خواهید{" "}
              <strong className="text-white">«{deleteTarget.name}»</strong> را برای همیشه از گوگل درایو حذف کنید؟ این عملیات قابل بازگشت نیست.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="h-9 px-4 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-slate-200 hover:bg-white/[0.1]"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="h-9 px-4 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>تایید و حذف فایل</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
