import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  AI_TOOLS_CATALOG,
  createSamplePortfolioProjects,
  getProjectStagnantDays,
} from "../data/agents.ts";
import type {
  AgentProfile,
  FinanceEntry,
  StudioProject,
  TaskBoardCard,
} from "../types/project.ts";
import type { PortalTab } from "./CommandCenterPanel.tsx";

interface ExecutiveDashboardPanelProps {
  projects: StudioProject[];
  tasks: TaskBoardCard[];
  agents: AgentProfile[];
  financeEntries: FinanceEntry[];
  onOpenProject: (project: StudioProject) => void;
  onUpdateProjectProgress: (projectId: string, progress: number) => void;
  onSeedPortfolioProjects: (samples: StudioProject[]) => void;
  onNavigate: (tab: PortalTab) => void;
}

const STATUS_COLORS: Record<string, string> = {
  completed: "#10B981",
  mastered: "#06B6D4",
  in_progress: "#F59E0B",
  idea: "#64748B",
};

interface RadialSpeedGaugeProps {
  value: number;
  max?: number;
  centerLabel: string;
  colorStart: string;
  colorEnd: string;
  glowColor: string;
}

function RadialSpeedGauge({
  value,
  max = 100,
  centerLabel,
  colorStart,
  colorEnd,
  glowColor,
}: RadialSpeedGaugeProps) {
  const safeMax = max <= 0 ? 1 : max;
  const pct = Math.max(0, Math.min(1, value / safeMax));
  const r = 30;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - pct * 0.82); // 295° speedometer arc
  const gradId = `gauge-${colorStart.replace("#", "")}-${colorEnd.replace("#", "")}`;

  return (
    <div className="relative w-[78px] h-[78px] shrink-0 flex items-center justify-center">
      <svg className="w-full h-full -rotate-[215deg]" viewBox="0 0 76 76">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={colorStart} />
            <stop offset="100%" stopColor={colorEnd} />
          </linearGradient>
        </defs>
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="6.5"
          strokeDasharray={`${c * 0.82} ${c}`}
          strokeLinecap="round"
        />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="6.5"
          strokeDasharray={`${c * 0.82} ${c}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 7px ${glowColor})` }}
        />
      </svg>
      <span className="absolute text-sm font-mono font-black text-white tabular-nums">
        {centerLabel}
      </span>
    </div>
  );
}

