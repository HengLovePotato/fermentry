/**
 * A small fixed-window limiter for sign-in and sign-up attempts, kept in memory. It protects a
 * single instance; several instances would need a shared store (see docs/ARCHITECTURE.md).
 */
const WINDOW_MS = 15 * 60 * 1000;
const buckets = new Map<string, { count: number; resetAt: number }>();

export function hitRateLimit(
	key: string,
	limit: number,
	now = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
	const bucket = buckets.get(key);
	if (!bucket || bucket.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
		if (buckets.size > 10_000) prune(now);
		return { allowed: true, retryAfterSeconds: 0 };
	}
	bucket.count += 1;
	return {
		allowed: bucket.count <= limit,
		retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000)
	};
}

function prune(now: number) {
	for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}

export function resetRateLimits() {
	buckets.clear();
}
