import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

export interface Members {
	// every member seen, so one who left is still named
	readonly known: ReadonlyMap<string, IThreadMember>;
	remember(members: readonly IThreadMember[]): void;
	joined(
		thread: IThread,
		memberId: string | undefined,
		signal: AbortSignal,
	): Promise<void>;
	clear(): void;
}

export function createMembers(
	{ sdk, report }: Pick<FeatureContext, 'sdk' | 'report'>,
	onChange: () => void,
): Members {
	const known = new Map<string, IThreadMember>();
	const lookingUp = new Set<string | undefined>();

	const remember = (members: readonly IThreadMember[]) => {
		for (const member of members) {
			known.set(member.id, member);
		}
		onChange();
	};

	return {
		known,
		remember,
		// the event has no name of the member, so the thread is fetched for it
		async joined(thread, memberId, signal) {
			if (memberId && known.has(memberId)) return;
			if (lookingUp.has(memberId)) return;
			lookingUp.add(memberId);
			try {
				const { members } = await sdk.threads.fetchThread(thread.id);
				if (!signal.aborted) remember(members);
			} catch (error) {
				if (!signal.aborted) report(error);
			} finally {
				lookingUp.delete(memberId);
			}
		},
		clear() {
			known.clear();
			lookingUp.clear();
		},
	};
}
