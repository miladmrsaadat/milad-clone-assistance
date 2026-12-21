import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Clapperboard,
  Disc3,
  FolderKanban,
  LayoutDashboard,
  Mic,
  Sparkles,
  Wallet,
} from "lucide-react";
import { MILAD_PORTRAIT_URL } from "../data/presets.ts";
import { getProjectStagnantDays } from "../data/agents.ts";
import type {
  AgentProfile,
  FinanceEntry,
  StudioProject,
  TaskBoardCard,
} from "../types/project.ts";
import type { PortalTab } from "./CommandCenterPanel.tsx";

interface PortalEntryHubProps {
  agents: AgentProfile[];
  projects: StudioProject[];
  tasks: TaskBoardCard[];
  financeEntries: FinanceEntry[];
  persianDate: string;
  persianTime: string;
  saraAvatarUrl: string;
  onNavigate: (tab: PortalTab) => void;
  onOpenSaraDrawer: () => void;
  onSelectAgentId: (agentId: string) => void;
}

const ORBIT_POSITIONS: Array<{
  top: string;
  left: string;
  size: string;
  shape: string;
  delay: string;
}> = [
  { top: "6%", left: "50%", size: "w-16 h-16", shape: "rounded-full", delay: "0s" },
  { top: "18%", left: "78%", size: "w-14 h-14", shape: "rounded-2xl", delay: "0.7s" },
  { top: "44%", left: "89%", size: "w-15 h-15", shape: "rounded-full", delay: "1.3s" },
  { top: "73%", left: "80%", size: "w-13 h-13", shape: "rounded-2xl", delay: "2.1s" },
  { top: "86%", left: "58%", size: "w-12 h-12", shape: "rounded-full", delay: "1.8s" },
  { top: "85%", left: "34%", size: "w-14 h-14", shape: "rounded-2xl", delay: "0.4s" },
  { top: "68%", left: "16%", size: "w-13 h-13", shape: "rounded-full", delay: "2.5s" },
  { top: "41%", left: "10%", size: "w-15 h-15", shape: "rounded-2xl", delay: "1.0s" },
  { top: "18%", left: "22%", size: "w-14 h-14", shape: "rounded-full", delay: "1.6s" },
  { top: "9%", left: "37%", size: "w-11 h-11", shape: "rounded-xl", delay: "2.9s" },
];

