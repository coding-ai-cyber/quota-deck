/** 品牌图标：精致渐变圆角方块内的机器人（AI）图形（跨主题统一） */
export function BrandMark({
  size = 24,
  iconSize = 14,
  tone = 'auto',
}: {
  size?: number;
  iconSize?: number;
  tone?: 'auto' | 'light' | 'dark';
}) {
  const toneClass =
    tone === 'dark'
      ? 'bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-700 text-white ring-1 ring-white/15'
      : tone === 'light'
      ? 'bg-gradient-to-br from-white to-slate-200 text-zinc-900 ring-1 ring-white/40'
      : 'bg-gradient-to-br from-brand-500 via-brand-600 to-sky-500 text-white ring-1 ring-white/20';
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl shadow-sm ${toneClass}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 24 24"
        style={{ width: iconSize, height: iconSize }}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 8V4H8" />
        <rect width="16" height="12" x="4" y="8" rx="2" />
        <path d="M2 14h2" />
        <path d="M20 14h2" />
        <path d="M15 13v2" />
        <path d="M9 13v2" />
      </svg>
    </span>
  );
}

export default BrandMark;
