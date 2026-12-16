import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PERSIAN_INLINE_TAGS, type PersianInlineTag } from "../data/presets.ts";

interface TagsGuidePanelProps {
  onUseExampleInStudio?: (example: string) => void;
}

const CATEGORY_TITLES: Record<PersianInlineTag["category"], string> = {
  emotion: "احساسات و حالات روحی",
  delivery: "نحوه ادا و تغییر لحن",
  momentary: "تگ‌های لحظه‌ای (آه، خنده، مکث)",
};

export function TagsGuidePanel({ onUseExampleInStudio }: TagsGuidePanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (tag: PersianInlineTag) => {
    try {
      await navigator.clipboard.writeText(tag.tagText);
      setCopiedId(tag.id);
      setTimeout(() => setCopiedId((prev) => (prev === tag.id ? null : prev)), 1500);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const categories: PersianInlineTag["category"][] = [
    "emotion",
    "delivery",
    "momentary",
  ];

  const demoScript =
    "[خوشحال] سلام! امروز بالاخره خبر خوبمون رسید. [خنده کوتاه] [آه کشیدن] ولی راستش دیروز خیلی سخت گذشت [خیلی ناراحت] حس می‌کردم دیگه تموم شده [نفس عمیق] اما الان [امیدوار] دوباره پرقدرت برگشتیم [زمزمه کردن] و یه راز باحال براتون دارم.";

  return (
    <div className="space-y-6">
      <section className="portal-card-accent rounded-2xl p-6 space-y-4">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-white">
            راهنمای کامل تگ‌های لحن و حالات لحظه‌ای به فارسی
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            شما می‌توانید هرکدام از تگ‌های زیر را داخل کروشه و دقیقاً پیش از عبارت مورد نظر خود بنویسید یا در استودیو روی آن کلیک کنید تا مدل طراحی صدا در همان لحظه لحن، حس و تنفس گفتار را تغییر دهد.
          </p>
        </div>

        <div className="portal-subsurface rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-white">
              نمونه کاربردی ترکیب چند تگ در یک متن:
            </span>
            {onUseExampleInStudio && (
              <button
                type="button"
                onClick={() => onUseExampleInStudio(demoScript)}
                className="h-8 px-3.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                امتحان این نمونه در استودیو
              </button>
            )}
          </div>
          <p className="text-sm text-slate-200 leading-7">{demoScript}</p>
        </div>
      </section>

      {categories.map((cat) => {
        const items = PERSIAN_INLINE_TAGS.filter((t) => t.category === cat);
        return (
          <section
            key={cat}
            className="portal-card rounded-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-white/10">
              <h2 className="text-base font-bold text-white">
                {CATEGORY_TITLES[cat]}
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-[#07101C] text-xs font-semibold text-slate-400">
                    <th className="py-3 px-6">نام لحن</th>
                    <th className="py-3 px-6">تگ قابل درج در متن</th>
                    <th className="py-3 px-6">عملکرد در خروجی صوتی</th>
                    <th className="py-3 px-6 text-left">کپی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {items.map((tag) => (
                    <tr key={tag.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-6 font-semibold text-white whitespace-nowrap">
                        {tag.labelFa}
                      </td>
                      <td className="py-3.5 px-6 font-medium text-emerald-300 whitespace-nowrap">
                        {tag.tagText}
                      </td>
                      <td className="py-3.5 px-6 text-slate-300">
                        {tag.descriptionFa}
                      </td>
                      <td className="py-3.5 px-6 text-left">
                        <button
                          type="button"
                          onClick={() => handleCopy(tag)}
                          className="h-8 px-3 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {copiedId === tag.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>کپی شد</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>کپی تگ</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
