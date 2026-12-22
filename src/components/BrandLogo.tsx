import { Zap } from 'lucide-react';

interface BrandLogoProps {
  onClick?: () => void;
  showTagline?: boolean;
  taglineText?: string;
  invert?: boolean;
  compact?: boolean;
}

export function BrandLogo({
  onClick,
  showTagline = false,
  taglineText = 'IT Gear, Gadgets & Accessories',
  invert = false,
  compact = false,
}: BrandLogoProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] rounded-lg"
      aria-label="DigiShop Home"
    >
      <span
        className={`flex items-center justify-center rounded-full bg-[#16A34A] text-white transition-transform duration-200 group-hover:scale-105 shrink-0 ${
          compact ? 'w-8 h-8' : 'w-9 h-9'
        }`}
      >
        <Zap className={compact ? 'w-4 h-4 fill-white' : 'w-5 h-5 fill-white'} strokeWidth={2} />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight ${compact ? 'text-[16px]' : 'text-[18px]'} ${
            invert
              ? 'text-white'
              : 'text-[#0F172A] dark:text-white'
          }`}
        >
          Digi<span className={invert ? 'text-[#22C55E]' : 'text-[#16A34A] dark:text-[#22C55E]'}>Shop</span>
        </span>
        {showTagline && (
          <span
            className={`text-[11px] font-normal mt-0.5 ${
              invert ? 'text-emerald-100/75' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {taglineText}
          </span>
        )}
      </span>
    </button>
  );
}
