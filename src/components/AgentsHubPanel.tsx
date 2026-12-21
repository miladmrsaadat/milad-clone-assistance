import { useMemo, useState } from "react";
import {
  Bot,
  Camera,
  CheckCircle2,
  FolderOpen,
  Link2,
  Loader2,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AgentProfile,
  StudioProject,
  TaskBoardCard,
} from "../types/project.ts";

interface AgentsHubPanelProps {
  agents: AgentProfile[];
  tasks: TaskBoardCard[];
  projects: StudioProject[];
  initialAgentId?: string | null;
  onSaveAgent: (agent: AgentProfile) => void;
  onSaveTask: (card: TaskBoardCard) => void;
  onOpenSaraDrawer: () => void;
}

interface DispatchResult {
  agentOutputFa: string;
  executedVia: string;
  saraReviewFa: string;
}

export function AgentsHubPanel({
  agents,
  tasks,
  projects,
  initialAgentId,
  onSaveAgent,
  onSaveTask,
  onOpenSaraDrawer,
}: AgentsHubPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialAgentId || null
  );
  const [dispatchTitle, setDispatchTitle] = useState("");
  const [dispatchContent, setDispatchContent] = useState("");
  const [reviewBySara, setReviewBySara] = useState(true);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<DispatchResult | null>(
    null
  );
  const [dispatchError, setDispatchError] = useState("");
  const [bridgeDraft, setBridgeDraft] = useState<string>("");

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedId) || null,
    [agents, selectedId]
  );

  const agentTasks = useMemo(() => {
    if (!selectedAgent) return [];
    if (selectedAgent.isCommander) {
      return tasks; // Sara sees & tracks every mirrored task
    }
    return tasks.filter((t) => t.assignedAgentId === selectedAgent.id);
  }, [selectedAgent, tasks]);

  const openAgentFolder = (agent: AgentProfile) => {
    setSelectedId(agent.id);
    setBridgeDraft(agent.optionalBridgeUrl || "");
    setDispatchResult(null);
    setDispatchError("");
  };

  const handleAvatarUpload = (agent: AgentProfile, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onSaveAgent({ ...agent, avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBridge = () => {
    if (!selectedAgent) return;
    onSaveAgent({
      ...selectedAgent,
      optionalBridgeUrl: bridgeDraft.trim() || undefined,
    });
  };

  const handleDispatch = async () => {
    if (!selectedAgent || !dispatchTitle.trim()) return;
    setIsDispatching(true);
    setDispatchError("");
    setDispatchResult(null);

    try {
      const res = await fetch("/api/agent/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentNameFa: selectedAgent.nameFa,
          agentRoleFa: selectedAgent.roleFa,
          agentPersonaFa: selectedAgent.systemPersonaFa,
          optionalBridgeUrl: selectedAgent.optionalBridgeUrl,
          taskTitle: dispatchTitle.trim(),
          taskContent: dispatchContent.trim(),
          reviewBySara: reviewBySara && !selectedAgent.isCommander,
        }),
      });
      const data = (await res.json()) as DispatchResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "خطا در اجرای مأموریت متخصص");
      }
      setDispatchResult(data);

      // Save real task card automatically mirrored to Sara
      const now = Date.now();
      onSaveTask({
        id: `task_agent_${now}`,
        type: "task",
        orientation: "square",
        title: dispatchTitle.trim(),
        content: data.agentOutputFa.slice(0, 600),
        checklistItems: [],
        x: 36 + (tasks.length % 4) * 52,
        y: 36 + (tasks.length % 4) * 42,
        colorTheme: selectedAgent.isCommander ? "emerald" : "cyan",
        assignedAgentId: selectedAgent.id,
        mirroredToSara: true,
        status: data.saraReviewFa ? "review" : "in_progress",
        priority: "normal",
        reviewNoteBySara: data.saraReviewFa || undefined,
        createdAt: now,
        updatedAt: now,
      });

      setDispatchTitle("");
      setDispatchContent("");
    } catch (err) {
      setDispatchError(
        err instanceof Error ? err.message : "اجرای تسک ناموفق بود."
      );
    } finally {
      setIsDispatching(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Bot className="w-6 h-6 text-emerald-400" />
            <span>ایستگاه ۱۰ متخصص و پوشه‌های سه‌بعدی تیم میلاد</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            روی هر پوشه کلیک کن تا تسک‌های آن متخصص، تعویض آواتار، اتصال اختیاری MCP/Bridge و ارجاع کار با بازبینی مستقل سارا باز شود.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSaraDrawer}
          className="h-9 px-4 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 flex items-center gap-1.5"
        >
          <Sparkles className="w-4 h-4" />
          <span>فرمان صوتی به سارا</span>
        </button>
      </div>

      {/* Frameless Multi-Layered Glassmorphism Specialist Folders (NO Audio Players inside cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-7 pt-3 px-1">
        {agents.map((agent) => {
          const count = agent.isCommander
            ? tasks.length
            : tasks.filter((t) => t.assignedAgentId === agent.id).length;
          // Always pick the latest uploaded/saved image inside this agent's folder as cover
          const latestTaskImg = [...tasks]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .find(
              (t) =>
                (agent.isCommander || t.assignedAgentId === agent.id) &&
                t.mediaDataUrl &&
                t.type !== "video_text"
            )?.mediaDataUrl;
          const latestProjectCover = [...projects]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .find(
              (p) => p.assignedAgentId === agent.id && p.coverImageDataUrl
            )?.coverImageDataUrl;
          const coverImg = latestTaskImg || latestProjectCover || agent.avatarUrl;

          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => openAgentFolder(agent)}
              className="glass-folder-3d text-right block w-full group"
            >
              {/* Soft Translucent Glass Tab */}
              <div className="glass-folder-tab flex items-center justify-center">
                <span className="text-[10px] font-bold text-white/80 truncate">
                  {agent.aiProvider}
                </span>
              </div>

              <div className="glass-folder-backplate pt-3.5">
                {/* Ambient Color Bleed behind the frosted glass */}
                {coverImg ? (
                  <img
                    src={coverImg}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="glass-folder-ambient-bleed w-[calc(100%-36px)] h-40 object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="glass-folder-ambient-bleed"
                    style={{
                      background: `radial-gradient(circle, ${agent.accentHex}88, transparent 75%)`,
                    }}
                  />
                )}

                {/* Cover Artwork floating inside / behind the frosted glass */}
                <div className="glass-folder-peek h-40">
                  {coverImg ? (
                    <img
                      src={coverImg}
                      alt={agent.nameFa}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-4xl font-black text-white/90"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, ${agent.accentHex}65, rgba(8,14,24,0.65) 85%)`,
                      }}
                    >
                      {agent.monogramFa}
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-white/10"
                    aria-hidden="true"
                  />
                </div>

                {/* Overlapping Matte Frosted Glass Front Flap */}
                <div className="glass-folder-flap p-4 pt-5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white/95 truncate">
                      {agent.nameFa}
                    </span>
                    <span className="w-8 h-8 rounded-full bg-white/14 backdrop-blur-md flex items-center justify-center text-emerald-200 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
                      <FolderOpen className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="text-[11px] text-white/65 truncate">
                    {agent.roleFa}
                  </div>
                  <div className="text-[10px] font-mono text-amber-200/90 tabular-nums pt-0.5">
                    {count.toLocaleString("fa-IR")} تسک فعال
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Specialist Folder Drawer / Modal */}
      {selectedAgent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-dock-shell rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3.5">
                <label className="relative w-16 h-16 rounded-2xl overflow-hidden cursor-pointer shrink-0 ring-2 ring-emerald-400/50 group">
                  {selectedAgent.avatarUrl ? (
                    <img
                      src={selectedAgent.avatarUrl}
                      alt={selectedAgent.nameFa}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-2xl font-black text-white"
                      style={{
                        background: `radial-gradient(circle, ${selectedAgent.accentHex}, #08121f)`,
                      }}
                    >
                      {selectedAgent.monogramFa}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Camera className="w-4 h-4 text-white" />
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleAvatarUpload(selectedAgent, e.target.files?.[0])
                    }
                  />
                </label>

                <div>
                  <h2 className="text-xl font-black text-white">
                    {selectedAgent.nameFa}{" "}
                    <span className="text-xs font-semibold text-emerald-300">
                      · {selectedAgent.roleFa}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {selectedAgent.departmentFa} · موتور: {selectedAgent.aiProvider}{" "}
                    (برای تعویض عکس روی آواتار کلیک کن)
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {selectedAgent.skillsFa.map((sk) => (
                      <span
                        key={sk}
                        className="text-[10px] text-slate-200 bg-white/[0.06] border border-white/10 px-2 py-0.5 rounded-lg"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dispatch Task Section */}
            <div className="portal-subsurface rounded-2xl p-4 space-y-3">
              <div className="text-sm font-extrabold text-white">
                ارجاع مستقیم تسک به {selectedAgent.nameFa}
              </div>
              <input
                type="text"
                value={dispatchTitle}
                onChange={(e) => setDispatchTitle(e.target.value)}
                placeholder="عنوان مأموریت یا درخواست..."
                className="w-full h-10 px-3 rounded-xl bg-[#050c15] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <textarea
                rows={3}
                value={dispatchContent}
                onChange={(e) => setDispatchContent(e.target.value)}
                placeholder="جزئیات کامل، خروجی مورد انتظار یا متن خام..."
                className="w-full p-3 rounded-xl bg-[#050c15] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!selectedAgent.isCommander ? (
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewBySara}
                      onChange={(e) => setReviewBySara(e.target.checked)}
                      className="accent-emerald-400"
                    />
                    <span>بازبینی مستقل خروجی توسط سارا (فرمانده کل)</span>
                  </label>
                ) : (
                  <span className="text-xs text-emerald-300">
                    اجرای مستقیم توسط سارا (جمینای ۴)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => void handleDispatch()}
                  disabled={isDispatching || !dispatchTitle.trim()}
                  className="h-9 px-4 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 disabled:opacity-45 flex items-center gap-1.5"
                >
                  {isDispatching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>اجرا و ثبت در برد</span>
                </button>
              </div>

              {dispatchError && (
                <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
                  {dispatchError}
                </div>
              )}

              {dispatchResult && (
                <div className="space-y-2.5 pt-2">
                  <div className="rounded-xl bg-white/[0.04] border border-white/12 p-3 space-y-1.5">
                    <div className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        پاسخ {selectedAgent.nameFa} (
                        {dispatchResult.executedVia === "external_bridge"
                          ? "پل خارجی MCP"
                          : "پرسونای جمینای"}
                        )
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {dispatchResult.agentOutputFa}
                    </p>
                  </div>

                  {dispatchResult.saraReviewFa && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3 space-y-1">
                      <div className="text-[11px] font-bold text-emerald-300">
                        بازبینی مستقل سارا
                      </div>
                      <p className="text-xs text-emerald-100 leading-relaxed">
                        {dispatchResult.saraReviewFa}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Optional MCP / Personal API Bridge URL */}
            <div className="portal-subsurface rounded-2xl p-4 space-y-2">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-amber-300" />
                <span>اتصال اختیاری پل خارجی (OpenAI / Claude / MCP Bridge URL)</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={bridgeDraft}
                  onChange={(e) => setBridgeDraft(e.target.value)}
                  placeholder="اختیاری: https://your-bridge.example.com/dispatch"
                  className="flex-1 h-9 px-3 rounded-xl bg-[#050c15] border border-white/15 text-xs text-slate-200 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={handleSaveBridge}
                  className="h-9 px-3.5 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/20"
                >
                  ذخیره
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                اگر پل شخصی متصل نباشد، تسک بلافاصله با موتور جمینای و پرسونای تخصصی {selectedAgent.nameFa} اجرا می‌شود.
              </p>
            </div>

            {/* Assigned Tasks Inside This Folder */}
            <div className="space-y-2">
              <div className="text-sm font-extrabold text-white">
                {selectedAgent.isCommander
                  ? `کل تسک‌های رصدشده توسط سارا (${agentTasks.length.toLocaleString("fa-IR")})`
                  : `تسک‌های پوشه ${selectedAgent.nameFa} (${agentTasks.length.toLocaleString("fa-IR")})`}
              </div>
              {agentTasks.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  هنوز تسکی در این پوشه ثبت نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {agentTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1"
                    >
                      <div className="text-xs font-bold text-white truncate">
                        {t.title}
                      </div>
                      {t.content && (
                        <div className="text-[11px] text-slate-400 line-clamp-2">
                          {t.content}
                        </div>
                      )}
                      {t.reviewNoteBySara && (
                        <div className="text-[10px] text-emerald-300 pt-1">
                          بازبینی سارا: {t.reviewNoteBySara}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
