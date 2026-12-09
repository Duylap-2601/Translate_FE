/**
 * Brand mark — a leaf module so public routes (e.g. /welcome) do not pull in
 * AppShell's auth store or API client (BR-006/D-003). `AppShell` re-exports it.
 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_4px_8px_rgba(43,122,120,0.28)]"
    >
      <rect x="0" y="0" width="32" height="32" rx="10" fill="#2B7A78" />
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9"
        stroke="#FFFFFF"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <rect x="7" y="12" width="3.5" height="8" rx="1.75" fill="#FAF7ED" />
      <rect x="13" y="8" width="3.5" height="16" rx="1.75" fill="#FAF7ED" />
      <rect x="19" y="10.5" width="6.5" height="3.5" rx="1.75" fill="#FFD166" />
      <rect x="19" y="17.5" width="5" height="3.5" rx="1.75" fill="#FAF7ED" />
    </svg>
  );
}
