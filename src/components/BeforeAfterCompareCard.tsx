import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import type { SunoBeforeAfterComparison } from "../types/project.ts";

interface BeforeAfterCompareCardProps {
  comparison: SunoBeforeAfterComparison;
  titleFa?: string;
}

export function BeforeAfterCompareCard({
  comparison,
  titleFa = "مقایسه دو رنگ قبل و بعد توسط جمینای ۴",
}: BeforeAfterCompareCardProps) {
  const deltaTotal = comparison.afterTotal100 - comparison.beforeTotal100;

  return (
    <div className="portal-3d-card rounded-2xl p-5 space-y-4 border-emerald-400/25">
      {/* Header & Score Totals */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500/25 via-slate-900 to-emerald-500/25 border border-white/15 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white">{titleFa}</h3>
            <div className="flex items-center gap-3 text-[11px] mt-0.5">
              <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block shadow-[0_0_8px_rgba(244,63,94,0.65)]" />
                {comparison.beforeLabelFa}
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
                {comparison.afterLabelFa}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-center">
            <div className="text-[10px] text-rose-300">امتیاز قبل</div>
            <div className="text-sm font-extrabold font-mono text-rose-200 tabular-nums">
              {comparison.beforeTotal100} / 100
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-center">
            <div className="text-[10px] text-emerald-300">امتیاز بعد</div>
            <div className="text-sm font-extrabold font-mono text-emerald-200 tabular-nums">
              {comparison.afterTotal100} / 100
            </div>
          </div>

          <div
            className={`px-3 py-1.5 rounded-xl border text-center ${
              deltaTotal >= 0
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                : "bg-rose-500/20 border-rose-500/50 text-rose-200"
            }`}
          >
            <div className="text-[10px]">تغییر خالص</div>
            <div className="text-sm font-extrabold font-mono tabular-nums" dir="ltr">
              {deltaTotal >= 0 ? `+${deltaTotal}` : deltaTotal}
            </div>
          </div>
        </div>
      </div>

      {/* Regression Alert Banner */}
      {comparison.hasRegression ? (
        <div
          role="alert"
          className="p-3.5 rounded-xl border-2 border-rose-500/70 bg-rose-500/15 text-rose-100 flex items-start gap-2.5 shadow-[0_0_24px_rgba(244,63,94,0.22)]"
        >
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <div className="font-extrabold text-rose-200">
              هشدار افت کیفیت در نسخه جدید!
            </div>
            <p className="leading-relaxed text-rose-100/90">{comparison.verdictFa}</p>
          </div>
        </div>
      ) : (
        <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-100 flex items-start gap-2.5 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{comparison.verdictFa}</p>
        </div>
      )}

      {/* Combined Red vs Green Dual-Bar Comparison Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[11px] text-slate-400">
              <th className="py-2 pl-3 font-semibold">معیار فنی و شنیداری</th>
              <th className="py-2 px-3 font-semibold w-[46%]">
                نمودار دو رنگ (قرمز: قبل · سبز: بعد — مقیاس ۰ تا ۱۰)
              </th>
              <th className="py-2 px-2 font-semibold text-center">قبل</th>
              <th className="py-2 px-2 font-semibold text-center">بعد</th>
              <th className="py-2 pr-3 font-semibold">یادداشت داور جمینای ۴</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {comparison.criteria.map((c) => {
              const beforePct = Math.max(4, Math.min(100, (c.beforeScore10 / 10) * 100));
              const afterPct = Math.max(4, Math.min(100, (c.afterScore10 / 10) * 100));
              const dropped = c.afterScore10 < c.beforeScore10;

              return (
                <tr
                  key={c.id}
                  className={dropped ? "bg-rose-500/[0.06]" : "hover:bg-white/[0.02]"}
                >
                  <td className="py-3 pl-3 font-bold text-white whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span>{c.labelFa}</span>
                      {dropped && (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-rose-400 shrink-0"
                          aria-label="افت امتیاز نسبت به نسخه قبل"
                        />
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="space-y-1.5" dir="ltr">
                      {/* Red Bar: Before */}
                      <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden relative">
                        <div
                          style={{ width: `${beforePct}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.45)] transition-all duration-300"
                        />
                      </div>
                      {/* Green Bar: After */}
                      <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden relative">
                        <div
                          style={{ width: `${afterPct}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.5)] transition-all duration-300"
                        />
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-2 text-center font-mono font-bold text-rose-300 tabular-nums">
                    {c.beforeScore10.toFixed(1)}
                  </td>

                  <td
                    className={`py-3 px-2 text-center font-mono font-bold tabular-nums ${
                      dropped ? "text-rose-300" : "text-emerald-300"
                    }`}
                  >
                    {c.afterScore10.toFixed(1)}
                  </td>

                  <td className="py-3 pr-3 text-[11px] text-slate-300 leading-relaxed min-w-[180px]">
                    {c.noteFa}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
