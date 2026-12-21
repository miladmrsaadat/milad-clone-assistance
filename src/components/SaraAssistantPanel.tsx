import { useEffect, useRef, useState } from "react";
import {
  Brain,
  ExternalLink,
  FolderOpen,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { DEFAULT_AGENT_AVATAR_PRESETS } from "../data/agents.ts";
import type {
  AgentProfile,
  FinanceEntry,
  SaraChatMessage,
  SaraMemoryProfile,
  SaraSourceLink,
  SaraToolLog,
  StudioProject,
  TaskBoardCard,
} from "../types/project.ts";
import { getProjectStagnantDays } from "../data/agents.ts";
import { base64ToBlob } from "../utils/audio.ts";

export interface SaraActionItem {
  type: string;
  payload: Record<string, unknown>;
}

interface SaraAssistantPanelProps {
  mode: "tab" | "drawer";
  messages: SaraChatMessage[];
  memory: SaraMemoryProfile;
  agents: AgentProfile[];
  projects: StudioProject[];
  tasks: TaskBoardCard[];
  financeEntries: FinanceEntry[];
  pendingPrompt?: string | null;
  onPendingPromptConsumed?: () => void;
  onAddMessage: (msg: SaraChatMessage) => void;
  onClearMessages: () => void;
  onSaveMemory: (memory: SaraMemoryProfile) => void;
  onExecuteActions: (actions: SaraActionItem[]) => void;
  onCloseDrawer?: () => void;
}

export function SaraAssistantPanel({
  mode,
  messages,
  memory,
  agents,
  projects,
  tasks,
  financeEntries,
  pendingPrompt,
  onPendingPromptConsumed,
  onAddMessage,
  onClearMessages,
  onSaveMemory,
  onExecuteActions,
  onCloseDrawer,
}: SaraAssistantPanelProps) {
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showMemoryEditor, setShowMemoryEditor] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [isGeneratingAvatar, setIsGeneratingAvatar] = useState(false);
  const [avatarPrompt, setAvatarPrompt] = useState(
    "Elegant Iranian woman studio director smiling warmly, emerald dark glass office lighting, photorealistic Leica portrait"
  );
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
    kind: "audio" | "image" | "pdf" | "file";
  } | null>(null);
  const [folderStatus, setFolderStatus] = useState("");
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (pendingPrompt) {
      setInputText(pendingPrompt);
      onPendingPromptConsumed?.();
    }
  }, [pendingPrompt, onPendingPromptConsumed]);

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if ((!text && !attachment) || isSending) return;

    const userMsg: SaraChatMessage = {
      id: `sara_u_${Date.now()}`,
      role: "user",
      text: text || `فایل پیوست: ${attachment?.name || ""}`,
      createdAt: Date.now(),
      attachmentName: attachment?.name,
      attachmentKind: attachment?.kind,
    };
    onAddMessage(userMsg);
    setInputText("");
    const activeAttachment = attachment;
    setAttachment(null);
    setIsSending(true);

    try {
      const openTasks = tasks.filter((t) => t.status !== "done").length;
      const netToman = financeEntries
        .filter((e) => e.currency === "تومان")
        .reduce(
          (s, e) => s + (e.entryType === "income" ? e.amount : -e.amount),
          0
        );

      const res = await fetch("/api/sara/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          memory: {
            toneAndRulesFa: memory.toneAndRulesFa,
            musicPreferencesFa: memory.musicPreferencesFa,
            sunoSkillsNotesFa: memory.sunoSkillsNotesFa,
            pinnedFacts: memory.pinnedFacts,
          },
          portalContext: {
            agents: agents.map((a) => ({
              id: a.id,
              nameFa: a.nameFa,
              roleFa: a.roleFa,
            })),
            projects: projects.map((p) => ({
              id: p.id,
              title: p.title,
              progressPercent: p.progressPercent,
              stagnantDays: getProjectStagnantDays(p),
            })),
            tasksSummary: `${tasks.length} تسک ثبت‌شده (${openTasks} باز)`,
            financeSummary: `تراز خالص تومانی: ${netToman.toLocaleString("fa-IR")} تومان (${financeEntries.length} سند)`,
          },
          attachment: activeAttachment || undefined,
        }),
      });

      const data = (await res.json()) as {
        replyFa?: string;
        actions?: SaraActionItem[];
        toolLogs?: SaraToolLog[];
        sources?: SaraSourceLink[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "خطا در دریافت پاسخ سارا");

      if (Array.isArray(data.actions) && data.actions.length > 0) {
        onExecuteActions(data.actions);
      }

      const assistantMsg: SaraChatMessage = {
        id: `sara_a_${Date.now()}`,
        role: "assistant",
        text: data.replyFa || "میلاد جان کار رو انجام دادم عزیزم.",
        createdAt: Date.now(),
        toolLogs: data.toolLogs,
        sources: data.sources,
      };
      onAddMessage(assistantMsg);
    } catch (err) {
      onAddMessage({
        id: `sara_err_${Date.now()}`,
        role: "assistant",
        text:
          err instanceof Error
            ? `میلاد جان الان یه خطا خورد: ${err.message}`
            : "میلاد جان ارتباط با سرور قطع شد یه لحظه دیگه دوباره امتحان کن عزیزم.",
        createdAt: Date.now(),
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === "string" ? reader.result : "";
      const idx = str.indexOf(",");
      const dataBase64 = idx >= 0 ? str.slice(idx + 1) : str;
      const mime = file.type || "application/octet-stream";
      const kind: "audio" | "image" | "pdf" | "file" = mime.startsWith("audio/")
        ? "audio"
        : mime.startsWith("image/")
        ? "image"
        : mime === "application/pdf"
        ? "pdf"
        : "file";
      setAttachment({ name: file.name, mimeType: mime, dataBase64, kind });
    };
    reader.readAsDataURL(file);
  };

  const toggleRecording = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const str = typeof reader.result === "string" ? reader.result : "";
          const idx = str.indexOf(",");
          setAttachment({
            name: "پیام_صوتی_میلاد.webm",
            mimeType: "audio/webm",
            dataBase64: idx >= 0 ? str.slice(idx + 1) : str,
            kind: "audio",
          });
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setFolderStatus("دسترسی به میکروفون در مرورگر تایید نشد.");
    }
  };

  const playTts = async (msg: SaraChatMessage) => {
    if (speakingMsgId === msg.id) {
      audioPlayerRef.current?.pause();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msg.id);
    try {
      const res = await fetch("/api/sara/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: msg.text,
          voice: memory.voicePreset || "Kore",
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!res.ok || !data.audioBase64) throw new Error("TTS failed");
      const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);
      if (!audioPlayerRef.current) audioPlayerRef.current = new Audio();
      audioPlayerRef.current.src = url;
      audioPlayerRef.current.onended = () => setSpeakingMsgId(null);
      await audioPlayerRef.current.play();
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const pickWindowsFolder = async () => {
    const win = window as unknown as {
      showDirectoryPicker?: () => Promise<{ name: string }>;
    };
    if (!win.showDirectoryPicker) {
      setFolderStatus(
        "مرورگر یا پنجره پیش‌نمایش فعلی دسترسی مستقیم پوشه ویندوز را پشتیبانی نمی‌کند. در نسخه مرورگر کروم یا اج دسکتاپ روی تب مستقل این دکمه فعال می‌شود."
      );
      return;
    }
    try {
      const handle = await win.showDirectoryPicker();
      onSaveMemory({
        ...memory,
        windowsFolderLabel: handle.name,
        updatedAt: Date.now(),
      });
      setFolderStatus(`پوشه انتخاب‌شده: ${handle.name}`);
    } catch {
      // User cancelled
    }
  };

  const handleGenerateCustomAvatar = async () => {
    setIsGeneratingAvatar(true);
    try {
      const res = await fetch("/api/media/frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptEn: avatarPrompt }),
      });
      const data = (await res.json()) as { imageDataUrl?: string };
      if (res.ok && data.imageDataUrl) {
        onSaveMemory({
          ...memory,
          activeAvatarUrl: data.imageDataUrl,
          updatedAt: Date.now(),
        });
      }
    } finally {
      setIsGeneratingAvatar(false);
    }
  };

  return (
    <div
      className={`flex flex-col ${
        mode === "drawer"
          ? "h-full"
          : "portal-3d-card rounded-3xl h-[calc(100vh-140px)] min-h-[600px]"
      } overflow-hidden`}
    >
      {/* Top Sara Header */}
      <div className="p-4 border-b border-white/10 bg-gradient-to-l from-emerald-950/60 via-[#071320] to-[#050c15] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowAvatarPicker((v) => !v)}
            className="relative w-12 h-12 rounded-2xl overflow-hidden ring-2 ring-emerald-400/70 shrink-0 hover:scale-105 transition-transform"
            title="تغییر تصویر آواتار سارا"
          >
            <img
              src={memory.activeAvatarUrl}
              alt="سارا"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white flex items-center gap-1.5">
              <span>سارا</span>
              <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-lg">
                فرمانده کل
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              متصل به برد تسک، دفترچه مالی، پروژه‌ها و جستجوی زنده وب
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowMemoryEditor((v) => !v)}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
              showMemoryEditor
                ? "bg-emerald-400 text-slate-950"
                : "bg-white/8 text-slate-200 hover:bg-white/15"
            }`}
            title="حافظه و دستورالعمل‌های میلاد"
          >
            <Brain className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">حافظه</span>
          </button>
          <button
            type="button"
            onClick={() => void pickWindowsFolder()}
            className="h-8 px-2.5 rounded-lg bg-white/8 text-slate-200 hover:bg-white/15 text-[11px] flex items-center gap-1"
            title="انتخاب پوشه ویندوز"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
          </button>
          <button
            type="button"
            onClick={onClearMessages}
            className="h-8 w-8 rounded-lg bg-white/8 text-slate-400 hover:text-rose-300 flex items-center justify-center"
            title="پاک کردن گفتگو"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {mode === "drawer" && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="h-8 w-8 rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {folderStatus && (
        <div className="px-4 py-2 text-[11px] text-amber-200 bg-amber-500/10 border-b border-amber-400/20 flex items-center justify-between gap-2">
          <span>{folderStatus}</span>
          <button
            type="button"
            onClick={() => setFolderStatus("")}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Avatar Switcher Panel */}
      {showAvatarPicker && (
        <div className="p-3.5 bg-[#071321] border-b border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between text-xs font-bold text-white">
            <span>انتخاب یا ساخت آواتار سارا</span>
            <label className="text-emerald-300 cursor-pointer hover:underline">
              آپلود عکس دلخواه
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => {
                    if (typeof r.result === "string") {
                      onSaveMemory({
                        ...memory,
                        activeAvatarUrl: r.result,
                        updatedAt: Date.now(),
                      });
                    }
                  };
                  r.readAsDataURL(f);
                }}
              />
            </label>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {DEFAULT_AGENT_AVATAR_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onSaveMemory({
                    ...memory,
                    activeAvatarUrl: p.url,
                    updatedAt: Date.now(),
                  })
                }
                className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 ${
                  memory.activeAvatarUrl === p.url
                    ? "border-emerald-400"
                    : "border-transparent"
                }`}
                title={p.labelFa}
              >
                <img
                  src={p.url}
                  alt={p.labelFa}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={avatarPrompt}
              onChange={(e) => setAvatarPrompt(e.target.value)}
              className="flex-1 h-8 px-2.5 rounded-lg bg-[#050c15] border border-white/15 text-[11px] text-slate-200"
            />
            <button
              type="button"
              onClick={() => void handleGenerateCustomAvatar()}
              disabled={isGeneratingAvatar}
              className="h-8 px-3 rounded-lg bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0 flex items-center gap-1"
            >
              {isGeneratingAvatar ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>ساخت AI</span>
            </button>
          </div>
        </div>
      )}

      {/* Persistent Memory Editor */}
      {showMemoryEditor && (
        <div className="p-4 bg-[#06111e] border-b border-white/10 space-y-2.5 max-h-72 overflow-y-auto shrink-0">
          <div className="text-xs font-black text-emerald-300">
            حافظه و دستورالعمل‌های دائمی میلاد برای سارا
          </div>
          <textarea
            rows={2}
            value={memory.toneAndRulesFa}
            onChange={(e) =>
              onSaveMemory({
                ...memory,
                toneAndRulesFa: e.target.value,
                updatedAt: Date.now(),
              })
            }
            placeholder="لحن و قوانین گفتار..."
            className="w-full p-2.5 rounded-xl bg-[#040912] border border-white/15 text-xs text-slate-100"
          />
          <textarea
            rows={2}
            value={memory.musicPreferencesFa}
            onChange={(e) =>
              onSaveMemory({
                ...memory,
                musicPreferencesFa: e.target.value,
                updatedAt: Date.now(),
              })
            }
            placeholder="سلیقه موسیقایی میلاد..."
            className="w-full p-2.5 rounded-xl bg-[#040912] border border-white/15 text-xs text-slate-100"
          />
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">صدای گوینده سارا:</span>
            <select
              value={memory.voicePreset}
              onChange={(e) =>
                onSaveMemory({
                  ...memory,
                  voicePreset: e.target.value as SaraMemoryProfile["voicePreset"],
                  updatedAt: Date.now(),
                })
              }
              className="h-8 px-2.5 rounded-lg bg-[#040912] border border-white/15 text-slate-200"
            >
              <option value="Kore">Kore (گرم و دخترانه)</option>
              <option value="Zephyr">Zephyr (نرم و آرام)</option>
              <option value="Puck">Puck (پرانرژی)</option>
            </select>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="portal-subsurface rounded-2xl p-4 space-y-3 text-center">
            <img
              src={memory.activeAvatarUrl}
              alt="سارا"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-full object-cover mx-auto ring-2 ring-emerald-400/60"
            />
            <div className="text-sm font-black text-white">
              سلام میلاد جان، کنارتم عزیزم
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              هر دستوری داری با ویس یا متن بگو. می‌تونم تسک بسازم و به متخصص‌ها بسپارم، هزینه و درآمد ثبت کنم، درصد پروژه‌ها رو جلو ببرم یا توی وب برات جستجو کنم.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {[
                "یه تسک برای مهسا بذار که کاور جدید رو طراحی کنه",
                "هزینه ۲ میلیون تومان استودیو رو ثبت کن",
                "کدوم پروژه‌هام بیشتر از ۷ روزه متوقف شدن؟",
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="text-[11px] px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/10 text-emerald-200 hover:bg-emerald-500/15"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-1.5 ${
              msg.role === "user" ? "items-start" : "items-end"
            }`}
          >
            <div
              className={`max-w-[88%] rounded-2xl p-3 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-emerald-500/20 border border-emerald-400/35 text-white"
                  : "bg-[#0a1728] border border-white/12 text-slate-100"
              }`}
            >
              {msg.attachmentName && (
                <div className="text-[10px] text-amber-300 mb-1">
                  پیوست: {msg.attachmentName}
                </div>
              )}
              <div className="whitespace-pre-wrap">{msg.text}</div>

              {msg.toolLogs && msg.toolLogs.length > 0 && (
                <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
                  {msg.toolLogs.map((log, i) => (
                    <div
                      key={i}
                      className="text-[10px] text-emerald-300 flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>{log.summaryFa}</span>
                    </div>
                  ))}
                </div>
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                  {msg.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-cyan-300 hover:underline flex items-center gap-1 bg-white/[0.04] px-2 py-0.5 rounded"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      <span className="max-w-[140px] truncate">
                        {src.title || src.url}
                      </span>
                    </a>
                  ))}
                </div>
              )}

              {msg.role === "assistant" && (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void playTts(msg)}
                    className={`h-6 px-2 rounded-lg text-[10px] flex items-center gap-1 ${
                      speakingMsgId === msg.id
                        ? "bg-emerald-400 text-slate-950 font-bold"
                        : "bg-white/8 text-slate-300 hover:bg-white/15"
                    }`}
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{speakingMsgId === msg.id ? "در حال پخش" : "پخش صدا"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isSending && (
          <div className="flex justify-end">
            <div className="rounded-2xl px-4 py-2.5 bg-[#0a1728] border border-emerald-400/25 text-xs text-emerald-300 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>سارا در حال فکر کردن و اجرای دستورات...</span>
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-white/10 bg-[#050c15] space-y-2 shrink-0">
        {attachment && (
          <div className="flex items-center justify-between text-[11px] text-amber-200 bg-amber-500/12 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
            <span className="truncate">پیوست آماده ارسال: {attachment.name}</span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="text-slate-300 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <label className="h-10 w-10 rounded-xl bg-white/[0.06] border border-white/12 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0">
            <Paperclip className="w-4 h-4" />
            <input
              type="file"
              accept="audio/*,image/*,application/pdf,.txt,.md"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
            />
          </label>

          <button
            type="button"
            onClick={() => void toggleRecording()}
            className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              isRecording
                ? "bg-rose-500 border-rose-400 text-white animate-pulse"
                : "bg-white/[0.06] border-white/12 text-emerald-300 hover:bg-emerald-500/15"
            }`}
            title={isRecording ? "توقف ضبط" : "ضبط پیام صوتی"}
          >
            {isRecording ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="با سارا صحبت کن یا دستور بده..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-[#091423] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
          />

          <button
            type="button"
            onClick={() => void sendMessage()}
            disabled={isSending || (!inputText.trim() && !attachment)}
            className="h-10 w-10 rounded-xl bg-emerald-400 text-slate-950 hover:bg-emerald-300 disabled:opacity-40 flex items-center justify-center shrink-0"
            aria-label="ارسال پیام به سارا"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
