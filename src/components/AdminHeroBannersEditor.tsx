import { Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import type { BannerBadgeType, BannerDTO } from '../shared/types.ts';

interface AdminHeroBannersEditorProps {
  banners: BannerDTO[];
  onChange: (next: BannerDTO[]) => void;
  onSaveBanner: (banner: BannerDTO) => Promise<void>;
  onCreateBanner: () => Promise<void>;
  onDeleteBanner: (id: number) => Promise<void>;
}

const BADGE_OPTIONS: Array<{ value: BannerBadgeType; label: string; style: string }> = [
  { value: 'official', label: 'Official Campaign', style: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  { value: 'seasonal', label: 'Seasonal Combo', style: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30' },
  { value: 'vendor', label: 'Vendor Promo', style: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30' },
  { value: 'sponsored', label: 'Sponsored Seller', style: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
];

export function AdminHeroBannersEditor({
  banners,
  onChange,
  onSaveBanner,
  onCreateBanner,
  onDeleteBanner,
}: AdminHeroBannersEditorProps) {
  const patchLocal = (idx: number, patch: Partial<BannerDTO>) => {
    const next = [...banners];
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Hero Carousel Banners ({banners.filter((b) => b.isActive).length} Active / {banners.length} Total)
          </h2>
          <p className="text-xs text-slate-500">
            Manage official DigiShop campaigns, seasonal combo offers, and paid vendor promotions. Ordered by priority (lowest number first).
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateBanner}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Campaign Slide
        </button>
      </div>

      <div className="space-y-4">
        {banners.map((b, idx) => {
          const badgeMeta = BADGE_OPTIONS.find((opt) => opt.value === (b.badgeType ?? 'official')) ?? BADGE_OPTIONS[0];
          return (
            <div
              key={b.id}
              className={`p-4 sm:p-5 rounded-2xl border space-y-4 transition-colors ${
                b.isActive
                  ? 'bg-white dark:bg-[#0D2B1B] border-slate-200 dark:border-[#1A3E2A]'
                  : 'bg-slate-50 dark:bg-[#072114]/70 border-slate-200/70 dark:border-[#1A3E2A]/60 opacity-85'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1A3E2A]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-slate-600 dark:text-emerald-200">
                    #{String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badgeMeta.style}`}>
                    {badgeMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => patchLocal(idx, { isActive: !b.isActive })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      b.isActive
                        ? 'bg-[#DCFCE7] border-[#16A34A] text-[#05190E] dark:bg-[#16A34A]/20 dark:text-[#4ADE80]'
                        : 'bg-slate-100 dark:bg-[#0D2B1B] border-slate-300 dark:border-[#1A3E2A] text-slate-500'
                    }`}
                  >
                    {b.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    {b.isActive ? 'Active' : 'Hidden'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDeleteBanner(b.id)}
                    aria-label={`Delete slide ${idx + 1}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveBanner(b)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Slide
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-3 space-y-2">
                  <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[#05190E] border border-[#1A3E2A]">
                    <img
                      src={b.imageUrl}
                      alt={b.titleEn}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                  <label className="block text-[11px] text-slate-500">
                    Image URL
                    <input
                      value={b.imageUrl}
                      onChange={(e) => patchLocal(idx, { imageUrl: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono text-[11px] bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                </div>

                <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <label className="block text-slate-500">
                    Badge Type
                    <select
                      value={b.badgeType ?? 'official'}
                      onChange={(e) => patchLocal(idx, { badgeType: e.target.value as BannerBadgeType })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] text-slate-900 dark:text-white"
                    >
                      {BADGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-slate-500">
                    Priority Order
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={b.sortOrder}
                      onChange={(e) => patchLocal(idx, { sortOrder: Number(e.target.value) })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Primary Link Target
                    <input
                      value={b.ctaTarget}
                      onChange={(e) => patchLocal(idx, { ctaTarget: e.target.value })}
                      placeholder="all, ip-camera, product:slug"
                      className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Secondary Link Target
                    <input
                      value={b.secondaryCtaTarget}
                      onChange={(e) => patchLocal(idx, { secondaryCtaTarget: e.target.value })}
                      placeholder="computer-it-gear, deals"
                      className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>

                  <label className="block text-slate-500">
                    Badge / Kicker (EN)
                    <input
                      value={b.kickerEn}
                      onChange={(e) => patchLocal(idx, { kickerEn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Badge / Kicker (বাংলা)
                    <input
                      value={b.kickerBn}
                      onChange={(e) => patchLocal(idx, { kickerBn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Highlight Note (EN)
                    <input
                      value={b.discountNoteEn}
                      onChange={(e) => patchLocal(idx, { discountNoteEn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Highlight Note (বাংলা)
                    <input
                      value={b.discountNoteBn}
                      onChange={(e) => patchLocal(idx, { discountNoteBn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>

                  <label className="block sm:col-span-2 text-slate-500">
                    Title (EN)
                    <input
                      value={b.titleEn}
                      onChange={(e) => patchLocal(idx, { titleEn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] font-medium"
                    />
                  </label>
                  <label className="block sm:col-span-2 text-slate-500">
                    Title (বাংলা)
                    <input
                      value={b.titleBn}
                      onChange={(e) => patchLocal(idx, { titleBn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] font-medium"
                    />
                  </label>

                  <label className="block sm:col-span-2 text-slate-500">
                    Subtitle (EN)
                    <textarea
                      rows={2}
                      value={b.subtitleEn}
                      onChange={(e) => patchLocal(idx, { subtitleEn: e.target.value })}
                      className="mt-1 w-full p-2 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block sm:col-span-2 text-slate-500">
                    Subtitle (বাংলা)
                    <textarea
                      rows={2}
                      value={b.subtitleBn}
                      onChange={(e) => patchLocal(idx, { subtitleBn: e.target.value })}
                      className="mt-1 w-full p-2 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>

                  <label className="block text-slate-500">
                    Primary CTA (EN)
                    <input
                      value={b.ctaLabelEn}
                      onChange={(e) => patchLocal(idx, { ctaLabelEn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Primary CTA (বাংলা)
                    <input
                      value={b.ctaLabelBn}
                      onChange={(e) => patchLocal(idx, { ctaLabelBn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Secondary CTA (EN)
                    <input
                      value={b.secondaryCtaLabelEn}
                      onChange={(e) => patchLocal(idx, { secondaryCtaLabelEn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                  <label className="block text-slate-500">
                    Secondary CTA (বাংলা)
                    <input
                      value={b.secondaryCtaLabelBn}
                      onChange={(e) => patchLocal(idx, { secondaryCtaLabelBn: e.target.value })}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A]"
                    />
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
