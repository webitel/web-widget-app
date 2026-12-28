import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

// how long to wait before asking again after a failed lookup
const RETRY_DELAY = 10_000;
// after this many failed lookups in a row the members stay unnamed:
// the thread may be closed to the guest
const MAX_FAILURES = 3;

export interface Members {
	// every member seen, so one who left is still named
	readonly known: ReadonlyMap<string, IThreadMember>;
	remember(members: readonly IThreadMember[]): void;
	// a member joined the thread: looked up for its name unless already known
	joined(thread: IThread, memberId: string | undefined): void;
	clear(): void;
}

// The thread's members, looked up by fetching the thread.
// - One lookup runs at a time.
// - Members who join while it runs are looked up once more after it.
// - A failed lookup is tried again a little later, a few times.
export function createMembers(
	{ sdk, report }: Pick<FeatureContext, 'sdk' | 'report'>,
	onChange: () => void,
): Members {
	const known = new Map<string, IThreadMember>();
	// members who joined and have no name yet
	const unnamed = new Set<string>();
	// the thread of the lookup running now
	let lookingUp: IThread | undefined;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;

	const remember = (members: readonly IThreadMember[]) => {
		for (const member of members) {
			known.set(member.id, member);
		}
		onChange();
	};

	const isBusy = () => lookingUp !== undefined || retryTimer !== undefined;

	const lookUp = async (thread: IThread) => {
		lookingUp = thread;
		const asked = new Set(unnamed);

		let fetched: IThread | undefined;
		let failure: unknown;
		try {
			fetched = await sdk.threads.fetchThread(thread.id);
		} catch (error) {
			failure = error;
		}

		// a reset meanwhile: the answer is of a chat no longer shown
		if (lookingUp !== thread) return;
		lookingUp = undefined;

		if (fetched) {
			onFound(thread, fetched.members, asked);
		} else {
			onFailed(thread, failure);
		}
	};

	const onFound = (
		thread: IThread,
		members: readonly IThreadMember[],
		asked: ReadonlySet<string>,
	) => {
		failures = 0;
		remember(members);

		for (const id of [
			...unnamed,
		]) {
			// named now, or asked about and not in the thread: asking again won't help
			if (known.has(id) || asked.has(id)) unnamed.delete(id);
		}

		// the rest joined while the lookup ran
		if (unnamed.size > 0) void lookUp(thread);
	};

	const onFailed = (thread: IThread, error: unknown) => {
		report(error);
		failures += 1;

		if (failures >= MAX_FAILURES) {
			failures = 0;
			unnamed.clear();
			return;
		}
		if (unnamed.size === 0) return;

		retryTimer = setTimeout(() => {
			retryTimer = undefined;
			void lookUp(thread);
		}, RETRY_DELAY);
	};

	return {
		known,
		remember,
		joined(thread, memberId) {
			if (memberId) {
				if (known.has(memberId)) return;
				unnamed.add(memberId);
			}
			if (!isBusy()) void lookUp(thread);
		},
		clear() {
			clearTimeout(retryTimer);
			retryTimer = undefined;
			lookingUp = undefined;
			failures = 0;
			unnamed.clear();
			known.clear();
		},
	};
}
