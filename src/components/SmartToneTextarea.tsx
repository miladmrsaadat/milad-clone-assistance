import { useEffect, useMemo, useRef, useState } from "react";
import { Command, Sparkles, Tag, Wand2, X } from "lucide-react";
import { PERSIAN_INLINE_TAGS, type PersianInlineTag } from "../data/presets.ts";

interface SmartToneTextareaProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  compact?: boolean;
  onRegisterInsert?: (insertFn: (tagText: string) => void) => void;
}

type CategoryTab = "all" | PersianInlineTag["category"];

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: "all", label: "همه لحن‌ها" },
  { id: "emotion", label: "احساسات" },
  { id: "delivery", label: "نحوه ادا" },
  { id: "momentary", label: "تنفس و مکث" },
];

const CATEGORY_ACCENT: Record<PersianInlineTag["category"], string> = {
  emotion: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  delivery: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  momentary: "text-amber-300 border-amber-500/30 bg-amber-500/10",
};

const CATEGORY_DOT: Record<PersianInlineTag["category"], string> = {
  emotion: "bg-emerald-400",
  delivery: "bg-cyan-400",
  momentary: "bg-amber-400",
};

export function SmartToneTextarea({
  value,
  onChange,
  placeholder,
  rows = 6,
  maxLength = 4000,
  compact = false,
  onRegisterInsert,
}: SmartToneTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [activeCategory, setActiveCategory] = useState<CategoryTab>("all");
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
    text: string;
  } | null>(null);
  const [wrapSelectionMode, setWrapSelectionMode] = useState<"wrap" | "prefix">("wrap");

  // Slash / Bracket / @ inline tone command menu state
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [triggerStart, setTriggerStart] = useState<number | null>(null);
  const [triggerQuery, setTriggerQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);

  const visibleRibbonTags = useMemo(() => {
    if (activeCategory === "all") return PERSIAN_INLINE_TAGS;
    return PERSIAN_INLINE_TAGS.filter((t) => t.category === activeCategory);
  }, [activeCategory]);

  const paletteTags = useMemo(() => {
    const q = triggerQuery.trim().toLowerCase();
    const base =
      activeCategory === "all"
        ? PERSIAN_INLINE_TAGS
        : PERSIAN_INLINE_TAGS.filter((t) => t.category === activeCategory);
    if (!q) return base;
    return base.filter(
      (t) =>
        t.labelFa.toLowerCase().includes(q) ||
        t.tagText.toLowerCase().includes(q) ||
        t.descriptionFa.toLowerCase().includes(q)
    );
  }, [triggerQuery, activeCategory]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [triggerQuery, paletteOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPaletteOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const syncSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) {
      const selected = value.slice(start, end);
      if (selected.trim().length > 0) {
        setSelectionRange({ start, end, text: selected });
        return;
      }
    }
    setSelectionRange(null);
  };

  const applyTag = (tag: PersianInlineTag) => {
    const el = textareaRef.current;

    // 1. If palette was opened by typing "/", "@", or "["
    if (paletteOpen && triggerStart !== null && el) {
      const cursor = el.selectionStart ?? value.length;
      const before = value.slice(0, triggerStart);
      const after = value.slice(cursor);
      const needsSpace = before.length > 0 && !/\s$/.test(before);
      const inserted = `${needsSpace ? " " : ""}${tag.tagText} `;
      const next = before + inserted + after;
      onChange(next);
      setPaletteOpen(false);
      setTriggerStart(null);
      setTriggerQuery("");

      requestAnimationFrame(() => {
        el.focus();
        const pos = before.length + inserted.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }

    // 2. If user highlighted text (apply tone specifically to that selected phrase!)
    if (selectionRange && selectionRange.end > selectionRange.start) {
      const before = value.slice(0, selectionRange.start);
      const selected = value.slice(selectionRange.start, selectionRange.end);
      const after = value.slice(selectionRange.end);
      const leadingSpace = before.length > 0 && !/\s$/.test(before) ? " " : "";
      const trailingSpace = after.length > 0 && !/^\s/.test(after) ? " " : "";

      const isMomentary = tag.category === "momentary" || tag.id === "reset_tone";
      let replacement = "";
      if (isMomentary || wrapSelectionMode === "prefix") {
        replacement = `${leadingSpace}${tag.tagText} ${selected.trim()}${trailingSpace}`;
      } else {
        replacement = `${leadingSpace}${tag.tagText} ${selected.trim()} [لحن عادی]${trailingSpace}`;
      }

      const next = before + replacement + after;
      onChange(next);
      setSelectionRange(null);

      requestAnimationFrame(() => {
        if (!el) return;
        el.focus();
        const pos = before.length + replacement.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }

    // 3. Standard insert at cursor
    if (!el) {
      onChange(value ? `${value} ${tag.tagText} ` : `${tag.tagText} `);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const inserted = `${needsSpace ? " " : ""}${tag.tagText} `;
    const next = before + inserted + after;
    onChange(next);
    setPaletteOpen(false);

    requestAnimationFrame(() => {
      el.focus();
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  useEffect(() => {
    if (!onRegisterInsert) return;
    onRegisterInsert((tagText: string) => {
      const found =
        PERSIAN_INLINE_TAGS.find((t) => t.tagText === tagText) || {
          id: tagText,
          labelFa: tagText,
          tagText,
          category: "emotion" as const,
          descriptionFa: "",
        };
      applyTag(found);
    });
  });

  const handleTextChange = (nextVal: string) => {
    onChange(nextVal);
    const el = textareaRef.current;
    if (!el) return;

    requestAnimationFrame(() => {
      const cursor = el.selectionStart ?? nextVal.length;
      const beforeCursor = nextVal.slice(0, cursor);
      // Detect trigger character "/", "@", or "[" with up to 18 chars query without newline or closing bracket
      const match = beforeCursor.match(/(?:^|\s)([\/@\[])([^\s\]\n]{0,18})$/);
      if (match) {
        const triggerSymbol = match[1];
        const queryText = match[2] || "";
        const symPos = beforeCursor.lastIndexOf(triggerSymbol);
        setTriggerStart(symPos);
        setTriggerQuery(queryText);
        setPaletteOpen(true);
      } else if (paletteOpen && triggerStart !== null) {
        setPaletteOpen(false);
        setTriggerStart(null);
        setTriggerQuery("");
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+Space opens the tone command palette manually at cursor
    if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
      e.preventDefault();
      const cursor = textareaRef.current?.selectionStart ?? value.length;
      setTriggerStart(cursor);
      setTriggerQuery("");
      setPaletteOpen((prev) => !prev);
      return;
    }

    if (!paletteOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((prev) =>
        paletteTags.length > 0 ? (prev + 1) % paletteTags.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) =>
        paletteTags.length > 0
          ? (prev - 1 + paletteTags.length) % paletteTags.length
          : 0
      );
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (paletteTags.length > 0) {
        e.preventDefault();
        const chosen = paletteTags[highlightIndex] || paletteTags[0];
        applyTag(chosen);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setPaletteOpen(false);
      setTriggerStart(null);
      setTriggerQuery("");
    }
  };

  const openManualPalette = () => {
    const el = textareaRef.current;
    const cursor = el?.selectionStart ?? value.length;
    setTriggerStart(cursor);
    setTriggerQuery("");
    setPaletteOpen((prev) => !prev);
    el?.focus();
  };

  return (
    <div ref={containerRef} className="relative space-y-2.5">
      {/* Sleek Tone Ribbon Toolbar */}
      <div className="portal-subsurface rounded-xl p-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openManualPalette}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                paletteOpen
                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                  : "bg-[#0B1626] border-white/10 text-slate-200 hover:border-emerald-400/40"
              }`}
            >
              <Command className="w-3 h-3 text-emerald-400" />
              <span>فهرست سریع لحن (کلید / یا [)</span>
            </button>

            <span className="hidden sm:inline text-[11px] text-slate-400">
              در متن <code className="text-emerald-300 font-mono">/</code> یا{" "}
              <code className="text-emerald-300 font-mono">[</code> بزنید یا عبارتی را انتخاب کنید
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#040810] border border-white/10 rounded-lg">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeCategory === tab.id
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Categorized Clickable Tone Chips */}
        <div
          className={`flex flex-wrap gap-1.5 ${
            compact ? "max-h-[68px] overflow-y-auto pr-0.5" : ""
          }`}
        >
          {visibleRibbonTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => applyTag(tag)}
              title={tag.descriptionFa}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-all hover:brightness-125 flex items-center gap-1.5 whitespace-nowrap ${
                CATEGORY_ACCENT[tag.category]
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${CATEGORY_DOT[tag.category]}`} />
              <span>{tag.labelFa}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Floating Selection Tone Bar — activates whenever user selects any word or phrase */}
      {selectionRange && (
        <div className="rounded-xl border border-amber-400/40 bg-gradient-to-l from-[#1A160B]/95 via-[#0B1826]/95 to-[#08131E]/95 px-3 py-2.5 shadow-[0_10px_28px_rgba(245,158,11,0.18)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Wand2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-xs font-bold text-amber-200 whitespace-nowrap">
              تغییر لحن برای عبارت انتخاب‌شده:
            </span>
            <span className="text-xs text-slate-300 truncate max-w-[190px]">
              «{selectionRange.text}»
            </span>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#050A12] border border-white/10">
            <button
              type="button"
              onClick={() => setWrapSelectionMode("wrap")}
              className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors whitespace-nowrap ${
                wrapSelectionMode === "wrap"
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              فقط همین عبارت + بازگشت
            </button>
            <button
              type="button"
              onClick={() => setWrapSelectionMode("prefix")}
              className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors whitespace-nowrap ${
                wrapSelectionMode === "prefix"
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              ادامه متن با این لحن
            </button>
          </div>
        </div>
      )}

      {/* Textarea + Slash Command Popover */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          dir="auto"
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onSelect={syncSelection}
          onMouseUp={syncSelection}
          onKeyUp={syncSelection}
          placeholder={placeholder}
          className="w-full rounded-xl border border-white/12 bg-[#060D17] p-3.5 text-sm text-slate-100 leading-7 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60 resize-y"
        />

        {/* Floating Inline Command Palette when "/" "@" "[" or Ctrl+Space is active */}
        {paletteOpen && (
          <div
            role="listbox"
            aria-label="فهرست انتخاب سریع لحن"
            className="absolute z-40 left-2 right-2 bottom-full mb-2 rounded-2xl border border-emerald-400/35 bg-[#07111E]/98 backdrop-blur-xl shadow-[0_18px_50px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#091828]">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>انتخاب سریع لحن و حالت صدا</span>
                {triggerQuery && (
                  <span className="font-mono text-emerald-300 text-[11px]">
                    «{triggerQuery}»
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPaletteOpen(false);
                  setTriggerStart(null);
                  setTriggerQuery("");
                }}
                aria-label="بستن فهرست لحن"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {paletteTags.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                لحنی با این عبارت پیدا نشد.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                {paletteTags.map((tag, idx) => {
                  const isHighlighted = idx === highlightIndex;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyTag(tag);
                      }}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      className={`px-3 py-2 rounded-xl text-right transition-colors flex items-center justify-between gap-2 ${
                        isHighlighted
                          ? "bg-emerald-500/20 border border-emerald-400/40 text-white"
                          : "border border-transparent hover:bg-white/[0.05] text-slate-200"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              CATEGORY_DOT[tag.category]
                            }`}
                          />
                          <span>{tag.labelFa}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {tag.descriptionFa}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                        {tag.tagText}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="px-3.5 py-1.5 border-t border-white/10 bg-[#050B14] flex items-center justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3 text-emerald-400" />
                با کلیدهای بالا/پایین انتخاب و با Enter درج کنید
              </span>
              <span>ESC برای بستن</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
