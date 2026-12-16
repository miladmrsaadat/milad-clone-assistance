import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Sparkles, Trash2, Wand2 } from "lucide-react";
import {
  PERSIAN_INLINE_TAGS,
  type PersianInlineTag,
} from "../data/presets.ts";

interface SmartToneEditorProps {
  value: string;
  onChange: (next: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  compact?: boolean;
}

type CategoryFilter = "all" | PersianInlineTag["category"];

const CATEGORY_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: "all", label: "همه لحن‌ها" },
  { id: "emotion", label: "احساسات" },
  { id: "delivery", label: "نحوه ادا" },
  { id: "momentary", label: "لحظه‌ای (مکث و نفس)" },
];

export function SmartToneEditor({
  value,
  onChange,
  rows = 6,
  maxLength = 4000,
  placeholder = "متن خود را بنویسید... برای باز شدن منوی سریع لحن‌ها کلید / را بزنید یا بخشی از متن را انتخاب کنید.",
  compact = false,
}: SmartToneEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [slashRange, setSlashRange] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
    selectedText: string;
  } | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const visibleTags = useMemo(() => {
    if (category === "all") return PERSIAN_INLINE_TAGS;
    return PERSIAN_INLINE_TAGS.filter((t) => t.category === category);
  }, [category]);

  const slashMatches = useMemo(() => {
    if (!slashRange) return [];
    const q = slashRange.query.trim().toLowerCase();
    if (!q) return PERSIAN_INLINE_TAGS;
    return PERSIAN_INLINE_TAGS.filter(
      (t) =>
        t.labelFa.toLowerCase().includes(q) ||
        t.tagText.toLowerCase().includes(q) ||
        t.descriptionFa.toLowerCase().includes(q)
    );
  }, [slashRange]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [slashRange?.query]);

  const detectSlashAndSelection = (
    nextText: string,
    cursorStart: number,
    cursorEnd: number
  ) => {
    if (cursorStart !== cursorEnd) {
      const selected = nextText.slice(cursorStart, cursorEnd).trim();
      setSelectionRange(
        selected.length > 0
          ? { start: cursorStart, end: cursorEnd, selectedText: selected }
          : null
      );
      setSlashRange(null);
      return;
    }

    setSelectionRange(null);

    // Look backward from cursor for '/' or '[' trigger within current token (max 24 chars, no newline)
    const beforeCursor = nextText.slice(0, cursorStart);
    const match = beforeCursor.match(/(?:^|\s)([/\[])([^\s/\[\]\n]{0,20})$/);
    if (match) {
      const triggerLen = match[1].length + match[2].length;
      setSlashRange({
        start: cursorStart - triggerLen,
        end: cursorStart,
        query: match[2],
      });
    } else {
      setSlashRange(null);
    }
  };

  const applyTag = (tag: PersianInlineTag) => {
    const el = textareaRef.current;

    // Mode 1: Replace active /query
    if (slashRange) {
      const before = value.slice(0, slashRange.start);
      const after = value.slice(slashRange.end);
      const needsSpace = after.length > 0 && !/^\s/.test(after);
      const inserted = `${tag.tagText}${needsSpace ? " " : ""}`;
      const next = before + inserted + after;
      onChange(next);
      setSlashRange(null);

      requestAnimationFrame(() => {
        if (!el) return;
        el.focus();
        const pos = before.length + inserted.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }

    // Mode 2: Wrap currently selected phrase (for words written earlier!)
    if (selectionRange && selectionRange.end > selectionRange.start) {
      const before = value.slice(0, selectionRange.start);
      const rawSelected = value.slice(selectionRange.start, selectionRange.end);
      const after = value.slice(selectionRange.end);

      const isMomentary = tag.category === "momentary";
      const wrapped = isMomentary
        ? `${tag.tagText} ${rawSelected}`
        : `${tag.tagText} ${rawSelected.trim()} [لحن عادی]`;

      const next = before + wrapped + after;
      onChange(next);
      setSelectionRange(null);

      requestAnimationFrame(() => {
        if (!el) return;
        el.focus();
        const pos = before.length + wrapped.length;
        el.setSelectionRange(pos, pos);
      });
      return;
    }

    // Mode 3: Insert at current cursor
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const inserted = `${needsLeadingSpace ? " " : ""}${tag.tagText} `;
    const next = before + inserted + after;
    onChange(next);

    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!slashRange || slashMatches.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % slashMatches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx(
        (prev) => (prev - 1 + slashMatches.length) % slashMatches.length
      );
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      applyTag(slashMatches[highlightedIdx] || slashMatches[0]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setSlashRange(null);
    }
  };

  return (
    <div className="space-y-3 relative">
      {/* Sleek Categorized Quick-Tone Toolbar */}
      <div className="portal-subsurface rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Wand2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-semibold text-white">
              {selectionRange
                ? "متن انتخاب شده: روی یک لحن کلیک کنید تا روی همین عبارت اعمال شود"
                : "تولبار هوشمند لحن‌ها (کلید / حین تایپ یا انتخاب عبارت)"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#040911] border border-white/10 rounded-lg">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  category === tab.id
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selection Mode Banner */}
        {selectionRange && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200">
            <span className="truncate">
              اعمال لحن روی: «{selectionRange.selectedText.slice(0, 48)}
              {selectionRange.selectedText.length > 48 ? "..." : ""}»
            </span>
            <span className="text-[11px] text-emerald-300/80 shrink-0">
              انتخاب لحن از لیست زیر
            </span>
          </div>
        )}

        {/* Horizontal/Wrapped Sleek Tone Ribbon */}
        <div
          className={`flex flex-wrap gap-1.5 ${
            compact ? "max-h-20 overflow-y-auto" : ""
          }`}
        >
          {visibleTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onMouseDown={(e) => {
                // Keep textarea selection intact when clicking a tone button!
                e.preventDefault();
                applyTag(tag);
              }}
              title={tag.descriptionFa}
              className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-all whitespace-nowrap ${
                selectionRange
                  ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/25"
                  : "border-white/10 bg-[#0B1523] text-slate-200 hover:border-emerald-400/60 hover:text-emerald-300"
              }`}
            >
              {tag.labelFa}
            </button>
          ))}
        </div>
      </div>

      {/* Textarea + Live Floating "/" Command Palette */}
      <div className="relative">
        {slashRange && (
          <div
            role="listbox"
            aria-label="فهرست سریع لحن‌ها"
            className="absolute bottom-full mb-2 right-0 left-0 z-40 rounded-xl bg-[#07131D]/98 border border-emerald-400/40 shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-md p-2 space-y-1.5 max-h-60 overflow-y-auto"
          >
            <div className="flex items-center justify-between px-2 py-1 text-[11px] text-emerald-300 border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  انتخاب سریع لحن{" "}
                  {slashRange.query ? `برای «${slashRange.query}»` : ""}
                </span>
              </div>
              <span className="text-slate-400 font-mono">Enter / Esc</span>
            </div>

            {slashMatches.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400">
                لحنی با این عنوان پیدا نشد.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {slashMatches.map((tag, idx) => {
                  const active = idx === highlightedIdx;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyTag(tag);
                      }}
                      className={`px-3 py-2 rounded-lg text-right flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? "bg-emerald-500/20 border border-emerald-400/50 text-white"
                          : "bg-white/[0.02] border border-transparent text-slate-300 hover:bg-white/[0.06]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {tag.labelFa}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {tag.descriptionFa}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-emerald-300 shrink-0">
                        {tag.tagText}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <textarea
          ref={textareaRef}
          dir="auto"
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal);
            detectSlashAndSelection(
              nextVal,
              e.target.selectionStart ?? nextVal.length,
              e.target.selectionEnd ?? nextVal.length
            );
          }}
          onSelect={(e) => {
            const target = e.currentTarget;
            detectSlashAndSelection(
              target.value,
              target.selectionStart ?? 0,
              target.selectionEnd ?? 0
            );
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-xl border border-white/10 bg-[#060E18] p-4 text-sm text-slate-100 leading-7 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 mt-1.5 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              {value.length.toLocaleString("fa-IR")} /{" "}
              {maxLength.toLocaleString("fa-IR")} کاراکتر
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-500">
              نکته: برای منوی سریع لحن‌ها کلید <code className="text-emerald-300">/</code> را تایپ کنید
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange("");
              setSlashRange(null);
              setSelectionRange(null);
            }}
            disabled={!value}
            className="text-xs text-slate-400 hover:text-rose-400 disabled:opacity-40 flex items-center gap-1 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>پاک کردن متن</span>
          </button>
        </div>
      </div>
    </div>
  );
}
