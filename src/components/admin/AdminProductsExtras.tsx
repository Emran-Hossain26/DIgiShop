import { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  History,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { auth } from '../../lib/firebase.ts';
import type {
  OrderDTO,
  OrderTimelineDTO,
  ProductDTO,
  StockHistoryDTO,
} from '../../shared/types.ts';

// ================= STOCK HISTORY & TRASH =================
export function AdminStockHistoryPanel({ onToast }: { onToast: (msg: string) => void }) {
  const [rows, setRows] = useState<StockHistoryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ history: StockHistoryDTO[] }>('/api/admin/stock-history')
      .then((res) => setRows(res.history))
      .catch(() => onToast('Failed to load stock history'))
      .finally(() => setLoading(false));
  }, [onToast]);

  if (loading) return <div className="p-6 text-xs text-slate-500">Loading stock history ledger...</div>;

  return (
    <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-x-auto">
      <table className="w-full text-left text-xs min-w-[680px]">
        <thead className="bg-slate-50 dark:bg-[#072114] text-slate-500 uppercase border-b border-slate-200 dark:border-[#1E4630]">
          <tr>
            <th className="py-3 px-4">Product / SKU</th>
            <th className="py-3 px-3">Event</th>
            <th className="py-3 px-3 text-right">Change</th>
            <th className="py-3 px-3 text-right">Stock</th>
            <th className="py-3 px-3">User / Note</th>
            <th className="py-3 px-4 text-right">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-[#1E4630]">
          {rows.length === 0 ? (
            <tr><td colSpan={6} className="py-8 text-center text-slate-500">No stock ledger entries yet.</td></tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id}>
                <td className="py-2.5 px-4 font-semibold">{r.productNameEn}<span className="block font-mono text-[10px] text-slate-500">{r.sku}</span></td>
                <td className="py-2.5 px-3"><span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#072114] font-mono text-[10px] font-bold">{r.changeType}</span></td>
                <td className={`py-2.5 px-3 text-right font-mono font-bold ${r.qtyChange >= 0 ? 'text-[#16A34A]' : 'text-red-500'}`}>
                  {r.qtyChange >= 0 ? `+${r.qtyChange}` : r.qtyChange}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-500">{r.previousQty} → <strong className="text-slate-900 dark:text-white">{r.newQty}</strong></td>
                <td className="py-2.5 px-3"><span className="font-semibold">{r.actorName}</span><span className="block text-[10px] text-slate-500">{r.note}</span></td>
                <td className="py-2.5 px-4 text-right text-slate-500">{new Date(r.createdAt).toLocaleString()}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function AdminTrashPanel({
  onRestored,
  onToast,
}: {
  onRestored: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [items, setItems] = useState<ProductDTO[]>([]);

  const loadTrash = async () => {
    try {
      const res = await apiFetch<{ products: ProductDTO[] }>('/api/admin/products/trash');
      setItems(res.products);
    } catch {
      onToast('Failed to load deleted products');
    }
  };

  useEffect(() => {
    void loadTrash();
  }, []);

  const restore = async (id: number) => {
    try {
      await apiFetch(`/api/admin/products/${id}/restore`, { method: 'POST' });
      onToast('Product restored from Trash!');
      await loadTrash();
      await onRestored();
    } catch {
      onToast('Restore failed');
    }
  };

  return (
    <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#1E4630] flex items-center gap-2 text-sm font-bold">
        <Trash2 className="w-4 h-4 text-red-500" /> Soft-Deleted Products / Trash ({items.length})
      </div>
      {items.length === 0 ? (
        <p className="p-8 text-center text-xs text-slate-500">Trash is empty. Deleted products move here for safe recovery.</p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-[#1E4630]">
          {items.map((p) => (
            <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{p.nameEn}</p>
                <p className="font-mono text-[10px] text-slate-500">{p.sku} · Deleted {p.deletedAt ? new Date(p.deletedAt).toLocaleString() : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => void restore(p.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#DCFCE7] text-[#15803D] font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ================= CSV IMPORT / EXPORT BAR =================
export function AdminCsvImportExportPanel({
  onImported,
  onToast,
}: {
  onImported: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [previewRows, setPreviewRows] = useState<Array<{
    sku: string;
    nameEn: string;
    nameBn: string;
    categorySlug: string;
    regularPrice: number;
    salePrice: number | null;
    purchasePrice: number | null;
    stockQty: number;
  }>>([]);
  const [importing, setImporting] = useState(false);

  const downloadTemplate = () => {
    const csv = 'sku,nameEn,nameBn,categorySlug,regularPrice,salePrice,purchasePrice,stockQty\nDG-SAMPLE-01,Baseus 65W GaN Charger,বেসিয়াস ৬৫ ওয়াট চার্জার,chargers,3200,2750,2100,25';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'digishop-product-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCatalog = async () => {
    try {
      let token: string | null = null;
      try {
        await auth.authStateReady();
        if (auth.currentUser) token = await auth.currentUser.getIdToken();
      } catch { /* ignore */ }
      const resp = await fetch('/api/admin/products/export-csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error();
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'digishop-catalog-export.csv';
      a.click();
      URL.revokeObjectURL(url);
      onToast('Catalog exported as CSV.');
    } catch {
      onToast('Export failed');
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      onToast('CSV must contain a header row and at least one product.');
      return;
    }
    const parsed = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      return {
        sku: cols[0] || '',
        nameEn: cols[1] || '',
        nameBn: cols[2] || cols[1] || '',
        categorySlug: cols[3] || '',
        regularPrice: Math.max(1, Number(cols[4]) || 0),
        salePrice: cols[5] ? Number(cols[5]) || null : null,
        purchasePrice: cols[6] ? Number(cols[6]) || null : null,
        stockQty: Math.max(0, Number(cols[7]) || 0),
      };
    }).filter((r) => r.sku && r.nameEn && r.regularPrice > 0);
    setPreviewRows(parsed);
  };

  const confirmImport = async () => {
    setImporting(true);
    try {
      const res = await apiFetch<{ imported: number; skipped: number }>('/api/admin/products/import-csv', {
        method: 'POST',
        body: JSON.stringify({ rows: previewRows }),
      });
      onToast(`Imported ${res.imported} product(s), skipped ${res.skipped} duplicate SKU(s).`);
      setPreviewRows([]);
      await onImported();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-display font-bold text-sm">Bulk CSV Import / Export</h4>
          <p className="text-slate-500">Download template, preview parsed rows with validation, or export full catalog.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#245339] font-semibold">
            <Download className="w-3.5 h-3.5" /> Template CSV
          </button>
          <button type="button" onClick={() => void exportCatalog()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#05190E] text-[#22C55E] font-semibold">
            <Download className="w-3.5 h-3.5" /> Export Catalog
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A34A] text-white font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload CSV
            <input type="file" accept=".csv" onChange={(e) => void handleFile(e)} className="hidden" />
          </label>
        </div>
      </div>

      {previewRows.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 dark:border-[#1E4630] pt-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#16A34A]">Validated {previewRows.length} row(s) ready to import:</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPreviewRows([])} className="px-3 py-1 rounded border border-slate-300">Cancel</button>
              <button type="button" disabled={importing} onClick={() => void confirmImport()} className="px-3 py-1 rounded bg-[#16A34A] text-white font-bold">
                {importing ? 'Importing...' : `Import ${previewRows.length} Products`}
              </button>
            </div>
          </div>
          <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-[#1E4630]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 dark:bg-[#072114]">
                <tr><th className="p-2">SKU</th><th className="p-2">Name</th><th className="p-2">Price</th><th className="p-2">Cost</th><th className="p-2">Stock</th></tr>
              </thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100 dark:border-[#1E4630]">
                    <td className="p-2 font-mono">{r.sku}</td>
                    <td className="p-2">{r.nameEn}</td>
                    <td className="p-2 font-mono">৳{r.regularPrice}</td>
                    <td className="p-2 font-mono">{r.purchasePrice ? `৳${r.purchasePrice}` : '—'}</td>
                    <td className="p-2 font-mono">{r.stockQty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ================= ORDER EDIT + IMMUTABLE TIMELINE MODAL =================
export function AdminOrderTimelineEditModal({
  order,
  onClose,
  onSaved,
  onToast,
}: {
  order: OrderDTO;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [timeline, setTimeline] = useState<OrderTimelineDTO[]>([]);
  const [form, setForm] = useState({
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    shippingAddress: order.shippingAddress,
    district: order.district,
    notes: order.notes || '',
  });
  const [saving, setSaving] = useState(false);

  const canEdit = order.status !== 'shipped' && order.status !== 'delivered';

  useEffect(() => {
    apiFetch<{ timeline: OrderTimelineDTO[] }>(`/api/admin/orders/${order.id}/timeline`)
      .then((res) => setTimeline(res.timeline))
      .catch(() => undefined);
  }, [order.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/edit`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      onToast('Order delivery details updated & logged in timeline.');
      await onSaved();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Edit failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630] rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-lg font-mono flex items-center gap-2">
              <History className="w-5 h-5 text-[#16A34A]" /> {order.orderCode} — Edit &amp; Activity Timeline
            </h3>
            <p className="text-xs text-slate-500">
              {canEdit ? 'Edit delivery details prior to shipping.' : 'Order already shipped/delivered — editing locked.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-[#072114] p-4 rounded-xl border border-slate-200 dark:border-[#1E4630]">
          <label className="font-medium">Name<input disabled={!canEdit} value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="mt-1 w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]" /></label>
          <label className="font-medium">Phone<input disabled={!canEdit} value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} className="mt-1 w-full h-9 px-2.5 rounded-lg font-mono bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]" /></label>
          <label className="font-medium sm:col-span-2">Shipping Address<input disabled={!canEdit} value={form.shippingAddress} onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })} className="mt-1 w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]" /></label>
          <label className="font-medium">District<input disabled={!canEdit} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="mt-1 w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]" /></label>
          <label className="font-medium">Order Notes<input disabled={!canEdit} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1E4630]" /></label>
          {canEdit && (
            <div className="sm:col-span-2 flex justify-end pt-1">
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] text-white font-bold">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </form>

        <div className="space-y-2.5">
          <h4 className="font-bold text-xs uppercase text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#16A34A]" /> Immutable Activity Timeline ({timeline.length})
          </h4>
          {timeline.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No timeline entries logged yet for this order.</p>
          ) : (
            <div className="space-y-2 border-l-2 border-[#16A34A]/40 pl-4">
              {timeline.map((ev) => (
                <div key={ev.id} className="text-xs bg-slate-50 dark:bg-[#072114] p-3 rounded-lg border border-slate-200 dark:border-[#1E4630]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#16A34A] text-[10px]">{ev.eventType}</span>
                    <span className="text-[10px] text-slate-400">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-800 dark:text-emerald-100 mt-1">{ev.summary}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">By: {ev.actorName} ({ev.actorRole})</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
