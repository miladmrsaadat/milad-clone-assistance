import { useMemo, useState } from "react";
import {
  Archive,
  BookOpen,
  Cloud,
  CloudDownload,
  CloudUpload,
  CopyPlus,
  Download,
  FileAudio,
  Film,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  NotebookMediaItem,
  ProjectCategory,
  ProjectStatus,
  StudioProject,
} from "../types/project.ts";
import {
  downloadDataUrl,
  downloadTextFile,
  exportAudioAsFormat,
  exportUseSunoReleaseZip,
} from "../utils/audioExport.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface ProjectLibraryPanelProps {
  projects: StudioProject[];
  notebookItems: NotebookMediaItem[];
  driveConnected: boolean;
  isSyncingCloud: boolean;
  lastCloudSyncAt?: number;
  onCloudPush: () => Promise<void> | void;
  onCloudPull: () => Promise<void> | void;
  onContinueProject: (project: StudioProject) => void;
  onDuplicateProjectVersion: (project: StudioProject) => Promise<void>;
  onUpdateProject: (project: StudioProject) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onSaveNotebookItem: (item: NotebookMediaItem) => Promise<void>;
  onDeleteNotebookItem: (id: string) => Promise<void>;
  onNewProjectClick: () => void;
}

const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  suno_music: "آهنگ Suno",
  voice_clone: "کلون صدا و دکلمه",
  video_text: "متن و زیرنویس ویدئو",
  audio_editor: "دوبله و تایم‌لاین",
  cover_video: "کاور و موزیک‌ویدئو",
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  idea: "ایده اولیه",
  in_progress: "در حال ساخت",
  mastered: "مسترشده",
  completed: "تکمیل‌شده",
};

