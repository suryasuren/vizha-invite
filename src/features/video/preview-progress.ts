// Startup measures completed milestones. After playback starts, use the
// browser's buffered time ranges instead of counting startup work again.
export function startupPercent(
  loading: { layoutRead: boolean; ready: boolean; proof?: boolean },
  media: { duration: number; waiting: boolean; time: number },
) {
  if (media.time > 0 && loading.ready) return null;
  const checks = [media.duration > 0, !media.waiting];
  if (!loading.proof) checks.push(loading.layoutRead, loading.ready);
  return (checks.filter(Boolean).length * 100) / checks.length;
}

export function bufferedPercent(ranges: TimeRanges, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  let seconds = 0;
  for (let i = 0; i < ranges.length; i++)
    seconds += ranges.end(i) - ranges.start(i);
  return Math.min(100, Math.floor((seconds / duration) * 100));
}
