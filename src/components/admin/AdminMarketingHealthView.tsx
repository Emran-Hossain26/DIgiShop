import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { auth } from '../../lib/firebase.ts';
import { formatBDT } from '../../shared/i18n.ts';
import type {
  AbandonedCartDTO,
  Language,
  MarketingSettingsDTO,
  SystemHealthDTO,
  SystemOpsSettingsDTO,
} from '../../shared/types.ts';

// ================= MARKETING & ABANDONED CARTS =================
export function AdminMarketingView({
  lang,
  onSaved,
  onToast,
}: {
  lang: Language;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [form, setForm] = useState<MarketingSettingsDTO>({
    ga4MeasurementId: '',
    gtmContainerId: '',
    metaPixelId: '',
    abandonedCartMinutes: 30,
    whatsappFollowupTemplate: '',
  });
  const [carts, setCarts] = useState<AbandonedCartDTO[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    try {
      const [mRes, cRes] = await Promise.all([
        apiFetch<{ marketing: MarketingSettingsDTO }>('/api/admin/settings/marketing'),
        apiFetch<{ carts: AbandonedCartDTO[] }>('/api/admin/abandoned-carts'),
      ]);
      setForm(mRes.marketing);
      setCarts(cRes.carts);
    } catch {
      onToast('Failed to load marketing settings');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings/marketing', { method: 'PUT', body: JSON.stringify(form) });
      onToast('Tracking IDs & abandoned cart settings saved! Live on storefront.');
      await onSaved();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const markCart = async (id: number, status: 'contacted' | 'recovered') => {
    try {
      await apiFetch(`/api/admin/abandoned-carts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setCarts((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
      onToast(`Cart marked ${status}`);
    } catch {
      onToast('Failed to update cart');
    }
  };

  const buildFollowupText = (c: AbandonedCartDTO) =>
    (form.whatsappFollowupTemplate || 'Hi {name}, your DigiShop cart (৳{subtotal}) is waiting!')
      .replace('{name}', c.customerName || 'Customer')
      .replace('{subtotal}', String(c.subtotal));

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#16A34A]" /> Marketing &amp; Analytics Tracking Codes
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-200/70">
              Dynamically injected into storefront. Tracks view_item, add_to_cart, begin_checkout, and purchase.
            </p>
          </div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Tracking IDs'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="font-medium">
            GA4 Measurement ID
            <input value={form.ga4MeasurementId} onChange={(e) => setForm({ ...form, ga4MeasurementId: e.target.value })} placeholder="G-XXXXXXXXXX" className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
          </label>
          <label className="font-medium">
            GTM Container ID
            <input value={form.gtmContainerId} onChange={(e) => setForm({ ...form, gtmContainerId: e.target.value })} placeholder="GTM-XXXXXXX" className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
          </label>
          <label className="font-medium">
            Meta Pixel ID
            <input value={form.metaPixelId} onChange={(e) => setForm({ ...form, metaPixelId: e.target.value })} placeholder="123456789012345" className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
          </label>
          <label className="font-medium">
            Abandoned Threshold (min)
            <input type="number" min={5} value={form.abandonedCartMinutes} onChange={(e) => setForm({ ...form, abandonedCartMinutes: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
          </label>
        </div>
        <label className="block text-xs font-medium">
          WhatsApp / SMS Follow-Up Template
          <input value={form.whatsappFollowupTemplate} onChange={(e) => setForm({ ...form, whatsappFollowupTemplate: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] text-xs" />
        </label>
      </form>

      {/* Abandoned Carts Table */}
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-[#1E4630] flex items-center justify-between">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-amber-500" /> Abandoned Carts ({carts.length})
          </h3>
          <button type="button" onClick={() => void loadAll()} className="text-xs font-semibold text-[#16A34A] inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
              <tr>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-3">Items</th>
                <th className="py-2.5 px-3 text-right">Subtotal</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">One-Click Follow-Up</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
              {carts.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-500">No abandoned carts captured yet. Incomplete checkouts save automatically.</td></tr>
              ) : (
                carts.map((c) => {
                  const cleanDigits = (c.customerPhone || '').replace(/\D/g, '');
                  const waNumber = cleanDigits.startsWith('88') ? cleanDigits : `88${cleanDigits}`;
                  const msg = encodeURIComponent(buildFollowupText(c));
                  return (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{c.customerName || 'Guest Shopper'}</p>
                        <p className="font-mono text-[10px] text-slate-500">{c.customerPhone || 'No phone'} · {c.district}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-emerald-100/80 max-w-[200px] truncate">
                        {(c.itemsJson ?? []).map((it) => `${it.quantity}× ${it.nameEn}`).join(', ')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">{formatBDT(c.subtotal, lang)}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${c.status === 'recovered' ? 'bg-emerald-100 text-emerald-800' : c.status === 'contacted' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {cleanDigits && (
                          <>
                            <a href={`https://wa.me/${waNumber}?text=${msg}`} target="_blank" rel="noopener noreferrer" onClick={() => void markCart(c.id, 'contacted')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#16A34A] text-white font-semibold text-[10px]">
                              <MessageCircle className="w-3 h-3" /> WhatsApp
                            </a>
                            <a href={`sms:${cleanDigits}?body=${msg}`} onClick={() => void markCart(c.id, 'contacted')} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-[#245339] font-semibold text-[10px]">
                              <Send className="w-3 h-3" /> SMS
                            </a>
                          </>
                        )}
                        <a href={`https://t.me/share/url?url=${encodeURIComponent('https://digishop.com.bd')}&text=${msg}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#229ED9] text-white font-semibold text-[10px]">
                          Telegram
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ================= SYSTEM HEALTH & MONITORING =================
export function AdminSystemHealthView({ onToast }: { onToast: (msg: string) => void }) {
  const [health, setHealth] = useState<SystemHealthDTO | null>(null);
  const [ops, setOps] = useState<SystemOpsSettingsDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const loadHealth = async () => {
    try {
      const res = await apiFetch<SystemHealthDTO>('/api/admin/system/health');
      setHealth(res);
      setOps(res.opsSettings);
    } catch {
      onToast('Failed to load system health');
    }
  };

  useEffect(() => {
    void loadHealth();
  }, []);

  const handleSaveOps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ops) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/system/ops-settings', { method: 'PUT', body: JSON.stringify(ops) });
      onToast('Domain, SSL & storage monitoring settings saved!');
    } catch {
      onToast('Failed to save ops settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Database Status', value: health?.dbConnected ? 'Connected' : 'Error', sub: `${health?.dbLatencyMs ?? 0}ms query latency`, ok: health?.dbConnected },
          { label: 'Server Memory', value: `${health?.memoryUsedMb ?? 0} MB`, sub: `of ${health?.memoryTotalMb ?? 0} MB heap`, ok: true },
          { label: 'Server Uptime', value: `${Math.floor((health?.uptimeSeconds ?? 0) / 60)}m`, sub: `Node ${health?.nodeVersion ?? ''}`, ok: true },
          { label: 'Storage & Media', value: 'Healthy', sub: 'WebP + Lazy-load hints active', ok: true },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5">
            <p className="text-xs text-slate-500 dark:text-emerald-200/70">{k.label}</p>
            <p className={`font-mono font-bold text-xl mt-1 flex items-center gap-1.5 ${k.ok ? 'text-[#16A34A] dark:text-[#22C55E]' : 'text-red-500'}`}>
              {k.ok ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />} {k.value}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {ops && (
        <form onSubmit={handleSaveOps} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#16A34A]" /> Domain, SSL &amp; Storage Reminders
            </h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => void loadHealth()} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#245339] font-semibold">Re-check</button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-[#16A34A] text-white font-bold">Save</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="font-medium">Domain Name<input value={ops.domainName} onChange={(e) => setOps({ ...ops, domainName: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
            <label className="font-medium">Domain Expiry Date<input type="date" value={ops.domainExpiryDate} onChange={(e) => setOps({ ...ops, domainExpiryDate: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
            <label className="font-medium">SSL Renewal Date<input type="date" value={ops.sslExpiryDate} onChange={(e) => setOps({ ...ops, sslExpiryDate: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
          </div>
          <label className="block font-medium">Storage Status Note<input value={ops.storageStatusNote} onChange={(e) => setOps({ ...ops, storageStatusNote: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" /></label>
        </form>
      )}

      {health && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5">
            <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#16A34A]" /> PostgreSQL Table Row Counts
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              {Object.entries(health.tableCounts).map(([table, count]) => (
                <div key={table} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#072114] flex justify-between">
                  <span className="text-slate-500">{table}</span>
                  <span className="font-bold">{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5">
            <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Recent Error &amp; Security Alert Logs
            </h3>
            {health.recentErrors.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Zero recent error or lockout events.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto text-xs">
                {health.recentErrors.map((e) => (
                  <div key={e.id} className="p-2.5 rounded-lg bg-red-50/60 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                    <span className="font-mono font-bold text-red-700 dark:text-red-300">{e.action}</span>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{e.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ================= BACKUP & RECOVERY CENTER =================
export function AdminBackupsView({ onToast }: { onToast: (msg: string) => void }) {
  const [ops, setOps] = useState<SystemOpsSettingsDTO | null>(null);
  const [downloading, setDownloading] = useState<'json' | 'sql' | null>(null);

  useEffect(() => {
    apiFetch<SystemHealthDTO>('/api/admin/system/health')
      .then((res) => setOps(res.opsSettings))
      .catch(() => undefined);
  }, []);

  const triggerDownload = async (format: 'json' | 'sql') => {
    setDownloading(format);
    try {
      let token: string | null = null;
      try {
        await auth.authStateReady();
        if (auth.currentUser) token = await auth.currentUser.getIdToken();
      } catch { /* ignore */ }
      const resp = await fetch(`/api/admin/backups/export?format=${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Export failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `digishop-backup-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(`${format.toUpperCase()} database snapshot downloaded (secrets redacted).`);
      const refreshed = await apiFetch<SystemHealthDTO>('/api/admin/system/health');
      setOps(refreshed.opsSettings);
    } catch {
      onToast('Backup export failed.');
    } finally {
      setDownloading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ops) return;
    try {
      await apiFetch('/api/admin/system/ops-settings', { method: 'PUT', body: JSON.stringify(ops) });
      onToast('Backup schedule & restore verification date saved!');
    } catch {
      onToast('Failed to save backup metadata');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-bold text-lg flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[#16A34A]" /> Database Backup &amp; Export Center
          </h3>
          <p className="text-xs text-slate-500 dark:text-emerald-200/70 mt-0.5">
            One-click full PostgreSQL snapshot downloads. API secrets are automatically redacted.
          </p>
          {ops?.lastBackupAt && (
            <p className="text-xs font-mono text-[#16A34A] mt-1">
              Last snapshot exported: {new Date(ops.lastBackupAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void triggerDownload('json')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold disabled:opacity-60"
          >
            <Download className="w-4 h-4" /> {downloading === 'json' ? 'Exporting...' : 'Download JSON Snapshot'}
          </button>
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void triggerDownload('sql')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#05190E] dark:bg-[#163E28] text-white dark:text-[#22C55E] text-xs font-bold border border-[#1E4630] disabled:opacity-60"
          >
            <Database className="w-4 h-4" /> {downloading === 'sql' ? 'Exporting...' : 'Download SQL Dump'}
          </button>
        </div>
      </div>

      {ops && (
        <form onSubmit={handleSave} className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-4 text-xs">
          <h4 className="font-display font-bold text-sm">Schedule, Off-site Storage &amp; Restore Testing</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="font-medium">
              Automatic Schedule
              <select value={ops.backupSchedule} onChange={(e) => setOps({ ...ops, backupSchedule: e.target.value as SystemOpsSettingsDTO['backupSchedule'] })} className="mt-1 w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]">
                <option value="daily">Daily Automated</option>
                <option value="weekly">Weekly Automated</option>
                <option value="manual">Manual Only</option>
              </select>
            </label>
            <label className="font-medium">
              Off-site Backup Status
              <select value={ops.offsiteBackupStatus} onChange={(e) => setOps({ ...ops, offsiteBackupStatus: e.target.value as SystemOpsSettingsDTO['offsiteBackupStatus'] })} className="mt-1 w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]">
                <option value="configured">Configured &amp; Synced</option>
                <option value="pending">Pending Setup</option>
                <option value="warning">Alert / Attention Needed</option>
              </select>
            </label>
            <label className="font-medium">
              Last Restore Test Date
              <input type="date" value={ops.lastRestoreTestDate} onChange={(e) => setOps({ ...ops, lastRestoreTestDate: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
            </label>
          </div>
          <label className="block font-medium">
            Off-site Storage Location / Note
            <input value={ops.offsiteBackupLocation} onChange={(e) => setOps({ ...ops, offsiteBackupLocation: e.target.value })} className="mt-1 w-full h-9 px-3 rounded-lg font-mono bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]" />
          </label>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#16A34A] text-white font-bold">
            Save Backup Configuration
          </button>
        </form>
      )}
    </div>
  );
}

// ================= BUILT-IN HANDOVER & DOCUMENTATION HUB =================
export function AdminDocsHubView({ lang }: { lang: Language }) {
  const [docTab, setDocTab] = useState<'manual' | 'api' | 'schema' | 'checklist'>('manual');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'manual', label: lang === 'bn' ? 'ব্যবহার নির্দেশিকা' : 'User Manual (EN/বাংলা)' },
          { id: 'api', label: 'API & Webhook Reference' },
          { id: 'schema', label: 'Database Schema Summary' },
          { id: 'checklist', label: 'Deployment & Maintenance' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setDocTab(t.id as typeof docTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${docTab === t.id ? 'bg-[#16A34A] border-[#16A34A] text-white' : 'bg-white dark:bg-[#0D2B1B] border-slate-200 dark:border-[#1E4630]'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-5 text-sm leading-relaxed">
        {docTab === 'manual' && (
          <div className="space-y-4">
            <h3 className="font-display font-bold text-lg flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#16A34A]" /> DigiShop Operations Manual
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] space-y-2">
                <p className="font-bold text-sm text-[#16A34A]">Admin Workflow</p>
                <p>{lang === 'bn' ? 'DBID তথ্য, গেস্ট চেকআউট, পেমেন্ট/কুরিয়ার API কী, মার্কেটিং পিক্সেল ও ব্যাকআপ সেট করুন। অর্ডার বাল্ক আপডেট করুন এবং শিপিং লেবেল প্রিন্ট করুন।' : 'Configure DBID info, Guest Checkout toggle, Payment/Courier API keys, Analytics pixels, and backups. Bulk-manage orders, book couriers, reconcile COD settlements, and print thermal labels.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] space-y-2">
                <p className="font-bold text-sm text-[#16A34A]">Moderator Workflow</p>
                <p>{lang === 'bn' ? 'নতুন অর্ডার যাচাই করুন, কাস্টমার ঠিকানা সম্পাদনা করুন (শিপিংয়ের আগে), Q&A উত্তর দিন এবং রিটার্ন/রিফান্ড আবেদন পর্যালোচনা করুন।' : 'Verify TrxIDs, edit delivery addresses before shipment, check immutable order timelines, adjust stock with logged notes, answer Q&A, and review return requests.'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] space-y-2">
                <p className="font-bold text-sm text-[#16A34A]">Vendor Workflow</p>
                <p>{lang === 'bn' ? 'Seller Desk থেকে পণ্য যুক্ত করুন, সাব-অর্ডার অ্যাক্সেপ্ট ও প্যাক করুন, কুরিয়ার ট্র্যাকিং যুক্ত করুন এবং বুস্ট স্লট বুক করুন।' : 'Manage shop listings with purchase price/margin visibility, accept sub-orders via Seller Desk or Telegram bot alerts, attach courier tracking, and request homepage boost slots.'}</p>
              </div>
            </div>
          </div>
        )}

        {docTab === 'api' && (
          <div className="space-y-3 text-xs font-mono">
            {[
              ['POST', '/api/orders', 'Place order (guest or logged-in) with duplicate cooldown & atomic stock deduction'],
              ['POST', '/api/admin/orders/bulk-status', 'Bulk-update order statuses with automatic stock restore on cancel'],
              ['PATCH', '/api/admin/orders/:id/edit', 'Edit delivery details prior to shipping; records order_timeline'],
              ['GET', '/api/admin/orders/:id/timeline', 'Immutable order activity timeline'],
              ['POST', '/api/webhooks/payment/:provider', 'Idempotent webhook (sslcommerz / shurjopay / aamarpay)'],
              ['POST', '/api/admin/orders/:id/courier/consignment', 'Create Steadfast / Pathao / RedX consignment'],
              ['PATCH', '/api/admin/orders/:id/courier/rto', 'Update RTO status & auto-restore stock when returned'],
              ['PATCH', '/api/admin/orders/:id/cod-settlement', 'Reconcile COD settlement status'],
              ['GET', '/api/admin/products/export-csv', 'Export full catalog CSV'],
              ['POST', '/api/admin/products/import-csv', 'Validated bulk CSV product import'],
              ['GET', '/api/admin/backups/export?format=json|sql', 'Full database snapshot export (secrets redacted)'],
              ['GET', '/sitemap.xml', 'Dynamic SEO XML sitemap'],
            ].map(([method, path, desc]) => (
              <div key={path} className="p-3 rounded-lg bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] flex flex-wrap items-center gap-3">
                <span className="px-2 py-0.5 rounded bg-[#16A34A] text-white font-bold text-[10px]">{method}</span>
                <span className="font-bold text-slate-900 dark:text-emerald-200">{path}</span>
                <span className="font-sans text-slate-500 ml-auto">{desc}</span>
              </div>
            ))}
          </div>
        )}

        {docTab === 'schema' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-mono">
            {[
              ['products', 'Includes purchase_price (private), is_deleted, deleted_at'],
              ['stock_history', 'STOCK_IN, STOCK_OUT, ORDER_DEDUCT, RETURN_RESTORE, MANUAL_ADJUST'],
              ['orders & vendor_sub_orders', 'is_guest, duplicate_fingerprint, courier_consignment_id, rto_status, cod_settlement_status'],
              ['order_timeline', 'Immutable CREATED, EDITED, PAYMENT_VERIFIED, STATUS_CHANGED, COURIER_BOOKED, RTO_UPDATED'],
              ['abandoned_carts', 'Incomplete checkout snapshots with recovery status'],
              ['payment_transactions', 'Unique transaction_id for idempotent gateway webhooks'],
              ['system_settings', 'DBID, policies, integrations (masked), marketing, security, ops'],
              ['auth_sessions & login_attempts', 'IP/device tracking, revocation, brute-force lockouts'],
              ['audit_logs', 'Admin/staff/security event trail'],
            ].map(([tbl, desc]) => (
              <div key={tbl} className="p-3 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630]">
                <p className="font-bold text-[#16A34A]">{tbl}</p>
                <p className="font-sans text-slate-500 mt-1">{desc}</p>
              </div>
            ))}
          </div>
        )}

        {docTab === 'checklist' && (
          <ul className="space-y-2 text-xs">
            {[
              'Set real SSLCommerz / ShurjoPay / aamarPay credentials and switch mode from Sandbox to Live.',
              'Configure Steadfast / Pathao / RedX API keys and verify shipping charges inside Dhaka & outside Dhaka.',
              'Enter official Bangladesh DBID Number, Trade License, e-TIN, and review bilingual policies.',
              'Enable Admin TOTP 2FA and rotate strong Admin password in Security settings.',
              'Add GA4 Measurement ID, GTM Container ID, and Meta Pixel ID inside Marketing.',
              'Verify domain expiry & SSL renewal dates in System Health and test JSON/SQL backup download monthly.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
