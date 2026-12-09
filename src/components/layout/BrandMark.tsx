/**
 * Brand mark — a leaf module on purpose: `AppShell` pulls the auth store and the
 * API client, so importing the mark from there would drag that module graph into
 * public screens (the landing page, BR-006/D-003). `AppShell` re-exports this for
 * its existing callers.
 */
export function BrandMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0" y="0" width="16" height="16" fill="#1E1B24" />
      <rect x="1" y="1" width="14" height="14" fill="#2B7A78" />
      <rect x="3" y="6" width="2" height="4" fill="#FAF7ED" />
      <rect x="6" y="4" width="2" height="8" fill="#FAF7ED" />
      <rect x="9" y="5" width="4" height="2" fill="#E09F3E" />
      <rect x="9" y="9" width="3" height="2" fill="#FAF7ED" />
    </svg>
  );
}