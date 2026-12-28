import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

export interface Members {
	// every member seen, so one who left is still named
	readonly known: ReadonlyMap<string, IThreadMember>;
	remember(members: readonly IThreadMember[]): void;
	joined(thread: IThread, memberId: string, signal: AbortSignal): Promise<void>;
	clear(): void;
}

export function createMembers(
	{ sdk, report }: Pick<FeatureContext, 'sdk' | 'report'>,
	onChange: () => void,
): Members {
	const known = new Map<string, IThreadMember>();
	const lookingUp = new Set<string>();

	const remember = (members: readonly IThreadMember[]) => {
		for (const member of members) {
			known.set(member.id, member);
		}
		onChange();
	};

	// the join event has no name of the member, so the thread is fetched for it
	const lookUp = async (thread: IThread, signal: AbortSignal) => {
		try {
			const { members } = await sdk.threads.fetchThread(thread.id);
			if (!signal.aborted) remember(members);
		} catch (error) {
			if (!signal.aborted) report(error);
		}
	};

	return {
		known,
		remember,
		async joined(thread, memberId, signal) {
			if (known.has(memberId) || lookingUp.has(memberId)) return;

			lookingUp.add(memberId);
			await lookUp(thread, signal);
			lookingUp.delete(memberId);
		},
		clear() {
			known.clear();
			lookingUp.clear();
		},
	};
}
