import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { formatBDT } from '../../shared/i18n.ts';
import type { Language } from '../../shared/types.ts';

export interface ShippingLabelOrder {
  code: string;
  shopName: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  district: string;
  courierName: string;
  trackingCode: string;
  codAmount: number;
  isCod: boolean;
  itemsSummary: string;
  createdAt: string;
}

function SimpleBarcodeSvg({ value }: { value: string }) {
  const safe = value || 'DG-LABEL';
  const bars: number[] = [];
  for (let i = 0; i < 42; i++) {
    const ch = safe.charCodeAt(i % safe.length);
    bars.push(((ch + i * 7) % 3) + 1);
  }
  let x = 0;
  return (
    <svg viewBox="0 0 180 42" className="w-full h-10" aria-label={`Barcode ${safe}`}>
      {bars.map((w, idx) => {
        const curX = x;
        x += w + 1.2;
        if (curX > 178) return null;
        return idx % 2 === 0 ? (
          <rect key={idx} x={curX} y={0} width={w} height={38} fill="#05190E" />
        ) : null;
      })}
    </svg>
  );
}

function SimpleQrSvg({ value }: { value: string }) {
  const safe = value || 'DG';
  const size = 9;
  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      const hash = (safe.charCodeAt((r * size + c) % safe.length) + r * 13 + c * 7) % 2 === 0;
      if (corner || hash) cells.push({ r, c });
    }
  }
  return (
    <svg viewBox="0 0 90 90" className="w-16 h-16 shrink-0 border border-slate-300 p-1 bg-white" aria-label={`QR ${safe}`}>
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c * 10} y={r * 10} width={9.5} height={9.5} fill="#05190E" />
      ))}
    </svg>
  );
}

export function AdminShippingLabelModal({
  labels,
  lang,
  onClose,
}: {
  labels: ShippingLabelOrder[];
  lang: Language;
  onClose: () => void;
}) {
  const [paper, setPaper] = useState<'thermal' | 'a4'>('thermal');

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 print:static print:p-0 print:block">
      <div className="fixed inset-0 bg-black/60 print:hidden" onClick={onClose} />
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-slate-100 rounded-2xl shadow-2xl p-6 print:max-w-none print:max-h-none print:shadow-none print:bg-white print:p-2">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 print:hidden">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Printable Shipping Labels ({labels.length})
            </h3>
            <p className="text-xs text-slate-500">Choose 4×6 Thermal or A4 sheet layout.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-lg bg-white border border-slate-200">
              <button
                type="button"
                onClick={() => setPaper('thermal')}
                className={`px-3 py-1 rounded text-xs font-bold ${paper === 'thermal' ? 'bg-[#05190E] text-[#22C55E]' : 'text-slate-600'}`}
              >
                4×6 Thermal
              </button>
              <button
                type="button"
                onClick={() => setPaper('a4')}
                className={`px-3 py-1 rounded text-xs font-bold ${paper === 'a4' ? 'bg-[#05190E] text-[#22C55E]' : 'text-slate-600'}`}
              >
                A4 Grid
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold"
            >
              <Printer className="w-4 h-4" /> Print Labels
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className={paper === 'a4' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'flex flex-col items-center gap-4'}>
          {labels.map((lbl, idx) => (
            <div
              key={`${lbl.code}-${idx}`}
              className={`bg-white text-[#05190E] border-2 border-[#05190E] rounded-lg p-4 space-y-2.5 break-inside-avoid ${
                paper === 'thermal' ? 'w-full max-w-[380px]' : 'w-full'
              }`}
            >
              <div className="flex items-start justify-between border-b-2 border-[#05190E] pb-2">
                <div>
                  <p className="font-display font-black text-base tracking-tight">
                    DIGI<span className="text-[#16A34A]">SHOP</span> EXPRESS
                  </p>
                  <p className="text-[11px] font-semibold">From: {lbl.shopName}</p>
                </div>
                <div className="text-right font-mono text-[11px]">
                  <p className="font-bold">{lbl.courierName || 'PENDING'}</p>
                  <p>{lbl.trackingCode || lbl.code}</p>
                </div>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="text-xs space-y-0.5 flex-1">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Deliver To</p>
                  <p className="font-bold text-sm">{lbl.customerName}</p>
                  <p className="font-mono font-semibold">{lbl.customerPhone}</p>
                  <p className="text-[11px] leading-snug">{lbl.shippingAddress}, {lbl.district}</p>
                </div>
                <SimpleQrSvg value={`${lbl.code}|${lbl.trackingCode}`} />
              </div>

              <div className="grid grid-cols-2 gap-2 border-y border-dashed border-slate-400 py-2 text-xs">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-500">Order ID</p>
                  <p className="font-mono font-bold">{lbl.code}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold text-slate-500">
                    {lbl.isCod ? 'COD COLLECT' : 'PREPAID'}
                  </p>
                  <p className="font-mono font-black text-base">
                    {lbl.isCod ? formatBDT(lbl.codAmount, lang) : '৳0 (PAID)'}
                  </p>
                </div>
              </div>

              <p className="text-[10px] text-slate-600 line-clamp-1">
                <strong>Items:</strong> {lbl.itemsSummary}
              </p>

              <div className="pt-1">
                <SimpleBarcodeSvg value={lbl.trackingCode || lbl.code} />
                <p className="text-center font-mono text-[10px] tracking-widest mt-0.5">
                  {lbl.trackingCode || lbl.code}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