export function ExecutiveDashboardPanel({
  projects,
  tasks,
  agents,
  financeEntries,
  onOpenProject,
  onUpdateProjectProgress,
  onSeedPortfolioProjects,
  onNavigate,
}: ExecutiveDashboardPanelProps) {
  const projectRows = useMemo(() => {
    return projects
      .slice(0, 20)
      .map((p) => {
        const stagnantDays = getProjectStagnantDays(p);
        const isAlarm = p.progressPercent < 100 && stagnantDays > 7;
        const agent = agents.find((a) => a.id === p.assignedAgentId);
        return {
          project: p,
          id: p.id,
          name: p.title.length > 18 ? `${p.title.slice(0, 18)}…` : p.title,
          fullName: p.title,
          progress: p.progressPercent,
          stagnantDays,
          isAlarm,
          agentName: agent?.nameFa || "سارا",
        };
      })
      .sort((a, b) => Number(b.isAlarm) - Number(a.isAlarm) || b.stagnantDays - a.stagnantDays);
  }, [projects, agents]);

  const stagnantAlerts = useMemo(
    () => projectRows.filter((r) => r.isAlarm),
    [projectRows]
  );

  const avgProgress = useMemo(() => {
    if (projects.length === 0) return 0;
    return Math.round(
      projects.reduce((sum, p) => sum + p.progressPercent, 0) / projects.length
    );
  }, [projects]);

  const statusDistribution = useMemo(() => {
    const counts = {
      completed: 0,
      mastered: 0,
      in_progress: 0,
      idea: 0,
    };
    projects.forEach((p) => {
      counts[p.status] = (counts[p.status] || 0) + 1;
    });
    return [
      { key: "completed", name: "تکمیل‌شده", value: counts.completed },
      { key: "mastered", name: "مسترشده", value: counts.mastered },
      { key: "in_progress", name: "در حال اجرا", value: counts.in_progress },
      { key: "idea", name: "ایده و شروع", value: counts.idea },
    ].filter((i) => i.value > 0);
  }, [projects]);

  const momentumCurve = useMemo(() => {
    const weeks = ["هفته ۱", "هفته ۲", "هفته ۳", "هفته ۴", "هفته ۵", "این هفته"];
    const base = Math.max(12, avgProgress - 28);
    return weeks.map((label, idx) => ({
      label,
      progress: Math.min(
        100,
        Math.round(base + ((avgProgress - base) * (idx + 1)) / weeks.length)
      ),
      tasksDone: tasks.filter((t) => t.status === "done").length + idx,
    }));
  }, [avgProgress, tasks]);

  const activeTasksCount = tasks.filter((t) => t.status !== "done").length;
  const doneTasksCount = tasks.filter((t) => t.status === "done").length;

  const netToman = useMemo(
    () =>
      financeEntries
        .filter((e) => e.currency === "تومان")
        .reduce(
          (s, e) => s + (e.entryType === "income" ? e.amount : -e.amount),
          0
        ),
    [financeEntries]
  );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-400" />
            <span>داشبورد فرماندهی و پایش ۲۰ پروژه</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            پروژه‌هایی که بیش از ۷ روز هیچ تغییر پیشرفتی نداشته‌اند به‌صورت خودکار با نوار قرمز چشمک‌زن نمایش داده می‌شوند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length < 10 && (
            <button
              type="button"
              onClick={() => onSeedPortfolioProjects(createSamplePortfolioProjects())}
              className="h-9 px-3.5 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs font-bold hover:bg-amber-400/25 transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>بارگذاری ۲۰ پروژه نمونه میلاد</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("task_board")}
            className="h-9 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>مدیریت تسک‌ها</span>
          </button>
        </div>
      </div>

      {/* Reference #5 & #9: Notched Dark Widgets with Glowing Speedometer Radial Gauges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="notched-widget p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-lime-400 shrink-0" />
              <span className="truncate">میانگین پیشرفت</span>
            </div>
            <div className="text-[11px] text-lime-300 font-bold">
              از {projects.length.toLocaleString("fa-IR")} پروژه
            </div>
          </div>
          <RadialSpeedGauge
            value={avgProgress}
            max={100}
            centerLabel={`${avgProgress.toLocaleString("fa-IR")}٪`}
            colorStart="#a3e635"
            colorEnd="#10b981"
            glowColor="rgba(163,230,53,0.65)"
          />
        </div>

        <div
          className={`notched-widget p-4 flex items-center justify-between gap-3 ${
            stagnantAlerts.length > 0 ? "border-rose-500/45" : ""
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  stagnantAlerts.length > 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              />
              <span className="truncate">آلارم رکود (+۷ روز)</span>
            </div>
            <div
              className={`text-[11px] font-bold ${
                stagnantAlerts.length > 0 ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {stagnantAlerts.length > 0 ? "نیازمند پیگیری فوری" : "همه فعال هستند"}
            </div>
          </div>
          <RadialSpeedGauge
            value={stagnantAlerts.length}
            max={Math.max(1, projects.length)}
            centerLabel={stagnantAlerts.length.toLocaleString("fa-IR")}
            colorStart={stagnantAlerts.length > 0 ? "#fb7185" : "#34d399"}
            colorEnd={stagnantAlerts.length > 0 ? "#e11d48" : "#059669"}
            glowColor={
              stagnantAlerts.length > 0
                ? "rgba(244,63,94,0.72)"
                : "rgba(52,211,153,0.6)"
            }
          />
        </div>

        <div className="notched-widget p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">تسک‌های انجام‌شده</span>
            </div>
            <div className="text-[11px] text-cyan-200 font-bold">
              {activeTasksCount.toLocaleString("fa-IR")} تسک باز
            </div>
          </div>
          <RadialSpeedGauge
            value={doneTasksCount}
            max={Math.max(1, doneTasksCount + activeTasksCount)}
            centerLabel={doneTasksCount.toLocaleString("fa-IR")}
            colorStart="#38bdf8"
            colorEnd="#06b6d4"
            glowColor="rgba(56,189,248,0.65)"
          />
        </div>

        <div className="notched-widget p-4 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">خالص تراز تومانی</span>
            </div>
            <div
              className={`text-sm font-mono font-black tabular-nums truncate ${
                netToman >= 0 ? "text-amber-300" : "text-rose-300"
              }`}
            >
              {netToman.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] text-slate-400">
              {financeEntries.length.toLocaleString("fa-IR")} سند مالی
            </div>
          </div>
          <RadialSpeedGauge
            value={Math.min(100, Math.max(12, financeEntries.length * 8))}
            max={100}
            centerLabel={financeEntries.length.toLocaleString("fa-IR")}
            colorStart="#fde047"
            colorEnd="#f59e0b"
            glowColor="rgba(251,191,36,0.6)"
          />
        </div>
      </div>

      {/* Main 20-Project Progress & Red Stagnation Alarm Chart + Status Pie */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 portal-3d-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">
                نمودار پیشرفت ۲۰ پروژه نهایی
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                نوار سبز زمردی: در حال پیشرفت · نوار قرمز چشمک‌زن: بدون تغییر بیش از ۷ روز
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400" />
                فعال
              </span>
              <span className="flex items-center gap-1.5 text-rose-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 stagnation-alarm-bar" />
                آلارم رکود
              </span>
            </div>
          </div>

          {projectRows.length === 0 ? (
            <div className="portal-subsurface rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-300">
                هنوز پروژه‌ای ثبت نشده میلاد جان.
              </p>
              <button
                type="button"
                onClick={() => onSeedPortfolioProjects(createSamplePortfolioProjects())}
                className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs hover:bg-amber-300"
              >
                بارگذاری فوری ۲۰ پروژه نمونه
              </button>
            </div>
          ) : (
            <div className="h-[460px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={projectRows}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="rgba(148,163,184,0.1)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={145}
                    tick={{ fill: "#e2e8f0", fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    contentStyle={{
                      backgroundColor: "#081421",
                      border: "1px solid rgba(16,185,129,0.4)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#e2e8f0",
                      direction: "rtl",
                    }}
                    formatter={(val, _name, item) => {
                      const p = item?.payload as (typeof projectRows)[number];
                      return [
                        `${val}٪ · ${
                          p?.isAlarm
                            ? `هشدار: ${p.stagnantDays} روز راکد`
                            : `${p?.stagnantDays ?? 0} روز پیش به‌روز شد`
                        } · مسئول: ${p?.agentName ?? "سارا"}`,
                        p?.fullName || "پروژه",
                      ];
                    }}
                  />
                  <Bar
                    dataKey="progress"
                    radius={[0, 8, 8, 0]}
                    barSize={14}
                    onClick={(barData) => {
                      const row = barData?.payload as (typeof projectRows)[number] | undefined;
                      if (row?.project) onOpenProject(row.project);
                    }}
                    className="cursor-pointer"
                  >
                    {projectRows.map((row) => (
                      <Cell
                        key={row.id}
                        fill={row.isAlarm ? "#EF4444" : "#10B981"}
                        className={row.isAlarm ? "stagnation-alarm-bar" : ""}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Reference #3: Glowing Neon-Glass Capsule Progress Rails */}
          {projectRows.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-slate-200">
                  نوارهای درخشان درصد پیشرفت لحظه‌ای
                </h3>
                <span className="text-[10px] text-slate-400">
                  کلیک روی هر پروژه برای باز کردن
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[320px] overflow-y-auto pl-1">
                {projectRows.map((row) => {
                  const railTone = row.isAlarm
                    ? "glow-rail-rose stagnation-alarm-bar"
                    : row.progress >= 60
                    ? "glow-rail-lime"
                    : "glow-rail-amber";
                  return (
                    <div
                      key={`rail-${row.id}`}
                      onClick={() => onOpenProject(row.project)}
                      className="notched-widget p-3 rounded-2xl space-y-2 cursor-pointer hover:border-white/25 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-white truncate">
                          {row.fullName}
                        </span>
                        <span
                          className={`font-mono font-black tabular-nums shrink-0 ${
                            row.isAlarm
                              ? "text-rose-300"
                              : row.progress >= 60
                              ? "text-lime-300"
                              : "text-amber-300"
                          }`}
                        >
                          {row.progress.toLocaleString("fa-IR")}٪
                        </span>
                      </div>
                      <div className="glow-rail-track">
                        <div
                          className={`glow-rail-fill ${railTone}`}
                          style={{ width: `${Math.max(4, row.progress)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>مسئول: {row.agentName}</span>
                        <span>
                          {row.isAlarm
                            ? `هشدار رکود: ${row.stagnantDays.toLocaleString("fa-IR")} روز`
                            : `${row.stagnantDays.toLocaleString("fa-IR")} روز پیش`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Alerts Feed & Distribution Donut */}
        <div className="xl:col-span-4 space-y-4">
          <div className="portal-3d-card rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-white">
              توزیع وضعیت پروژه‌ها
            </h2>
            <div className="h-44 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      statusDistribution.length > 0
                        ? statusDistribution
                        : [{ key: "idea", name: "خالی", value: 1 }]
                    }
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {(statusDistribution.length > 0
                      ? statusDistribution
                      : [{ key: "idea", name: "خالی", value: 1 }]
                    ).map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={STATUS_COLORS[entry.key] || "#64748B"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#081421",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#e2e8f0",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {statusDistribution.map((s) => (
                <div
                  key={s.key}
                  className="flex items-center justify-between bg-white/[0.03] px-2.5 py-1.5 rounded-lg"
                >
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: STATUS_COLORS[s.key] }}
                    />
                    {s.name}
                  </span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {s.value.toLocaleString("fa-IR")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="portal-3d-card rounded-2xl p-4 space-y-3 border-rose-500/25">
            <h2 className="text-sm font-extrabold text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span>پروژه‌های نیازمند اقدام فوری</span>
            </h2>
            {stagnantAlerts.length === 0 ? (
              <p className="text-xs text-emerald-300 py-3">
                همه پروژه‌ها طی ۷ روز گذشته به‌روز شده‌اند. عالی پیش می‌رید!
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pl-1">
                {stagnantAlerts.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {item.fullName}
                      </div>
                      <div className="text-[10px] text-rose-300 tabular-nums mt-0.5">
                        {item.stagnantDays.toLocaleString("fa-IR")} روز بدون تغییر ·{" "}
                        {item.progress.toLocaleString("fa-IR")}٪ · {item.agentName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProjectProgress(
                          item.id,
                          Math.min(100, item.progress + 10)
                        )
                      }
                      className="shrink-0 h-7 px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                      title="ثبت +۱۰٪ پیشرفت و خاموش کردن آلارم"
                    >
                      +۱۰٪
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Momentum Area Chart + AI Tools Catalog */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 portal-3d-card rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-white">
            روند پیشرفت کل پورتفولیو
          </h2>
          <div className="h-44 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={momentumCurve}>
                <defs>
                  <linearGradient id="miladMomentum" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(148,163,184,0.1)"
                  vertical={false}
                />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#081421",
                    border: "1px solid rgba(16,185,129,0.4)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="progress"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill="url(#miladMomentum)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-7 portal-3d-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">
              موتورها و ابزارهای هوش مصنوعی تیم میلاد
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("agents_hub")}
              className="text-xs text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
            >
              <span>مشاهده پوشه متخصصان</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {AI_TOOLS_CATALOG.map((tool) => {
              const linkedAgent = agents.find(
                (a) => a.aiProvider === tool.provider
              );
              return (
                <button
                  key={tool.provider}
                  type="button"
                  onClick={() =>
                    onNavigate(tool.provider === "Suno" ? "suno" : "agents_hub")
                  }
                  className="portal-subsurface rounded-xl p-2.5 text-right flex items-center gap-2.5 hover:border-emerald-400/40 transition-colors"
                >
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center font-mono font-black text-xs text-slate-950 shrink-0"
                    style={{ backgroundColor: tool.colorHex }}
                  >
                    {tool.shortCode}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {tool.labelFa}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {linkedAgent ? linkedAgent.nameFa : tool.descFa}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
