export function getRecentTryOnAttempts(attempts, now, windowMilliseconds) {
  if (!Array.isArray(attempts)) return [];

  return attempts.filter(attempt => {
    const time = attempt?.toMillis?.();
    return Number.isFinite(time) && time <= now && now - time < windowMilliseconds;
  });
}
