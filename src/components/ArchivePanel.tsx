import { useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  CloudUpload,
  Download,
  Headphones,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  Sparkles,
  Trash2,
  Wind,
  X,
} from "lucide-react";
import { EMOTION_OPTIONS } from "../data/presets.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";
import { base64ToBlob } from "../utils/audio.ts";
import { downloadBlobFile } from "../utils/audioExport.ts";
import { uploadAudioToDrive } from "../utils/googleDrive.ts";
import { WaveformPlayer } from "./WaveformPlayer.tsx";

interface ArchivePanelProps {
  clips: GeneratedAudioClip[];
  onDeleteClip: (id: string) => Promise<void>;
  onSendClipToMastering: (
    blob: Blob,
    mimeType: string,
    filename: string,
    sourceLabel: string
  ) => void;
  driveToken: string | null;
  onRequestDriveConnect: () => void;
  onGoToStudio: () => void;
}

export function ArchivePanel({
  clips,
  onDeleteClip,
  onSendClipToMastering,
  driveToken,
  onRequestDriveConnect,
  onGoToStudio,
}: ArchivePanelProps) {
  const [query, setQuery] = useState("");
  const [profileFilter, setProfileFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "audio" | "video" | "mastered" | "tts"
  >("all");
  const [uploadingClipId, setUploadingClipId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [openedClipId, setOpenedClipId] = useState<string | null>(null);

  // Lightweight inline play/pause strictly for MUSIC/AUDIO folder cards
  const miniAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingMiniId, setPlayingMiniId] = useState<string | null>(null);

  const profileNames = useMemo(() => {
    const unique = new Set<string>();
    clips.forEach((c) => unique.add(c.profileName));
    return Array.from(unique);
  }, [clips]);

  // Latest saved cover image per category/profile so folders automatically reflect newest art
  const latestCoverByGroup = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...clips].sort((a, b) => b.createdAt - a.createdAt);
    for (const c of sorted) {
      if (c.coverImageDataUrl) {
        const key = `${c.mediaKind || "audio"}:${c.profileName}`;
        if (!map.has(key)) map.set(key, c.coverImageDataUrl);
      }
    }
    return map;
  }, [clips]);

  const videoCount = useMemo(
    () => clips.filter((c) => c.mediaKind === "video").length,
    [clips]
  );
  const audioCount = clips.length - videoCount;

  const filtered = useMemo(() => {
    return clips.filter((clip) => {
      const isVideo = clip.mediaKind === "video";
      if (typeFilter === "video" && !isVideo) return false;
      if (typeFilter === "audio" && isVideo) return false;
      if (typeFilter === "mastered" && (!clip.isMastered || isVideo)) return false;
      if (typeFilter === "tts" && (clip.isMastered || isVideo)) return false;
      if (profileFilter !== "all" && clip.profileName !== profileFilter)
        return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          clip.text.toLowerCase().includes(q) ||
          clip.profileName.toLowerCase().includes(q) ||
          (clip.masteringSummary || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [clips, profileFilter, typeFilter, query]);

  const openedClip = useMemo(
    () => clips.find((c) => c.id === openedClipId) || null,
    [clips, openedClipId]
  );

  const toggleMiniAudio = (
    e: React.MouseEvent,
    clip: GeneratedAudioClip
  ) => {
    e.stopPropagation();
    if (!clip.audioBase64) return;
    if (playingMiniId === clip.id) {
      miniAudioRef.current?.pause();
      setPlayingMiniId(null);
      return;
    }
    try {
      const blob = base64ToBlob(clip.audioBase64, clip.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);
      if (!miniAudioRef.current) {
        miniAudioRef.current = new Audio();
      }
      miniAudioRef.current.src = url;
      miniAudioRef.current.onended = () => setPlayingMiniId(null);
      void miniAudioRef.current.play();
      setPlayingMiniId(clip.id);
    } catch {
      setPlayingMiniId(null);
    }
  };

  const handleUploadToDrive = async (clip: GeneratedAudioClip) => {
    if (!driveToken) {
      onRequestDriveConnect();
      return;
    }
    setUploadingClipId(clip.id);
    setUploadNotice(null);
    try {
      const isVideo = clip.mediaKind === "video";
      const blob = isVideo
        ? base64ToBlob(clip.videoBase64 || "", clip.videoMimeType || "video/webm")
        : base64ToBlob(clip.audioBase64, clip.mimeType || "audio/wav");
      const filename = isVideo
        ? `video-${clip.id.slice(0, 6)}.webm`
        : `${clip.isMastered ? "mastered" : "avasaz"}-${clip.id.slice(0, 6)}.wav`;
      const uploaded = await uploadAudioToDrive({
        token: driveToken,
        blob,
        filename,
      });
      setUploadNotice(`فایل «${uploaded.name}» با موفقیت در گوگل درایو ذخیره شد.`);
    } catch (err) {
      setUploadNotice(
        err instanceof Error ? err.message : "خطا در آپلود فایل به گوگل درایو."
      );
    } finally {
      setUploadingClipId(null);
    }
  };

  if (clips.length === 0) {
    return (
      <section className="notched-widget p-12 text-center space-y-3">
        <h1 className="text-lg font-extrabold text-white">
          گالری پوشه‌های سه‌بعدی خالی است
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          هر موسیقی، صدای مسترشده یا ویدیوی ۱ دقیقه‌ای اینجا در قالب پوشه شیشه‌ای سه‌بعدی با کاور فرورفته ذخیره می‌شود.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoToStudio}
            className="h-10 px-5 rounded-xl bg-emerald-400 text-slate-950 text-sm font-extrabold hover:bg-emerald-300 transition-colors"
          >
            ساخت اولین اثر در استودیو
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search & Filter Bar */}
      <div className="notched-widget p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در پوشه‌های موسیقی و ویدیو..."
            className="w-full h-10 pr-9 pl-3 rounded-xl border border-white/10 bg-[#04080f] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#04080f] border border-white/10">
            {(
              [
                { id: "all", label: `همه (${clips.length.toLocaleString("fa-IR")})` },
                { id: "audio", label: `موسیقی (${audioCount.toLocaleString("fa-IR")})` },
                { id: "video", label: `ویدیو (${videoCount.toLocaleString("fa-IR")})` },
                { id: "mastered", label: "میکس جدید" },
                { id: "tts", label: "گفتار" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  typeFilter === tab.id
                    ? "bg-emerald-400 text-slate-950 font-extrabold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="فیلتر منبع"
            value={profileFilter}
            onChange={(e) => setProfileFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-white/10 bg-[#04080f] text-xs font-medium text-slate-100 focus:outline-none focus:border-emerald-400/60"
          >
            <option value="all">همه منابع</option>
            {profileNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {uploadNotice && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-200">
          {uploadNotice}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="notched-widget p-10 text-center text-sm text-slate-400">
          پوشه‌ای با این فیلتر پیدا نشد.
        </div>
      ) : (
        /* Frameless Multi-Layered Glassmorphism Folders Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pt-3 px-1">
          {filtered.map((clip) => {
            const isVideo = clip.mediaKind === "video";
            const isPlayingMini = playingMiniId === clip.id;
            const folderCover =
              clip.coverImageDataUrl ||
              latestCoverByGroup.get(`${clip.mediaKind || "audio"}:${clip.profileName}`);
            const dateStr = new Intl.DateTimeFormat("fa-IR", {
              month: "short",
              day: "numeric",
            }).format(new Date(clip.createdAt));

            return (
              <article
                key={clip.id}
                onClick={() => setOpenedClipId(clip.id)}
                className="glass-folder-3d cursor-pointer select-none"
              >
                {/* Soft Translucent Glass Tab */}
                <div className="glass-folder-tab flex items-center justify-center">
                  <span
                    className={`text-[10px] font-bold tracking-wide ${
                      isVideo ? "text-cyan-200/90" : "text-emerald-200/90"
                    }`}
                  >
                    {isVideo ? "ویدیو" : "موسیقی"}
                  </span>
                </div>

                <div className="glass-folder-backplate pt-3.5">
                  {/* Ambient Color Bleed glowing through the frosted glass */}
                  {folderCover ? (
                    <img
                      src={folderCover}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="glass-folder-ambient-bleed w-[calc(100%-36px)] h-40 object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`glass-folder-ambient-bleed ${
                        isVideo
                          ? "bg-gradient-to-br from-cyan-400/50 via-sky-600/35 to-transparent"
                          : "bg-gradient-to-br from-emerald-400/50 via-teal-500/35 to-transparent"
                      }`}
                    />
                  )}

                  {/* Cover Artwork floating inside / behind the frosted glass */}
                  <div className="glass-folder-peek h-44">
                    {folderCover ? (
                      <img
                        src={folderCover}
                        alt={clip.text}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className={`w-full h-full flex items-center justify-center ${
                          isVideo
                            ? "bg-gradient-to-br from-cyan-500/25 via-slate-800/40 to-black/50"
                            : "bg-gradient-to-br from-emerald-500/25 via-slate-800/40 to-black/50"
                        }`}
                      >
                        {isVideo ? (
                          <Clapperboard className="w-12 h-12 text-cyan-200/65" />
                        ) : (
                          <Music2 className="w-12 h-12 text-emerald-200/65" />
                        )}
                      </div>
                    )}
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/10"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Overlapping Matte Frosted Glass Front Flap */}
                  <div className="glass-folder-flap p-4 pt-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-black text-white/95 leading-snug truncate drop-shadow-sm">
                          {clip.text}
                        </h3>
                        <div className="text-[11px] text-white/65 mt-0.5 truncate">
                          {clip.profileName} · {dateStr}
                        </div>
                      </div>

                      {/* Floating Glass Mini Player ONLY on Music/Audio Folders */}
                      {!isVideo && clip.audioBase64 ? (
                        <button
                          type="button"
                          onClick={(e) => toggleMiniAudio(e, clip)}
                          aria-label={isPlayingMini ? "توقف پخش" : "پخش موسیقی"}
                          className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center backdrop-blur-md transition-all ${
                            isPlayingMini
                              ? "bg-emerald-400/90 text-slate-950 shadow-[0_0_24px_rgba(52,211,153,0.7)]"
                              : "bg-white/15 text-white shadow-[0_8px_18px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] hover:bg-white/25"
                          }`}
                        >
                          {isPlayingMini ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 mr-0.5" />
                          )}
                        </button>
                      ) : (
                        <div className="w-9 h-9 rounded-full shrink-0 bg-white/12 backdrop-blur-md flex items-center justify-center text-cyan-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                          {isVideo ? (
                            <Clapperboard className="w-4 h-4" />
                          ) : (
                            <Headphones className="w-4 h-4" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* New Mix soft translucent row inside Music Folder */}
                    {!isVideo && clip.isMastered && (
                      <div className="pt-2 flex items-center justify-between gap-2 bg-white/[0.06] -mx-1 px-2.5 py-1.5 rounded-2xl">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200">
                          <Sparkles className="w-3 h-3" />
                          <span>میکس جدید</span>
                        </span>
                        <span className="text-[10px] text-emerald-200/90 truncate max-w-[140px]">
                          {clip.masteringSummary || "مسترشده تمیز"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Opened Folder Full Inspection Modal */}
      {openedClip && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ustuwar-chassis rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="min-w-0">
                <span
                  className={`text-[11px] font-extrabold ${
                    openedClip.mediaKind === "video"
                      ? "text-cyan-300"
                      : "text-emerald-300"
                  }`}
                >
                  {openedClip.mediaKind === "video"
                    ? "پوشه ویدیو ۱ دقیقه‌ای"
                    : openedClip.isMastered
                    ? "پوشه موسیقی · میکس جدید"
                    : "پوشه صدا / موسیقی"}
                </span>
                <h2 className="text-lg font-black text-white mt-0.5">
                  {openedClip.text}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {openedClip.profileName} ·{" "}
                  {EMOTION_OPTIONS.find((e) => e.id === openedClip.emotion)?.labelFa ||
                    openedClip.emotion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenedClipId(null)}
                className="p-2 rounded-xl bg-white/8 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {openedClip.mediaKind === "video" && openedClip.videoBase64 ? (
              <video
                src={`data:${openedClip.videoMimeType || "video/webm"};base64,${openedClip.videoBase64}`}
                poster={openedClip.coverImageDataUrl}
                controls
                className="w-full rounded-2xl bg-black max-h-[380px] border border-white/12"
              />
            ) : (
              <WaveformPlayer
                audioSource={openedClip.audioBase64}
                mimeType={openedClip.mimeType}
                downloadFilename={`${
                  openedClip.isMastered ? "mix-new" : "avasaz"
                }-${openedClip.id.slice(0, 8)}.wav`}
                compact
                accentVariant={openedClip.isMastered ? "cyan" : "emerald"}
                showVisualizerToggle
                showSkipButtons
              />
            )}

            {openedClip.masteringSummary && (
              <div className="portal-subsurface rounded-xl p-3 text-xs text-emerald-200">
                تنظیمات و پلاگین‌های اعمال‌شده: {openedClip.masteringSummary}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              {openedClip.mediaKind === "video" && openedClip.videoBase64 && (
                <button
                  type="button"
                  onClick={() => {
                    const blob = base64ToBlob(
                      openedClip.videoBase64 || "",
                      openedClip.videoMimeType || "video/webm"
                    );
                    downloadBlobFile(blob, `${openedClip.text.slice(0, 24)}.webm`);
                  }}
                  className="h-9 px-3.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود ویدیو</span>
                </button>
              )}

              {openedClip.mediaKind !== "video" && (
                <button
                  type="button"
                  onClick={() => {
                    const blob = base64ToBlob(
                      openedClip.audioBase64,
                      openedClip.mimeType || "audio/wav"
                    );
                    onSendClipToMastering(
                      blob,
                      openedClip.mimeType || "audio/wav",
                      `clip-${openedClip.id.slice(0, 6)}.wav`,
                      "گالری پوشه‌ها"
                    );
                    setOpenedClipId(null);
                  }}
                  className="h-9 px-3.5 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Wind className="w-3.5 h-3.5" />
                  <span>میکس و مسترینگ</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleUploadToDrive(openedClip)}
                disabled={uploadingClipId === openedClip.id}
                className="h-9 px-3.5 rounded-xl bg-white/8 border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5"
              >
                {uploadingClipId === openedClip.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>ارسال به درایو</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void onDeleteClip(openedClip.id);
                  setOpenedClipId(null);
                }}
                className="h-9 px-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
