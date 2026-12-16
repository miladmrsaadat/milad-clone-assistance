import { useMemo, useState } from "react";
import { CloudUpload, Loader2, Search, Trash2, Wind } from "lucide-react";
import { EMOTION_OPTIONS } from "../data/presets.ts";
import type { GeneratedAudioClip } from "../types/voice.ts";
import { base64ToBlob } from "../utils/audio.ts";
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
  const [typeFilter, setTypeFilter] = useState<"all" | "mastered" | "tts">("all");
  const [uploadingClipId, setUploadingClipId] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);

  const profileNames = useMemo(() => {
    const unique = new Set<string>();
    clips.forEach((c) => unique.add(c.profileName));
    return Array.from(unique);
  }, [clips]);

  const filtered = useMemo(() => {
    return clips.filter((clip) => {
      if (typeFilter === "mastered" && !clip.isMastered) return false;
      if (typeFilter === "tts" && clip.isMastered) return false;
      if (profileFilter !== "all" && clip.profileName !== profileFilter) return false;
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

  const handleUploadToDrive = async (clip: GeneratedAudioClip) => {
    if (!driveToken) {
      onRequestDriveConnect();
      return;
    }
    setUploadingClipId(clip.id);
    setUploadNotice(null);
    try {
      const blob = base64ToBlob(clip.audioBase64, clip.mimeType || "audio/wav");
      const filename = `${clip.isMastered ? "mastered" : "avasaz"}-${clip.id.slice(
        0,
        6
      )}.wav`;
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
      <section className="portal-card rounded-2xl p-12 text-center space-y-3">
        <h1 className="text-lg font-bold text-white">
          گالری و آرشیو صداها خالی است
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          هر متنی که در استودیو به گفتار تبدیل کنید یا هر صدایی که در بخش مسترینگ پاکسازی و به گالری منتقل کنید، اینجا با امکان پخش و دانلود ذخیره می‌شود.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoToStudio}
            className="h-10 px-5 rounded-xl bg-emerald-500 text-slate-950 text-sm font-bold hover:bg-emerald-400 transition-colors"
          >
            ساخت اولین فایل صوتی
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div className="portal-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در گالری صداها، متن یا نوع مسترینگ..."
            className="w-full h-10 pr-9 pl-3 rounded-xl border border-white/10 bg-[#060D17] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050A12] border border-white/10">
            {(
              [
                { id: "all", label: "همه فایل‌ها" },
                { id: "mastered", label: "مسترشده تمیز" },
                { id: "tts", label: "استودیو گفتار" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === tab.id
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="فیلتر بر اساس پروفایل"
            value={profileFilter}
            onChange={(e) => setProfileFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-white/10 bg-[#060D17] text-xs font-medium text-slate-100 focus:outline-none focus:border-emerald-400/60"
          >
            <option value="all">همه پروفایل‌ها ({clips.length})</option>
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
        <div className="portal-card rounded-2xl p-10 text-center text-sm text-slate-400">
          موردی با فیلتر انتخاب‌شده پیدا نشد.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((clip) => {
            const emotionLabel =
              EMOTION_OPTIONS.find((e) => e.id === clip.emotion)?.labelFa ||
              clip.emotion;
            const dateStr = new Intl.DateTimeFormat("fa-IR", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(clip.createdAt));

            const isActivePlaying = playingClipId === clip.id;

            return (
              <article
                key={clip.id}
                className={`rounded-2xl p-5 space-y-3 transition-all ${
                  clip.isMastered ? "portal-card-accent" : "portal-card"
                } ${
                  isActivePlaying
                    ? clip.isMastered
                      ? "ring-1 ring-cyan-400/50"
                      : "ring-1 ring-emerald-400/50"
                    : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span className="font-bold text-white">{clip.profileName}</span>
                      <span aria-hidden="true">·</span>
                      {clip.isMastered ? (
                        <span className="text-cyan-300 font-semibold">
                          مستر تمیز استودیویی
                        </span>
                      ) : (
                        <span className="text-emerald-300">{emotionLabel}</span>
                      )}
                      {clip.masteringSummary && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300">{clip.masteringSummary}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{dateStr}</span>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      {clip.text}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = base64ToBlob(
                          clip.audioBase64,
                          clip.mimeType || "audio/wav"
                        );
                        onSendClipToMastering(
                          blob,
                          clip.mimeType || "audio/wav",
                          `clip-${clip.id.slice(0, 6)}.wav`,
                          "گالری تولیدات"
                        );
                      }}
                      title="ارسال به مسترینگ"
                      className="h-8 px-2.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 text-cyan-200 text-xs font-medium hover:bg-cyan-500/20 transition-colors flex items-center gap-1 whitespace-nowrap"
                    >
                      <Wind className="w-3.5 h-3.5" />
                      <span>مسترینگ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleUploadToDrive(clip)}
                      disabled={uploadingClipId === clip.id}
                      title="ذخیره در گوگل درایو"
                      className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] text-slate-200 text-xs font-medium hover:bg-white/[0.1] transition-colors flex items-center gap-1 whitespace-nowrap"
                    >
                      {uploadingClipId === clip.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>درایو</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteClip(clip.id)}
                      aria-label="حذف فایل صوتی"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <WaveformPlayer
                  audioSource={clip.audioBase64}
                  mimeType={clip.mimeType}
                  downloadFilename={`${clip.isMastered ? "clean" : "avasaz"}-${clip.id.slice(
                    0,
                    8
                  )}.wav`}
                  compact
                  accentVariant={clip.isMastered ? "cyan" : "emerald"}
                  showVisualizerToggle
                  showSkipButtons
                  onPlayStateChange={(playing) => {
                    setPlayingClipId((prev) => {
                      if (playing) return clip.id;
                      return prev === clip.id ? null : prev;
                    });
                  }}
                />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
