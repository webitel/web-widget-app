// Only the wait ends: the work behind the promise goes on.
export function withTimeout<T>(
	promise: Promise<T>,
	ms: number,
	timedOut: () => Error,
): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(timedOut()), ms);
	});
	return Promise.race([
		promise,
		timeout,
	]).finally(() => clearTimeout(timer));
}
