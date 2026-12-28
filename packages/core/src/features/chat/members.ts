import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

// a failed lookup is tried again after this, for the members still waiting
const RETRY_DELAY = 10_000;
// then they stay unnamed: the thread may be closed to the guest
const ATTEMPTS = 3;

export interface Members {
	// every member seen, so one who left is still named
	readonly known: ReadonlyMap<string, IThreadMember>;
	remember(members: readonly IThreadMember[]): void;
	// a member joined the thread: looked up for its name unless already known
	joined(thread: IThread, memberId: string | undefined): void;
	clear(): void;
}

// One lookup runs at a time. Members who join while it runs are looked up
// once more after it, if its answer missed them. A failed lookup is tried
// again a little later, a few times, for the members it was for.
export function createMembers(
	{ sdk, report }: Pick<FeatureContext, 'sdk' | 'report'>,
	onChange: () => void,
): Members {
	const known = new Map<string, IThreadMember>();
	// joined, not asked about yet
	const waiting = new Set<string>();
	let lookingUp: IThread | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;

	const remember = (members: readonly IThreadMember[]) => {
		for (const member of members) known.set(member.id, member);
		onChange();
	};

	const lookUp = async (thread: IThread, attempt = 1) => {
		lookingUp = thread;
		const asked = [
			...waiting,
		];
		waiting.clear();
		let failure: unknown;
		let failed = false;
		try {
			const fetched = await sdk.threads.fetchThread(thread.id);
			if (lookingUp === thread) remember(fetched.members);
		} catch (error) {
			failed = true;
			failure = error;
		}
		// a reset meanwhile: the answer is of a chat no longer shown
		if (lookingUp !== thread) return;
		lookingUp = undefined;
		if (failed) {
			report(failure);
			if (attempt < ATTEMPTS) {
				for (const id of asked) waiting.add(id);
			}
		}
		for (const id of waiting) {
			if (known.has(id)) waiting.delete(id);
		}
		if (!waiting.size) return;
		if (!failed) {
			void lookUp(thread);
			return;
		}
		retry = setTimeout(() => {
			retry = undefined;
			void lookUp(thread, attempt + 1);
		}, RETRY_DELAY);
	};

	return {
		known,
		remember,
		joined(thread, memberId) {
			if (memberId && known.has(memberId)) return;
			if (memberId) waiting.add(memberId);
			if (!lookingUp && !retry) void lookUp(thread);
		},
		clear() {
			clearTimeout(retry);
			retry = undefined;
			lookingUp = undefined;
			waiting.clear();
			known.clear();
		},
	};
}
