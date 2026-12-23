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
      <img
        src="/brand-logo.png"
        alt=""
        width={compact ? 32 : 36}
        height={compact ? 32 : 36}
        className={`rounded-[22%] object-contain shrink-0 transition-transform duration-200 group-hover:scale-105 ${
          compact ? 'w-8 h-8' : 'w-9 h-9'
        }`}
      />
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
