export function field(source: unknown, key: string): unknown {
	if (typeof source !== 'object' || source === null) return undefined;
	return Reflect.get(source, key);
}

export function readString(source: unknown, key: string): string | undefined {
	const value = field(source, key);
	return typeof value === 'string' && value !== '' ? value : undefined;
}

export function readNumber(source: unknown, key: string): number | undefined {
	const value = field(source, key);
	if (typeof value === 'number') return value;
	if (typeof value !== 'string' || value === '') return undefined;
	const number = Number(value);
	return Number.isFinite(number) ? number : undefined;
}
