export default function Logo({ size = 36, className = "", textClassName = "text-xl" }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="flex-none">
        <rect width="40" height="40" rx="12" fill="#173D32" />
        <g fill="none" strokeWidth="3" strokeLinecap="round">
          <rect x="8" y="15" width="15" height="10" rx="5" stroke="#8BBF63" transform="rotate(-35 15.5 20)" />
          <rect x="17" y="15" width="15" height="10" rx="5" stroke="#fff" transform="rotate(-35 24.5 20)" />
        </g>
      </svg>
      <span className={`font-heading font-extrabold tracking-[-0.02em] text-forest ${textClassName}`}>
        Carbon Chain
      </span>
    </div>
  );
}
