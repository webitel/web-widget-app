// Keys are snake_case on the wire and camelCase in chat-web-sdk models.
export function field(source: unknown, key: string): unknown {
	if (typeof source !== 'object' || source === null) return undefined;
	return Reflect.get(source, key) ?? Reflect.get(source, toCamelCase(key));
}

function toCamelCase(key: string): string {
	return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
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

export function readTime(source: unknown, key: string): number | undefined {
	const value = readNumber(source, key);
	return value ? value : undefined;
}

export function readBoolean(source: unknown, key: string): boolean {
	return field(source, key) === true;
}

export function readList(source: unknown, key: string): unknown[] {
	const value = field(source, key);
	return Array.isArray(value) ? value : [];
}
