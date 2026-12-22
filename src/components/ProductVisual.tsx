import { useState } from 'react';

interface ProductVisualProps {
  src: string | null;
  alt: string;
  svgKind: string;
  className?: string;
  zoomable?: boolean;
  loading?: 'lazy' | 'eager';
}

function HardwareIllustration({ kind }: { kind: string }) {
  const stroke = 'currentColor';
  switch (kind) {
    case 'dashcam':
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <rect x="44" y="42" width="112" height="72" rx="14" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.06" />
          <rect x="82" y="24" width="36" height="18" rx="4" stroke={stroke} strokeWidth="2" />
          <circle cx="100" cy="78" r="24" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.1" />
          <circle cx="100" cy="78" r="14" stroke="#16A34A" strokeWidth="2" />
          <circle cx="100" cy="78" r="5" fill="#22C55E" />
          <circle cx="62" cy="58" r="3" fill={stroke} fillOpacity="0.5" />
        </svg>
      );
    case 'powerbank':
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <rect x="64" y="20" width="72" height="110" rx="12" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.06" />
          <circle cx="100" cy="68" r="20" stroke="#16A34A" strokeWidth="2" strokeDasharray="6 4" />
          <rect x="88" y="106" width="6" height="6" rx="3" fill="#22C55E" />
          <rect x="97" y="106" width="6" height="6" rx="3" fill="#22C55E" />
          <rect x="106" y="106" width="6" height="6" rx="3" fill={stroke} fillOpacity="0.3" />
          <rect x="86" y="13" width="28" height="7" rx="2" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'tws':
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <rect x="48" y="54" width="104" height="68" rx="32" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.06" />
          <path d="M56 58C56 36 74 26 100 26C126 26 144 36 144 58" stroke={stroke} strokeWidth="2.5" />
          <circle cx="80" cy="70" r="11" stroke={stroke} strokeWidth="2.2" fill="currentColor" fillOpacity="0.12" />
          <rect x="76" y="79" width="7" height="24" rx="3.5" stroke={stroke} strokeWidth="2" />
          <circle cx="120" cy="70" r="11" stroke={stroke} strokeWidth="2.2" fill="currentColor" fillOpacity="0.12" />
          <rect x="117" y="79" width="7" height="24" rx="3.5" stroke={stroke} strokeWidth="2" />
          <circle cx="100" cy="108" r="2.5" fill="#22C55E" />
        </svg>
      );
    case 'cable':
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <circle cx="100" cy="76" r="36" stroke={stroke} strokeWidth="6" strokeOpacity="0.15" />
          <circle cx="100" cy="76" r="36" stroke={stroke} strokeWidth="2.5" strokeDasharray="8 6" />
          <circle cx="100" cy="76" r="24" stroke="#16A34A" strokeWidth="2" />
          <rect x="42" y="64" width="16" height="24" rx="3" stroke={stroke} strokeWidth="2" fill="currentColor" fillOpacity="0.1" />
          <rect x="142" y="64" width="16" height="24" rx="3" stroke={stroke} strokeWidth="2" fill="currentColor" fillOpacity="0.1" />
          <line x1="58" y1="76" x2="64" y2="76" stroke={stroke} strokeWidth="2.5" />
          <line x1="136" y1="76" x2="142" y2="76" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );
    case 'software':
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <rect x="52" y="24" width="96" height="102" rx="12" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.06" />
          <rect x="74" y="46" width="22" height="22" rx="3" fill="#16A34A" fillOpacity="0.85" />
          <rect x="104" y="46" width="22" height="22" rx="3" fill="#22C55E" fillOpacity="0.55" />
          <rect x="74" y="76" width="22" height="22" rx="3" fill="#22C55E" fillOpacity="0.55" />
          <rect x="104" y="76" width="22" height="22" rx="3" fill="#16A34A" fillOpacity="0.85" />
          <rect x="74" y="109" width="52" height="5" rx="2.5" fill={stroke} fillOpacity="0.3" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 200 150" className="w-28 h-24 text-slate-700 dark:text-emerald-200/80" fill="none">
          <rect x="64" y="34" width="72" height="82" rx="14" stroke={stroke} strokeWidth="2.5" fill="currentColor" fillOpacity="0.06" />
          <rect x="82" y="16" width="8" height="18" rx="2" stroke={stroke} strokeWidth="2" />
          <rect x="110" y="16" width="8" height="18" rx="2" stroke={stroke} strokeWidth="2" />
          <rect x="88" y="56" width="24" height="8" rx="4" stroke="#16A34A" strokeWidth="2" />
          <rect x="88" y="74" width="24" height="8" rx="4" stroke={stroke} strokeWidth="2" />
          <path d="M104 92L96 104H101L98 112L106 100H101L104 92Z" fill="#22C55E" />
        </svg>
      );
  }
}

export function ProductVisual({
  src,
  alt,
  svgKind,
  className = '',
  zoomable = false,
  loading = 'lazy',
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-emerald-50/40 to-slate-200/60 dark:from-[#0D2B1B] dark:via-[#072114] dark:to-[#113522] ${className}`}
      >
        <HardwareIllustration kind={svgKind} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${
        zoomable ? 'transition-transform duration-300 group-hover:scale-105' : ''
      } ${className}`}
    />
  );
}
