export function LiveLabel({ intervalSec = 3 }: { intervalSec?: number }) {
  return (
    <span className="live-label" title={`Auto-refreshes every ${intervalSec}s`}>
      <span className="live-dot" aria-hidden />
      Live · {intervalSec}s
    </span>
  );
}
