// Stops waiting for a promise after ms: rejects with the error timedOut makes.
// The work behind the promise goes on; only the wait ends.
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