export function ProjectLibraryPanel({
  projects,
  notebookItems,
  driveConnected,
  isSyncingCloud,
  lastCloudSyncAt,
  onCloudPush,
  onCloudPull,
  onContinueProject,
  onDuplicateProjectVersion,
  onUpdateProject,
  onDeleteProject,
  onSaveNotebookItem,
  onDeleteNotebookItem,
  onNewProjectClick,
}: ProjectLibraryPanelProps) {
  const [libraryTab, setLibraryTab] = useState<"projects" | "notebook">("projects");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "progress">("newest");
  const [searchQuery, setSearchQuery] = useState("");

  const [playingProjectId, setPlayingProjectId] = useState<string | null>(null);
  const [exportMenuProjectId, setExportMenuProjectId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zipExportingId, setZipExportingId] = useState<string | null>(null);

  // Notebook & Gemini Media item creation form
  const [nbTitle, setNbTitle] = useState("");
  const [nbType, setNbType] = useState<NotebookMediaItem["type"]>("notebook");
  const [nbNote, setNbNote] = useState("");
  const [nbDuration, setNbDuration] = useState("");
  const [nbLinkedProjectId, setNbLinkedProjectId] = useState("");

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (q) {
          const hay = `${p.title} ${p.lyricsOriginal} ${p.stylePrompt} ${p.selectedPromptName || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "oldest") return a.updatedAt - b.updatedAt;
        if (sortBy === "progress") return b.progressPercent - a.progressPercent;
        return b.updatedAt - a.updatedAt;
      });
  }, [projects, categoryFilter, statusFilter, sortBy, searchQuery]);

  const handleAddNotebookItem = async () => {
    if (!nbTitle.trim()) return;
    await onSaveNotebookItem({
      id: `nb_${Date.now()}`,
      title: nbTitle.trim(),
      type: nbType,
      sourceNote: nbNote.trim() || "مرجع جمینای و مدیریت تایم‌لاین",
      durationOrSize: nbDuration.trim() || undefined,
      linkedProjectId: nbLinkedProjectId || undefined,
      createdAt: Date.now(),
    });
    setNbTitle("");
    setNbNote("");
    setNbDuration("");
  };

  return (
    <div className="space-y-5">
      {/* Header & Section Switcher */}
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <FolderKanban className="w-4 h-4" />
            <span>کتابخانه پروژه‌ها، خروجی‌های چندفرمت و بایگانی جمینای / نوت‌بوک</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-white">
            مدیریت یکپارچه آثار، درصد پیشرفت و منابع ویدئو و اینفوگرافی
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
            <button
              type="button"
              onClick={() => setLibraryTab("projects")}
              className={`h-9 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                libraryTab === "projects"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              پروژه‌های من ({projects.length.toLocaleString("fa-IR")})
            </button>
            <button
              type="button"
              onClick={() => setLibraryTab("notebook")}
              className={`h-9 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                libraryTab === "notebook"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              ویدئو، اینفوگرافی و نوت‌بوک جمینای ({notebookItems.length.toLocaleString("fa-IR")})
            </button>
          </div>

          <button
            type="button"
            onClick={onNewProjectClick}
            className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>پروژهٔ جدید</span>
          </button>
        </div>
      </section>

      {/* Google Drive Cross-Device Cloud Sync Bar */}
      <section className="portal-card portal-3d-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              driveConnected
                ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                : "bg-slate-800/70 border-white/10 text-slate-400"
            }`}
          >
            <Cloud className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
              <span>همگام‌سازی ابری گوگل درایو بین دستگاه‌ها</span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                  driveConnected
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-400/30 bg-amber-500/10 text-amber-300"
                }`}
              >
                {driveConnected ? "درایو متصل است" : "برای همگام‌سازی درایو را متصل کنید"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {lastCloudSyncAt
                ? `آخرین همگام‌سازی: ${new Date(lastCloudSyncAt).toLocaleString("fa-IR")}`
                : "پروژه‌ها، ترانه‌ها و آرشیو نوت‌بوک را روی گوگل درایو ذخیره و روی دستگاه دیگر بازیابی کنید."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onCloudPush()}
            disabled={!driveConnected || isSyncingCloud}
            className="h-9 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
          >
            {isSyncingCloud ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            <span>ذخیره در ابر درایو</span>
          </button>
          <button
            type="button"
            onClick={() => void onCloudPull()}
            disabled={!driveConnected || isSyncingCloud}
            className="h-9 px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
          >
            <CloudDownload className="w-3.5 h-3.5" />
            <span>بازیابی از ابر درایو</span>
          </button>
        </div>
      </section>

      {libraryTab === "projects" && (
        <>
          {/* Filter & Search Bar */}
          <section className="portal-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در نام پروژه، شعر یا پرامپت..."
                className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#060D17] border border-white/10 text-xs text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/10 text-xs text-white"
              >
                <option value="all">همه دسته‌ها</option>
                {(Object.keys(CATEGORY_LABELS) as ProjectCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/10 text-xs text-white"
              >
                <option value="all">همه وضعیت‌ها</option>
                {(Object.keys(STATUS_LABELS) as ProjectStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "newest" | "oldest" | "progress")
                }
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/10 text-xs text-white"
              >
                <option value="newest">جدیدترین</option>
                <option value="progress">بیشترین پیشرفت</option>
                <option value="oldest">قدیمی‌ترین</option>
              </select>
            </div>
          </section>

          {filteredProjects.length === 0 ? (
            <section className="portal-card rounded-2xl p-10 text-center space-y-3">
              <Sparkles className="w-9 h-9 text-amber-400 mx-auto" />
              <h2 className="text-base font-bold text-white">
                هنوز پروژه‌ای با این فیلتر ثبت نشده است
              </h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                روی «پروژهٔ جدید» کلیک کنید و نوع کار را انتخاب کنید تا تمام ترانه‌ها، پرامپت‌های Suno، کاورها و زیرنویس‌ها با درصد پیشرفت دقیق اینجا ذخیره شوند.
              </p>
            </section>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredProjects.map((project) => {
                const playableVersion = project.versions.find((v) => v.audioBase64);
                const isExpandedPlay = playingProjectId === project.id;
                const isExportOpen = exportMenuProjectId === project.id;

                return (
                  <article
                    key={project.id}
                    className="portal-card portal-3d-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      {project.coverImageDataUrl ? (
                        <img
                          src={project.coverImageDataUrl}
                          alt={project.title}
                          className="w-16 h-16 rounded-xl object-cover border border-white/10 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-emerald-500/12 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                          <Layers className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-base font-extrabold text-white truncate">
                            {project.title}
                          </h2>
                          <span className="text-[11px] font-bold text-amber-300 shrink-0">
                            {STATUS_LABELS[project.status]}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                          <span className="text-emerald-300 font-semibold">
                            {CATEGORY_LABELS[project.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>مدل {project.sunoVersion}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {project.versions.length.toLocaleString("fa-IR")} نسخه
                          </span>
                          {project.transcriptSegments && project.transcriptSegments.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-cyan-300">دارای زیرنویس SRT</span>
                            </>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 line-clamp-1">
                          {project.selectedPromptName ||
                            project.stylePrompt ||
                            project.lyricsOriginal.slice(0, 72) ||
                            "آماده ادامه در استودیو"}
                        </p>
                      </div>
                    </div>

                    {/* 1% to 100% Progress Rail */}
                    <div className="portal-subsurface rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-300">
                          میزان پیشرفت تولید پروژه
                        </span>
                        <span className="font-mono font-extrabold text-emerald-300 tabular-nums">
                          {project.progressPercent}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.max(1, Math.min(100, project.progressPercent))}%`,
                          }}
                          className="h-full rounded-full bg-gradient-to-l from-emerald-400 via-cyan-400 to-amber-400 transition-all duration-300"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                        {[
                          { pct: 20, status: "idea" as ProjectStatus, label: "۲۰٪ ایده" },
                          { pct: 55, status: "in_progress" as ProjectStatus, label: "۵۵٪ در حال ساخت" },
                          { pct: 85, status: "mastered" as ProjectStatus, label: "۸۵٪ مستر" },
                          { pct: 100, status: "completed" as ProjectStatus, label: "۱۰۰٪ تکمیل" },
                        ].map((stage) => (
                          <button
                            key={stage.pct}
                            type="button"
                            onClick={() =>
                              void onUpdateProject({
                                ...project,
                                progressPercent: stage.pct,
                                status: stage.status,
                                updatedAt: Date.now(),
                              })
                            }
                            className={`px-2 py-0.5 rounded transition-colors ${
                              project.progressPercent === stage.pct
                                ? "text-emerald-300 font-bold bg-emerald-500/15"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            {stage.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isExpandedPlay && playableVersion?.audioBase64 && (
                      <WaveformPlayer
                        audioSource={playableVersion.audioBase64}
                        mimeType={playableVersion.mimeType || "audio/wav"}
                        title={`نسخه ${playableVersion.versionNumber} · ${playableVersion.title}`}
                        compact
                      />
                    )}

                    {/* Project Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 relative">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onContinueProject(project)}
                          className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-extrabold hover:bg-emerald-400 whitespace-nowrap"
                        >
                          ادامه
                        </button>

                        <button
                          type="button"
                          onClick={() => void onDuplicateProjectVersion(project)}
                          className="h-8 px-2.5 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] font-semibold text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap"
                        >
                          <CopyPlus className="w-3.5 h-3.5 text-amber-300" />
                          <span>نسخهٔ تازه</span>
                        </button>

                        {playableVersion && (
                          <button
                            type="button"
                            onClick={() =>
                              setPlayingProjectId(isExpandedPlay ? null : project.id)
                            }
                            className="h-8 px-2.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-[11px] font-semibold text-emerald-200 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            <span>{isExpandedPlay ? "بستن پخش" : "پخش"}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExportMenuProjectId(isExportOpen ? null : project.id)
                          }
                          className="h-8 px-2.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 text-[11px] font-semibold text-cyan-200 flex items-center gap-1 whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>خروجی گرفتن</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(project.id)}
                        aria-label={`حذف پروژه ${project.title}`}
                        className="h-8 px-2.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center gap-1 text-[11px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>

                      {/* Multi-format Export Drawer */}
                      {isExportOpen && (
                        <div className="w-full mt-2 portal-subsurface rounded-xl p-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                `Title: ${project.title}\nModel: ${project.sunoVersion}\n\n[STYLE]\n${project.stylePrompt}\n\n[EXCLUDE]\n${project.excludeStyles}\n\n[LYRICS]\n${project.lyricsApproved || project.lyricsOriginal}`,
                                `${project.title}-suno-package.txt`
                              )
                            }
                            className="h-8 px-2.5 rounded-lg bg-white/[0.06] text-[11px] text-white hover:bg-white/[0.12]"
                          >
                            متن و پرامپت (.txt)
                          </button>

                          {project.srtText && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadTextFile(
                                  project.srtText!,
                                  `${project.title}.srt`,
                                  "application/x-subrip;charset=utf-8"
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-white/[0.06] text-[11px] text-cyan-200 hover:bg-white/[0.12]"
                            >
                              زیرنویس (.srt)
                            </button>
                          )}

                          {project.coverImageDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadDataUrl(
                                  project.coverImageDataUrl!,
                                  `${project.title}-cover.png`
                                )
                              }
                              className="h-8 px-2.5 rounded-lg bg-white/[0.06] text-[11px] text-amber-200 hover:bg-white/[0.12]"
                            >
                              کاور (.png)
                            </button>
                          )}

                          {playableVersion?.audioBase64 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void exportAudioAsFormat(
                                    playableVersion.audioBase64!,
                                    playableVersion.mimeType || "audio/wav",
                                    "wav",
                                    `${project.title}-v${playableVersion.versionNumber}`
                                  )
                                }
                                className="h-8 px-2.5 rounded-lg bg-emerald-500/20 text-[11px] text-emerald-200 hover:bg-emerald-500/30"
                              >
                                فایل اصلی WAV
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void exportAudioAsFormat(
                                    playableVersion.audioBase64!,
                                    playableVersion.mimeType || "audio/wav",
                                    "mp3",
                                    `${project.title}-v${playableVersion.versionNumber}`
                                  )
                                }
                                className="h-8 px-2.5 rounded-lg bg-emerald-500/20 text-[11px] text-emerald-200 hover:bg-emerald-500/30"
                              >
                                دانلود MP3
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={zipExportingId === project.id}
                            onClick={async () => {
                              setZipExportingId(project.id);
                              try {
                                await exportUseSunoReleaseZip({
                                  title: project.title,
                                  lyrics: project.lyricsApproved || project.lyricsOriginal,
                                  stylePrompt: project.stylePrompt,
                                  excludeStyles: project.excludeStyles,
                                  slidersText: `Model: ${project.sunoVersion} | Weirdness: ${project.weirdness}% | Style Weight: ${project.styleWeight}% | Audio Influence: ${project.audioInfluence}%`,
                                  audioBase64: playableVersion?.audioBase64,
                                  mimeType: playableVersion?.mimeType || "audio/wav",
                                  coverDataUrl: project.coverImageDataUrl,
                                  srtText: project.srtText,
                                });
                              } finally {
                                setZipExportingId(null);
                              }
                            }}
                            className="h-8 px-2.5 rounded-lg bg-amber-400/20 border border-amber-400/35 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30 disabled:opacity-50 flex items-center gap-1"
                          >
                            {zipExportingId === project.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Archive className="w-3 h-3" />
                            )}
                            <span>پکیج کامل UseSuno (.zip)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: GEMINI VIDEOS, INFOGRAPHICS & NOTEBOOK ARCHIVE */}
      {libraryTab === "notebook" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-5 portal-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-white/10">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-bold text-white">
                ثبت ویدئو، اینفوگرافی و نوت‌بوک جمینای در آرشیو
              </h2>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-300">
                  عنوان منبع یا خروجی
                </label>
                <input
                  type="text"
                  value={nbTitle}
                  onChange={(e) => setNbTitle(e.target.value)}
                  placeholder="مثلاً: اینفوگرافی ساختار ۵-خانه‌ای یا نوت‌بوک پژوهش آمارد"
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    نوع آیتم
                  </label>
                  <select
                    value={nbType}
                    onChange={(e) =>
                      setNbType(e.target.value as NotebookMediaItem["type"])
                    }
                    className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                  >
                    <option value="notebook">نوت‌بوک جمینای / NotebookLM</option>
                    <option value="video">ویدئوی جمینای / تایم‌لاین</option>
                    <option value="infographic">اینفوگرافی آموزشی</option>
                    <option value="audio_ref">مرجع صوتی / ملودی</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    مدت یا تایم‌لاین (اختیاری)
                  </label>
                  <input
                    type="text"
                    value={nbDuration}
                    onChange={(e) => setNbDuration(e.target.value)}
                    placeholder="مثلاً 01:00 (4x15s)"
                    className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  اتصال به پروژه جهت مدیریت تایم‌لاین صدا
                </label>
                <select
                  value={nbLinkedProjectId}
                  onChange={(e) => setNbLinkedProjectId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
                >
                  <option value="">بدون اتصال مشخص</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-300">
                  یادداشت تایم‌لاین، زمان ورود ساز یا چک‌لیست
                </label>
                <textarea
                  rows={3}
                  value={nbNote}
                  onChange={(e) => setNbNote(e.target.value)}
                  placeholder="نکات کلیدی نوت‌بوک یا زمان‌بندی سکانس‌ها..."
                  className="w-full p-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white leading-6"
                />
              </div>

              <button
                type="button"
                onClick={handleAddNotebookItem}
                disabled={!nbTitle.trim()}
                className="w-full h-10 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50"
              >
                افزودن به بایگانی نوت‌بوک و تایم‌لاین
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 portal-card rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-white pb-2 border-b border-white/10">
              فهرست ویدئوها، اینفوگرافی‌ها و نوت‌بوک‌های ثبت‌شده
            </h2>

            {notebookItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                هنوز موردی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {notebookItems.map((item) => {
                  const linked = projects.find((p) => p.id === item.linkedProjectId);
                  const TypeIcon =
                    item.type === "video"
                      ? Film
                      : item.type === "infographic"
                      ? ImageIcon
                      : item.type === "audio_ref"
                      ? FileAudio
                      : BookOpen;
                  return (
                    <div
                      key={item.id}
                      className="portal-subsurface rounded-xl p-4 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
                          <TypeIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              {item.title}
                            </span>
                            {item.durationOrSize && (
                              <span
                                className="text-[11px] font-mono text-cyan-300 tabular-nums"
                                dir="ltr"
                              >
                                {item.durationOrSize}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {item.sourceNote}
                          </p>
                          {linked && (
                            <button
                              type="button"
                              onClick={() => onContinueProject(linked)}
                              className="text-[11px] text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>متصل به پروژه: {linked.title}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void onDeleteNotebookItem(item.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                        aria-label={`حذف ${item.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="portal-card rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-white">حذف دائمی پروژه؟</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              با تایید حذف، تمام نسخه‌ها، کاورها و متن‌های این پروژه از کتابخانه محلی پاک می‌شوند و قابل بازگشت نیستند.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 px-3.5 rounded-xl border border-white/15 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteId;
                  setConfirmDeleteId(null);
                  void onDeleteProject(id);
                }}
                className="h-9 px-4 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400"
              >
                حذف قطعی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
