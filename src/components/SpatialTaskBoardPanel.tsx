import { useMemo, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  ExternalLink,
  Film,
  GripHorizontal,
  Image as ImageIcon,
  Link2,
  Plus,
  StickyNote,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  AgentProfile,
  StudioProject,
  TaskBoardCard,
  TaskCardOrientation,
  TaskCardType,
} from "../types/project.ts";

interface SpatialTaskBoardPanelProps {
  cards: TaskBoardCard[];
  agents: AgentProfile[];
  projects: StudioProject[];
  onSaveCard: (card: TaskBoardCard) => void;
  onDeleteCard: (id: string) => void;
  onSendToSara: (text: string) => void;
}

const TEMPLATE_META: Array<{
  type: TaskCardType;
  labelFa: string;
  icon: typeof CheckSquare;
}> = [
  { type: "task", labelFa: "برچسب تسک", icon: CheckSquare },
  { type: "image_text", labelFa: "تصویر + متن", icon: ImageIcon },
  { type: "video_text", labelFa: "ویدیو + متن", icon: Film },
  { type: "link", labelFa: "لینک مرجع", icon: Link2 },
  { type: "note", labelFa: "یادداشت آزاد", icon: StickyNote },
];

const ORIENTATION_SIZES: Record<TaskCardOrientation, string> = {
  portrait: "w-[235px] min-h-[290px]",
  landscape: "w-[330px] min-h-[210px]",
  square: "w-[265px] min-h-[250px]",
};

const COLOR_STYLES: Record<
  TaskBoardCard["colorTheme"],
  { card: string; isLight: boolean; divider: string; muted: string; input: string }
> = {
  amber: {
    card: "notewise-card notewise-yellow",
    isLight: true,
    divider: "border-black/15",
    muted: "text-stone-800/80",
    input: "bg-black/10 border-black/15 text-stone-950 placeholder:text-stone-700/70",
  },
  emerald: {
    card: "notewise-card notewise-emerald",
    isLight: true,
    divider: "border-emerald-950/20",
    muted: "text-emerald-950/80",
    input: "bg-emerald-950/12 border-emerald-950/20 text-emerald-950 placeholder:text-emerald-950/60",
  },
  cyan: {
    card: "notewise-card notewise-cyan",
    isLight: false,
    divider: "border-white/20",
    muted: "text-sky-100/85",
    input: "bg-black/25 border-white/20 text-white placeholder:text-sky-100/60",
  },
  rose: {
    card: "notewise-card notewise-rose",
    isLight: false,
    divider: "border-white/20",
    muted: "text-rose-100/85",
    input: "bg-black/25 border-white/20 text-white placeholder:text-rose-100/60",
  },
  slate: {
    card: "notewise-card notewise-slate",
    isLight: false,
    divider: "border-white/12",
    muted: "text-slate-300/85",
    input: "bg-black/35 border-white/12 text-slate-100 placeholder:text-slate-400",
  },
};

const CARD_TILT_CLASSES = [
  "-rotate-[0.8deg] hover:rotate-0",
  "rotate-[0.6deg] hover:rotate-0",
  "rotate-[0deg]",
  "-rotate-[0.4deg] hover:rotate-0",
  "rotate-[0.9deg] hover:rotate-0",
];

const PRIORITY_LABELS: Record<TaskBoardCard["priority"], string> = {
  low: "کم",
  normal: "معمولی",
  high: "مهم",
  urgent: "فوری",
};

