import { useState } from "react";
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  FolderOpen,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  Type,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { AppSettings } from "../types/project.ts";
import type { VoiceProfile } from "../types/voice.ts";

interface SettingsPanelProps {
  settings: AppSettings;
  profiles: VoiceProfile[];
  isOnline: boolean;
  driveConnected: boolean;
  isSyncingCloud: boolean;
  onCloudPush: () => Promise<void> | void;
  onCloudPull: () => Promise<void> | void;
  onUpdateSettings: (next: AppSettings) => void;
  onDeleteProfile: (id: string) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onOpenDriveTab: () => void;
}

export function SettingsPanel({
  settings,
  profiles,
  isOnline,
  driveConnected,
  isSyncingCloud,
  onCloudPush,
  onCloudPull,
  onUpdateSettings,
  onDeleteProfile,
  onClearAllData,
  onOpenDriveTab,
}: SettingsPanelProps) {
  const [mcpCheckMessage, setMcpCheckMessage] = useState<string | null>(null);
  const [mcpCheckOk, setMcpCheckOk] = useState<boolean>(true);
  const [checkingMcp, setCheckingMcp] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteProfileId, setConfirmDeleteProfileId] = useState<string | null>(
    null
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const testMcpStatus = async () => {
    setCheckingMcp(true);
    setMcpCheckMessage(null);
    try {
      if (settings.sunoMcpUrl.trim()) {
        const res = await fetch("/api/suno/test-mcp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mcpUrl: settings.sunoMcpUrl.trim() }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          messageFa?: string;
        };
        setMcpCheckOk(Boolean(data.ok));
        setMcpCheckMessage(
          data.messageFa ||
            (data.ok
              ? "اتصال پل Suno MCP برقرار شد."
              : "پاسخی از سرور Suno MCP دریافت نشد.")
        );
      } else {
        const res = await fetch("/api/suno/status");
        const data = (await res.json()) as {
          serverMcpConfigured?: boolean;
          messageFa?: string;
        };
        setMcpCheckOk(Boolean(data.serverMcpConfigured));
        setMcpCheckMessage(data.messageFa || "وضعیت بررسی شد.");
      }
    } catch {
      setMcpCheckOk(false);
      setMcpCheckMessage("خطا در بررسی وضعیت ارتباط سرور.");
    } finally {
      setCheckingMcp(false);
    }
  };

  const handleSaveNotice = (next: AppSettings) => {
    onUpdateSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <section className="portal-card-accent rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <Sliders className="w-4 h-4" />
            <span>تنظیمات پورتال، حریم صدا و مدیریت پل Suno MCP</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-white">
            خوانایی قلم، کیفیت خروجی، رضایت مالکیت صدا و پاکسازی داده‌ها
          </h1>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          {savedNotice && (
            <span className="text-emerald-300 font-bold flex items-center gap-1">
              <Check className="w-4 h-4" />
              <span>ذخیره شد</span>
            </span>
          )}
          <div
            className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-semibold ${
              isOnline
                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                : "border-rose-400/40 bg-rose-500/15 text-rose-200"
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? "آنلاین و آماده پردازش" : "آفلاین (دسترسی فقط محلی)"}</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Typography & Export Quality */}
        <section className="portal-card portal-3d-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <Type className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-bold text-white">نمایش فارسی و خروجی صدا</h2>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              اندازه قلم فارسی برای مطالعه راحت‌تر ترانه‌ها
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#050A12] border border-white/10">
              {[
                { id: "compact", label: "فشرده" },
                { id: "standard", label: "استاندارد پورتال" },
                { id: "large", label: "درشت و خوانا" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    handleSaveNotice({
                      ...settings,
                      persianFontScale: opt.id as AppSettings["persianFontScale"],
                    })
                  }
                  className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                    settings.persianFontScale === opt.id
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-300">
                فرمت پیش‌فرض خروجی
              </span>
              <select
                value={settings.defaultExportFormat}
                onChange={(e) =>
                  handleSaveNotice({
                    ...settings,
                    defaultExportFormat: e.target.value as "wav" | "mp3",
                  })
                }
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
              >
                <option value="wav">WAV (بی‌افت و استودیویی)</option>
                <option value="mp3">MP3 (کم‌حجم و اشتراک‌گذاری)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-300">
                نرخ نمونه‌برداری مسترینگ
              </span>
              <select
                value={settings.defaultExportQuality}
                onChange={(e) =>
                  handleSaveNotice({
                    ...settings,
                    defaultExportQuality: e.target.value as
                      | "studio_48k"
                      | "standard_44k",
                  })
                }
                className="w-full h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs text-white"
              >
                <option value="studio_48k">48 kHz استودیویی (پیشنهادی ویدئو)</option>
                <option value="standard_44k">44.1 kHz استاندارد موزیک</option>
              </select>
            </div>
          </div>

          {/* Suno MCP Bridge URL + Google Drive */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
              <Link2 className="w-4 h-4" />
              <span>نشانی سرور Suno MCP Bridge (اختیاری)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              اگر سرور شخصی Suno MCP خود را روی کامپیوتر یا هاست HTTPS بالا آورده‌اید، نشانی Webhook/API آن را اینجا وارد کنید تا دکمه ساخت مستقیماً به همان متصل شود.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="url"
                dir="ltr"
                value={settings.sunoMcpUrl}
                onChange={(e) =>
                  handleSaveNotice({ ...settings, sunoMcpUrl: e.target.value })
                }
                placeholder="https://your-suno-mcp-bridge.example/generate"
                className="flex-1 h-10 px-3 rounded-xl bg-[#060D17] border border-white/15 text-xs font-mono text-white"
              />
              <button
                type="button"
                onClick={testMcpStatus}
                disabled={checkingMcp}
                className="h-10 px-3.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkingMcp ? "animate-spin" : ""}`}
                />
                <span>بررسی اتصال</span>
              </button>
            </div>
            {mcpCheckMessage && (
              <p
                className={`text-[11px] leading-relaxed ${
                  mcpCheckOk ? "text-emerald-300" : "text-amber-300"
                }`}
              >
                {mcpCheckMessage}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-cyan-400" />
                  <span>همگام‌سازی ابری گوگل درایو بین دستگاه‌ها</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {driveConnected
                    ? settings.lastCloudSyncAt
                      ? `متصل · آخرین ذخیره ابری: ${new Date(settings.lastCloudSyncAt).toLocaleString("fa-IR")}`
                      : "متصل به گوگل درایو و آماده همگام‌سازی پروژه‌ها"
                    : "در حال حاضر متصل نیست"}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenDriveTab}
                className="h-9 px-3.5 rounded-xl border border-white/15 bg-white/[0.04] text-xs font-semibold text-white hover:bg-white/[0.09] flex items-center gap-1.5 shrink-0"
              >
                <FolderOpen className="w-4 h-4 text-cyan-400" />
                <span>مدیریت درایو</span>
              </button>
            </div>

            <label className="portal-subsurface rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-200">
                  همگام‌سازی خودکار با گوگل درایو
                </div>
                <div className="text-[11px] text-slate-400">
                  ذخیره خودکار پروژه‌ها و کتابخانه روی فایل ابری اختصاصی در گوگل درایو
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.cloudSyncAutoEnabled)}
                onChange={(e) =>
                  handleSaveNotice({
                    ...settings,
                    cloudSyncAutoEnabled: e.target.checked,
                  })
                }
                className="accent-emerald-400 w-4 h-4 shrink-0"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onCloudPush()}
                disabled={!driveConnected || isSyncingCloud}
                className="h-9 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold hover:bg-emerald-500/25 disabled:opacity-45 flex items-center gap-1.5"
              >
                {isSyncingCloud ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>ارسال نسخه فعلی به ابر درایو</span>
              </button>
              <button
                type="button"
                onClick={() => void onCloudPull()}
                disabled={!driveConnected || isSyncingCloud}
                className="h-9 px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 disabled:opacity-45 flex items-center gap-1.5"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>دریافت و ادغام از ابر درایو</span>
              </button>
            </div>
          </div>
        </section>

        {/* Voice Privacy, Explicit Consent & Full Profile Deletion */}
        <section className="portal-card portal-3d-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-bold text-white">
              حریم صدا، رضایت مالکیت و حذف کامل پروفایل‌ها
            </h2>
          </div>

          <label className="portal-subsurface rounded-xl p-3.5 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.consentConfirmedByMilad}
              onChange={(e) =>
                handleSaveNotice({
                  ...settings,
                  consentConfirmedByMilad: e.target.checked,
                })
              }
              className="accent-emerald-400 w-4 h-4 mt-0.5 shrink-0"
            />
            <div className="space-y-1">
              <div className="text-xs font-bold text-emerald-200">
                تعهدنامه حریم صدا و اجازه رسمی صاحب صدا فعال باشد
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {settings.consentNoteFa}
              </p>
            </div>
          </label>

          {/* Cloned Profiles Management & Deletion */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">
                پروفایل‌های صدای کلون‌شده ({profiles.length.toLocaleString("fa-IR")})
              </span>
            </div>

            {profiles.length === 0 ? (
              <div className="portal-subsurface rounded-xl p-4 text-center text-xs text-slate-400">
                هیچ پروفایل کلون‌شده‌ای در حافظه مرورگر ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="portal-subsurface rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        هسته: {p.baseVoice}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProfileId(p.id)}
                      className="h-8 px-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-200 text-[11px] font-bold hover:bg-rose-500/20 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف کامل پروفایل</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-400">
              امکان پاکسازی کامل تمام پروفایل‌ها، پروژه‌ها و گالری محلی
            </div>
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="h-9 px-3.5 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-bold hover:bg-rose-500/25 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>پاک‌کردن کامل داده‌های محلی</span>
            </button>
          </div>
        </section>
      </div>

      {/* Confirm Delete Single Voice Profile Modal */}
      {confirmDeleteProfileId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="portal-card rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-white">
              حذف کامل پروفایل صدا؟
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              اطلاعات این پروفایل صوتی و تنظیمات آکوستیک آن برای همیشه از حافظه پاک خواهد شد.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProfileId(null)}
                className="h-9 px-3.5 rounded-xl border border-white/15 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteProfileId;
                  setConfirmDeleteProfileId(null);
                  void onDeleteProfile(id);
                }}
                className="h-9 px-4 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400"
              >
                حذف کامل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear All Studio Data Modal */}
      {confirmClearAll && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="portal-card rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="text-base font-extrabold text-white">
              پاکسازی کامل حافظه استودیو؟
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              تمام پروژه‌ها، صداهای کلون‌شده و فایل‌های گالری پاک می‌شوند. آیا مطمئن هستید؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="h-9 px-3.5 rounded-xl border border-white/15 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearAll(false);
                  void onClearAllData();
                }}
                className="h-9 px-4 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-400"
              >
                پاک‌کردن همه داده‌ها
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