export function PortalEntryHub({
  agents,
  projects,
  tasks,
  financeEntries,
  persianDate,
  persianTime,
  saraAvatarUrl,
  onNavigate,
  onOpenSaraDrawer,
  onSelectAgentId,
}: PortalEntryHubProps) {
  const stagnantCount = useMemo(
    () =>
      projects.filter(
        (p) => p.progressPercent < 100 && getProjectStagnantDays(p) > 7
      ).length,
    [projects]
  );

  const openTasksCount = useMemo(
    () => tasks.filter((t) => t.status !== "done").length,
    [tasks]
  );

  const netToman = useMemo(() => {
    return financeEntries
      .filter((e) => e.currency === "تومان")
      .reduce(
        (sum, e) => sum + (e.entryType === "income" ? e.amount : -e.amount),
        0
      );
  }, [financeEntries]);

  const quickModules: Array<{
    tab: PortalTab;
    title: string;
    subtitle: string;
    icon: typeof LayoutDashboard;
    accent: string;
    coverImg?: string;
    badge?: string;
  }> = [
    {
      tab: "exec_dashboard",
      title: "داشبورد فرماندهی",
      subtitle: "چارت ۲۰ پروژه و آلارم رکود",
      icon: LayoutDashboard,
      accent: "from-emerald-500/30 via-emerald-950/30 to-slate-950",
      badge: stagnantCount > 0 ? `${stagnantCount.toLocaleString("fa-IR")} هشدار` : undefined,
    },
    {
      tab: "smart_video",
      title: "ویدیو هوشمند ۴×۱۵ ثانیه",
      subtitle: "۸ فریم سینمایی + تراز موزیک",
      icon: Clapperboard,
      accent: "from-cyan-500/30 via-slate-900/40 to-slate-950",
      coverImg: agents[3]?.avatarUrl,
    },
    {
      tab: "agents_hub",
      title: "ایستگاه ۱۰ متخصص",
      subtitle: "پوشه‌های سه‌بعدی تیم میلاد",
      icon: Bot,
      accent: "from-amber-500/25 via-slate-900/40 to-slate-950",
      coverImg: agents[1]?.avatarUrl,
    },
    {
      tab: "task_board",
      title: "برد تسک‌های روزانه",
      subtitle: "برچسب‌های آزاد + آینه‌سازی سارا",
      icon: FolderKanban,
      accent: "from-teal-500/25 via-slate-900/40 to-slate-950",
      badge: openTasksCount > 0 ? `${openTasksCount.toLocaleString("fa-IR")} باز` : undefined,
    },
    {
      tab: "suno",
      title: "استودیو موسیقی Suno",
      subtitle: "پرامپت آمارد و داوری شنیداری",
      icon: Disc3,
      accent: "from-amber-500/30 via-emerald-950/20 to-slate-950",
      coverImg: agents[2]?.avatarUrl,
    },
    {
      tab: "finance",
      title: "دفترچه مالی",
      subtitle: "ورود PDF، هزینه و درآمد",
      icon: Wallet,
      accent: "from-emerald-500/25 via-slate-900/40 to-slate-950",
      coverImg: agents[4]?.avatarUrl,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Cinematic Orbital Command Stage */}
      <section className="portal-3d-card portal-bg-grid relative overflow-hidden rounded-3xl p-5 sm:p-8 min-h-[430px] flex flex-col lg:flex-row items-center gap-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-500/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl"
          aria-hidden="true"
        />

        {/* Right Info & Live Persian Time */}
        <div className="relative z-10 flex-1 space-y-5 text-right w-full">
          <div className="inline-flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>اکوسیستم یکپارچه هوش مصنوعی میلاد سعادت</span>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              سلام میلاد جان، همه‌چیز تحت فرمان توئه
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              سارا و ۹ متخصص تیم منتظر دستور تو هستند. از اینجا مستقیم وارد داشبورد ۲۰ پروژه، برد تسک‌های روزانه، دفترچه مالی یا استودیو ویدیوی ۱ دقیقه‌ای شو.
            </p>
          </div>

          {/* Live Date / Clock + Real Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="portal-subsurface rounded-2xl p-3">
              <div className="text-[11px] text-slate-400">ساعت زنده</div>
              <div className="text-lg font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                {persianTime}
              </div>
              <div className="text-[10px] text-slate-500 truncate mt-0.5">
                {persianDate}
              </div>
            </div>
            <div className="portal-subsurface rounded-2xl p-3">
              <div className="text-[11px] text-slate-400">پروژه‌های ثبت‌شده</div>
              <div className="text-xl font-mono font-bold text-white tabular-nums mt-0.5">
                {projects.length.toLocaleString("fa-IR")}
              </div>
              {stagnantCount > 0 ? (
                <div className="text-[10px] text-rose-400 flex items-center gap-1 mt-0.5">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{stagnantCount.toLocaleString("fa-IR")} پروژه راکد</span>
                </div>
              ) : (
                <div className="text-[10px] text-emerald-400 mt-0.5">همه در حرکت</div>
              )}
            </div>
            <div className="portal-subsurface rounded-2xl p-3">
              <div className="text-[11px] text-slate-400">تسک‌های باز</div>
              <div className="text-xl font-mono font-bold text-amber-300 tabular-nums mt-0.5">
                {openTasksCount.toLocaleString("fa-IR")}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">تحت رصد سارا</div>
            </div>
            <div className="portal-subsurface rounded-2xl p-3">
              <div className="text-[11px] text-slate-400">تراز تومانی</div>
              <div
                className={`text-sm sm:text-base font-mono font-bold tabular-nums mt-1 ${
                  netToman >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {netToman.toLocaleString("fa-IR")}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">تومان</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenSaraDrawer}
              className="h-11 px-5 rounded-2xl bg-emerald-400 text-slate-950 font-extrabold text-sm hover:bg-emerald-300 transition-colors flex items-center gap-2.5 shadow-[0_10px_28px_rgba(16,185,129,0.3)]"
            >
              <img
                src={saraAvatarUrl}
                alt="سارا"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover ring-2 ring-slate-950/40"
              />
              <span>گفتگو با سارا (صوت و متن)</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("smart_video")}
              className="h-11 px-4 rounded-2xl bg-white/[0.06] border border-white/15 text-slate-100 font-bold text-sm hover:border-cyan-400/50 hover:bg-cyan-500/10 transition-colors flex items-center gap-2"
            >
              <Clapperboard className="w-4 h-4 text-cyan-300" />
              <span>ساخت ویدیو ۱ دقیقه‌ای</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="h-11 px-4 rounded-2xl bg-white/[0.04] border border-white/12 text-slate-200 font-semibold text-sm hover:border-amber-400/45 transition-colors flex items-center gap-2"
            >
              <Mic className="w-4 h-4 text-amber-300" />
              <span>مرکز کلون صدای میلاد</span>
            </button>
          </div>
        </div>

        {/* Left Orbital Stage: Milad Center + 10 Floating Specialist Nodes */}
        <div className="relative w-full max-w-[440px] aspect-square shrink-0 mx-auto">
          {/* Concentric Luminous Rings */}
          <div className="absolute inset-4 rounded-full border border-emerald-400/18 command-pulse-ring" />
          <div className="absolute inset-14 rounded-full border border-cyan-400/15" />
          <div className="absolute inset-24 rounded-full border border-amber-400/18" />

          {/* Milad Center Node */}
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-32 h-32 rounded-full overflow-hidden ring-2 ring-emerald-400/70 shadow-[0_0_48px_rgba(16,185,129,0.45)] group transition-transform hover:scale-105"
            title="کلون صدای میلاد سعادت"
          >
            <img
              src={MILAD_PORTRAIT_URL}
              alt="میلاد سعادت"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-6 pb-2 px-2 text-center">
              <div className="text-[11px] font-black text-white leading-none">
                میلاد سعادت
              </div>
              <div className="text-[9px] text-emerald-300 mt-0.5">هسته مرکزی</div>
            </div>
          </button>

          {/* Orbiting Agents (Sara + 9 Specialists) */}
          {agents.slice(0, 10).map((agent, idx) => {
            const pos = ORBIT_POSITIONS[idx];
            if (!pos) return null;
            const imgSrc = agent.isCommander ? saraAvatarUrl : agent.avatarUrl;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => {
                  if (agent.isCommander) {
                    onOpenSaraDrawer();
                  } else {
                    onSelectAgentId(agent.id);
                    onNavigate("agents_hub");
                  }
                }}
                style={{
                  top: pos.top,
                  left: pos.left,
                  animationDelay: pos.delay,
                  borderColor: agent.isCommander
                    ? "rgba(52, 211, 153, 0.85)"
                    : "rgba(255, 255, 255, 0.2)",
                }}
                className={`orbit-node-float absolute -translate-x-1/2 -translate-y-1/2 ${pos.size} ${pos.shape} overflow-hidden border-2 bg-[#081523] shadow-[0_12px_28px_rgba(0,0,0,0.85)] z-10 group transition-transform hover:scale-115 hover:z-30`}
                title={`${agent.nameFa} — ${agent.roleFa}`}
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={agent.nameFa}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center font-black text-lg text-white"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${agent.accentHex}88, #07101c 80%)`,
                    }}
                  >
                    {agent.monogramFa}
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1 py-0.5 text-[9px] font-bold text-white text-center truncate">
                  {agent.nameFa}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Visual Cover Launch Boxes (Instead of Plain List Links) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.tab}
              type="button"
              onClick={() => onNavigate(mod.tab)}
              className="portal-3d-folder rounded-2xl overflow-hidden text-right h-36 p-4 flex flex-col justify-between group"
            >
              {mod.coverImg && (
                <img
                  src={mod.coverImg}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-y-0 left-0 w-36 h-full object-cover opacity-35 studio-bg-fade pointer-events-none select-none transition-transform duration-300 group-hover:scale-105"
                />
              )}
              <div
                className={`absolute inset-0 bg-gradient-to-br ${mod.accent} pointer-events-none`}
              />

              <div className="relative z-10 flex items-center justify-between w-full">
                <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/15 flex items-center justify-center text-emerald-300 group-hover:bg-emerald-400 group-hover:text-slate-950 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                {mod.badge ? (
                  <span className="text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/35 px-2.5 py-0.5 rounded-lg">
                    {mod.badge}
                  </span>
                ) : (
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:-translate-x-1 transition-all" />
                )}
              </div>

              <div className="relative z-10">
                <h2 className="text-base font-extrabold text-white">{mod.title}</h2>
                <p className="text-xs text-slate-300 mt-0.5">{mod.subtitle}</p>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
