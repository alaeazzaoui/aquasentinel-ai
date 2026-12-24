/** Logo : goutte avec onde de signal (capteur). `light` = version blanche sur fond bleu */
export default function Logo({ compact = false, light = false }) {
  return (
    <div className="flex items-center gap-3">
      <svg width="38" height="38" viewBox="0 0 36 36" aria-hidden>
        <defs>
          <linearGradient id="lg-drop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b7fcc" />
            <stop offset="1" stopColor="#2bb5a5" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill={light ? "#ffffff" : "url(#lg-drop)"} />
        <path d="M18 7c4.5 5.4 7 9.3 7 12.6A7 7 0 0 1 11 19.6C11 16.3 13.5 12.4 18 7z"
          fill={light ? "url(#lg-drop)" : "#ffffff"} />
        <path d="M13.5 20.5c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0" stroke={light ? "#ffffff" : "#1b7fcc"}
          strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </svg>
      {!compact && (
        <div className={light ? "text-white" : "text-ink"}>
          <p className="text-[17px] font-extrabold uppercase leading-tight tracking-tight">
            Aqua<span className={light ? "font-light" : "font-light text-aqua"}>Sentinel</span>
          </p>
          <p className={`text-[10px] font-semibold uppercase tracking-[0.25em] ${light ? "text-white/70" : "text-ink-3"}`}>
            AI · Water Ops
          </p>
        </div>
      )}
    </div>
  );
}