export function SpatialTaskBoardPanel({
  cards,
  agents,
  projects,
  onSaveCard,
  onDeleteCard,
  onSendToSara,
}: SpatialTaskBoardPanelProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [filterAgent, setFilterAgent] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create form state
  const [newType, setNewType] = useState<TaskCardType>("task");
  const [newOrientation, setNewOrientation] =
    useState<TaskCardOrientation>("square");
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newChecklistRaw, setNewChecklistRaw] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newMediaUrl, setNewMediaUrl] = useState<string>("");
  const [newMediaMime, setNewMediaMime] = useState<string>("");
  const [newColor, setNewColor] = useState<TaskBoardCard["colorTheme"]>("emerald");
  const [newAgentId, setNewAgentId] = useState<string>("mahsa");
  const [newProjectId, setNewProjectId] = useState<string>("");
  const [newPriority, setNewPriority] =
    useState<TaskBoardCard["priority"]>("normal");
  const [newCheckInputs, setNewCheckInputs] = useState<Record<string, string>>({});

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (filterAgent !== "all") {
        if (filterAgent === "sara") {
          if (c.assignedAgentId !== "sara" && !c.mirroredToSara) return false;
        } else if (c.assignedAgentId !== filterAgent) {
          return false;
        }
      }
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      return true;
    });
  }, [cards, filterAgent, filterStatus]);

  const handleMediaFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setNewMediaUrl(reader.result);
        setNewMediaMime(file.type || "");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = () => {
    const title = newTitle.trim();
    if (!title) return;
    const checklistItems = newChecklistRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: `chk_${Date.now()}_${idx}`,
        text,
        done: false,
      }));

    const offset = (cards.length % 5) * 44;
    const now = Date.now();
    const card: TaskBoardCard = {
      id: `task_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type: newType,
      orientation: newOrientation,
      title,
      content: newContent.trim(),
      checklistItems,
      mediaDataUrl: newMediaUrl || undefined,
      mediaMimeType: newMediaMime || undefined,
      linkUrl: newLinkUrl.trim() || undefined,
      x: 24 + offset,
      y: 24 + offset,
      colorTheme: newColor,
      assignedAgentId: newAgentId,
      mirroredToSara: true, // Always mirrored so Sara tracks every specialist task
      projectId: newProjectId || undefined,
      status: "todo",
      priority: newPriority,
      createdAt: now,
      updatedAt: now,
    };
    onSaveCard(card);
    setNewTitle("");
    setNewContent("");
    setNewChecklistRaw("");
    setNewLinkUrl("");
    setNewMediaUrl("");
    setNewMediaMime("");
    setShowCreateModal(false);
  };

  const startDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    card: TaskBoardCard
  ) => {
    if ((e.target as HTMLElement).closest("button,input,textarea,a,select")) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>, card: TaskBoardCard) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== card.id) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const nextX = Math.max(8, Math.min(1150, drag.origX + dx));
    const nextY = Math.max(8, Math.min(900, drag.origY + dy));
    onSaveCard({ ...card, x: nextX, y: nextY, updatedAt: Date.now() });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const toggleChecklist = (card: TaskBoardCard, itemId: string) => {
    const nextList = card.checklistItems.map((it) =>
      it.id === itemId ? { ...it, done: !it.done } : it
    );
    const allDone = nextList.length > 0 && nextList.every((it) => it.done);
    onSaveCard({
      ...card,
      checklistItems: nextList,
      status: allDone ? "done" : card.status === "done" ? "in_progress" : card.status,
      updatedAt: Date.now(),
    });
  };

  const addChecklistInline = (card: TaskBoardCard) => {
    const text = (newCheckInputs[card.id] || "").trim();
    if (!text) return;
    onSaveCard({
      ...card,
      checklistItems: [
        ...card.checklistItems,
        { id: `chk_${Date.now()}`, text, done: false },
      ],
      updatedAt: Date.now(),
    });
    setNewCheckInputs((prev) => ({ ...prev, [card.id]: "" }));
  };

  const getAgent = (id: string) => agents.find((a) => a.id === id);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <CheckSquare className="w-6 h-6 text-emerald-400" />
            <span>برد آزاد برچسب و تسک‌های روزانه</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            کارت‌ها را آزادانه روی برد جابه‌جا کن. هر تسکی که به متخصصی سپرده شود همزمان توی صف سارا هم ثبت می‌شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterAgent}
            onChange={(e) => setFilterAgent(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#0A1320] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
          >
            <option value="all">همه متخصصان</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nameFa} {a.isCommander ? "(همه آینه‌شده‌ها)" : ""}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#0A1320] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-emerald-400"
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="todo">در صف</option>
            <option value="in_progress">در حال انجام</option>
            <option value="review">بازبینی سارا</option>
            <option value="done">انجام‌شده</option>
          </select>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="h-9 px-4 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>برچسب / تسک جدید</span>
          </button>
        </div>
      </div>

      {/* Quick Template Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {TEMPLATE_META.map((tpl) => {
          const Icon = tpl.icon;
          return (
            <button
              key={tpl.type}
              type="button"
              onClick={() => {
                setNewType(tpl.type);
                setShowCreateModal(true);
              }}
              className="h-8 px-3 rounded-xl bg-white/[0.04] border border-white/12 text-xs text-slate-200 hover:border-emerald-400/45 hover:bg-emerald-500/10 flex items-center gap-1.5 transition-colors"
            >
              <Icon className="w-3.5 h-3.5 text-emerald-300" />
              <span>+ {tpl.labelFa}</span>
            </button>
          );
        })}
      </div>

      {/* Spatial Drag-and-Drop Board */}
      <div
        ref={boardRef}
        className="portal-subsurface portal-bg-grid relative rounded-3xl border border-white/12 min-h-[620px] overflow-x-auto overflow-y-auto p-4"
      >
        {visibleCards.length === 0 ? (
          <div className="h-[520px] flex flex-col items-center justify-center text-center gap-3">
            <StickyNote className="w-10 h-10 text-emerald-400/60" />
            <div className="text-sm font-bold text-slate-200">
              برد تسک‌های تو الان خالیه میلاد جان
            </div>
            <p className="text-xs text-slate-400 max-w-sm">
              یه برچسب تسک، تصویر+متن یا ویدیو+متن بساز تا بتونی آزادانه روی برد بچینی و به سارا یا بقیه متخصص‌ها بسپاری.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs hover:bg-amber-300"
            >
              ساخت اولین برچسب
            </button>
          </div>
        ) : (
          <div className="relative min-w-[960px] min-h-[600px]">
            {visibleCards.map((card, cardIdx) => {
              const agent = getAgent(card.assignedAgentId);
              const doneCount = card.checklistItems.filter((i) => i.done).length;
              const theme = COLOR_STYLES[card.colorTheme] || COLOR_STYLES.slate;
              const tiltClass = CARD_TILT_CLASSES[cardIdx % CARD_TILT_CLASSES.length];
              return (
                <article
                  key={card.id}
                  style={{ left: card.x, top: card.y }}
                  className={`absolute ${ORIENTATION_SIZES[card.orientation]} ${theme.card} ${tiltClass} p-3.5 pb-7 flex flex-col gap-2.5 select-none`}
                >
                  {/* Drag Header */}
                  <div
                    onPointerDown={(e) => startDrag(e, card)}
                    onPointerMove={(e) => moveDrag(e, card)}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className={`flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing border-b ${theme.divider} pb-2`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GripHorizontal
                        className={`w-3.5 h-3.5 shrink-0 ${
                          theme.isLight ? "text-black/50" : "text-white/60"
                        }`}
                      />
                      <span
                        className={`text-[10px] font-black truncate ${
                          theme.isLight ? "text-stone-900" : "text-white"
                        }`}
                      >
                        {PRIORITY_LABELS[card.priority]}
                      </span>
                      {card.mirroredToSara && card.assignedAgentId !== "sara" && (
                        <span
                          title="آینه‌شده در صف سارا"
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                            theme.isLight
                              ? "text-stone-900 bg-black/12"
                              : "text-amber-200 bg-black/30"
                          }`}
                        >
                          رصد سارا
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={card.status}
                        onChange={(e) =>
                          onSaveCard({
                            ...card,
                            status: e.target.value as TaskBoardCard["status"],
                            updatedAt: Date.now(),
                          })
                        }
                        className={`rounded-md text-[10px] font-bold px-1.5 py-0.5 border focus:outline-none ${
                          theme.isLight
                            ? "bg-black/10 border-black/15 text-stone-950"
                            : "bg-black/35 border-white/20 text-white"
                        }`}
                      >
                        <option value="todo">در صف</option>
                        <option value="in_progress">در حال اجرا</option>
                        <option value="review">بازبینی</option>
                        <option value="done">انجام‌شده</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onDeleteCard(card.id)}
                        className={`p-1 rounded transition-colors ${
                          theme.isLight
                            ? "text-black/55 hover:bg-black/12 hover:text-rose-700"
                            : "text-white/65 hover:bg-black/30 hover:text-rose-300"
                        }`}
                        aria-label="حذف کارت"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Optional Media */}
                  {card.mediaDataUrl && card.type === "video_text" ? (
                    <video
                      src={card.mediaDataUrl}
                      controls
                      className="w-full h-32 rounded-xl object-cover bg-black shadow-md"
                    />
                  ) : card.mediaDataUrl ? (
                    <img
                      src={card.mediaDataUrl}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-32 rounded-xl object-cover shadow-md"
                    />
                  ) : null}

                  <h3
                    className={`text-sm font-black leading-snug ${
                      theme.isLight ? "text-stone-950" : "text-white"
                    } ${card.status === "done" ? "line-through opacity-60" : ""}`}
                  >
                    {card.title}
                  </h3>

                  {card.content && (
                    <p
                      className={`text-xs leading-relaxed whitespace-pre-wrap ${
                        theme.isLight ? "text-stone-900/90" : "text-white/90"
                      }`}
                    >
                      {card.content}
                    </p>
                  )}

                  {card.linkUrl && (
                    <a
                      href={card.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`text-[11px] font-bold flex items-center gap-1 truncate underline-offset-2 hover:underline ${
                        theme.isLight ? "text-sky-900" : "text-cyan-200"
                      }`}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{card.linkUrl}</span>
                    </a>
                  )}

                  {/* Checklist Items */}
                  {(card.type === "task" || card.checklistItems.length > 0) && (
                    <div className="space-y-1.5 mt-auto">
                      {card.checklistItems.length > 0 && (
                        <div className={`text-[10px] font-bold tabular-nums ${theme.muted}`}>
                          {doneCount.toLocaleString("fa-IR")} از{" "}
                          {card.checklistItems.length.toLocaleString("fa-IR")} انجام‌شده
                        </div>
                      )}
                      {card.checklistItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleChecklist(card, item.id)}
                          className={`w-full flex items-center gap-2 text-right text-xs py-1 px-1.5 rounded-lg transition-colors ${
                            theme.isLight ? "hover:bg-black/10" : "hover:bg-white/10"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                              item.done
                                ? theme.isLight
                                  ? "bg-stone-950 border-stone-950 text-amber-300"
                                  : "bg-emerald-400 border-emerald-400 text-slate-950"
                                : theme.isLight
                                ? "border-black/40"
                                : "border-white/45"
                            }`}
                          >
                            {item.done && <Check className="w-3 h-3" />}
                          </span>
                          <span
                            className={
                              item.done
                                ? `line-through opacity-55 ${
                                    theme.isLight ? "text-stone-900" : "text-white"
                                  }`
                                : theme.isLight
                                ? "text-stone-950 font-semibold"
                                : "text-white font-medium"
                            }
                          >
                            {item.text}
                          </span>
                        </button>
                      ))}

                      <div className="flex items-center gap-1 pt-1">
                        <input
                          type="text"
                          value={newCheckInputs[card.id] || ""}
                          onChange={(e) =>
                            setNewCheckInputs((prev) => ({
                              ...prev,
                              [card.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") addChecklistInline(card);
                          }}
                          placeholder="افزودن مورد تیک‌خور..."
                          className={`flex-1 h-7 px-2 rounded-lg border text-[11px] focus:outline-none ${theme.input}`}
                        />
                        <button
                          type="button"
                          onClick={() => addChecklistInline(card)}
                          className={`h-7 px-2 rounded-lg transition-colors ${
                            theme.isLight
                              ? "bg-black/15 text-stone-950 hover:bg-black/25"
                              : "bg-white/15 text-white hover:bg-white/25"
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Footer Agent Chip */}
                  <div
                    className={`pt-2 border-t ${theme.divider} flex items-center justify-between gap-2 mt-auto pl-4`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {agent?.avatarUrl ? (
                        <img
                          src={agent.avatarUrl}
                          alt={agent.nameFa}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded-full object-cover ring-1 ring-black/20"
                        />
                      ) : (
                        <div
                          className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                            theme.isLight
                              ? "bg-black/20 text-stone-950"
                              : "bg-white/20 text-white"
                          }`}
                        >
                          {agent?.monogramFa || "س"}
                        </div>
                      )}
                      <span
                        className={`text-[11px] font-bold truncate ${
                          theme.isLight ? "text-stone-900" : "text-white/95"
                        }`}
                      >
                        {agent?.nameFa || "سارا"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onSendToSara(
                          `سارا جان وضعیت تسک «${card.title}» که دست ${
                            agent?.nameFa || "خودت"
                          } هست رو بررسی و پیگیری کن`
                        )
                      }
                      className={`text-[10px] font-black transition-opacity hover:opacity-80 ${
                        theme.isLight ? "text-stone-950" : "text-white"
                      }`}
                    >
                      پیگیری با سارا
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-dock-shell rounded-3xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">
                ساخت برچسب / تسک جدید
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TEMPLATE_META.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.type}
                    type="button"
                    onClick={() => setNewType(t.type)}
                    className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      newType === t.type
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : "border-white/12 bg-white/[0.03] text-slate-300"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.labelFa}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(["portrait", "landscape", "square"] as TaskCardOrientation[]).map(
                (ori) => (
                  <button
                    key={ori}
                    type="button"
                    onClick={() => setNewOrientation(ori)}
                    className={`h-8 rounded-xl border text-xs ${
                      newOrientation === ori
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200 font-bold"
                        : "border-white/12 text-slate-400"
                    }`}
                  >
                    {ori === "portrait"
                      ? "عمودی (طولی)"
                      : ori === "landscape"
                      ? "افقی (عرضی)"
                      : "مربعی"}
                  </button>
                )
              )}
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="عنوان کوتاه تسک یا یادداشت..."
                className="w-full h-10 px-3 rounded-xl bg-[#07101c] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />

              <textarea
                rows={3}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="توضیحات، دستورالعمل یا متن همراه..."
                className="w-full p-3 rounded-xl bg-[#07101c] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />

              {newType === "task" && (
                <textarea
                  rows={3}
                  value={newChecklistRaw}
                  onChange={(e) => setNewChecklistRaw(e.target.value)}
                  placeholder="آیتم‌های چک‌لیست تیک‌خور (هر خط یک مورد)..."
                  className="w-full p-3 rounded-xl bg-[#07101c] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              )}

              {newType === "link" && (
                <input
                  type="url"
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-9 px-3 rounded-xl bg-[#07101c] border border-white/15 text-xs text-cyan-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              )}

              {(newType === "image_text" || newType === "video_text") && (
                <label className="flex items-center justify-center gap-2 h-11 rounded-xl border border-dashed border-emerald-400/45 bg-emerald-500/8 text-xs text-emerald-200 cursor-pointer hover:bg-emerald-500/15">
                  <Upload className="w-4 h-4" />
                  <span>
                    {newMediaUrl
                      ? "فایل انتخاب شد (برای تغییر کلیک کن)"
                      : newType === "video_text"
                      ? "آپلود ویدیو"
                      : "آپلود تصویر"}
                  </span>
                  <input
                    type="file"
                    accept={newType === "video_text" ? "video/*" : "image/*"}
                    className="hidden"
                    onChange={(e) => handleMediaFile(e.target.files?.[0])}
                  />
                </label>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newAgentId}
                  onChange={(e) => setNewAgentId(e.target.value)}
                  className="h-9 px-2.5 rounded-xl bg-[#07101c] border border-white/15 text-xs text-slate-200"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      مسئول: {a.nameFa} ({a.roleFa})
                    </option>
                  ))}
                </select>

                <select
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as TaskBoardCard["priority"])
                  }
                  className="h-9 px-2.5 rounded-xl bg-[#07101c] border border-white/15 text-xs text-slate-200"
                >
                  <option value="low">اولویت کم</option>
                  <option value="normal">معمولی</option>
                  <option value="high">مهم</option>
                  <option value="urgent">فوری</option>
                </select>
              </div>

              {projects.length > 0 && (
                <select
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-[#07101c] border border-white/15 text-xs text-slate-200"
                >
                  <option value="">بدون اتصال به پروژه خاص</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      پروژه: {p.title}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-2 pt-1">
                {(
                  ["emerald", "cyan", "amber", "slate", "rose"] as TaskBoardCard["colorTheme"][]
                ).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    className={`w-7 h-7 rounded-full border-2 ${
                      newColor === c ? "border-white scale-110" : "border-transparent"
                    } ${
                      c === "emerald"
                        ? "bg-emerald-500"
                        : c === "cyan"
                        ? "bg-cyan-500"
                        : c === "amber"
                        ? "bg-amber-500"
                        : c === "rose"
                        ? "bg-rose-500"
                        : "bg-slate-500"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-[11px] text-amber-300">
                ثبت همزمان برای رصد سارا فعال است
              </span>
              <button
                type="button"
                onClick={handleCreate}
                disabled={!newTitle.trim()}
                className="h-10 px-5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 disabled:opacity-40"
              >
                افزودن به برد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
