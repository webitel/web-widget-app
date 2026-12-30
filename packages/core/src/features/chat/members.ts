import type {
	IThread,
	IThreadMember,
	ThreadMemberModel,
} from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

export interface Members {
	// every member seen, so one who left is still named; a new array on a change
	readonly known: readonly ThreadMemberModel[];
	remember(members: readonly IThreadMember[]): void;
	joined(thread: IThread, memberId: string, signal: AbortSignal): Promise<void>;
	clear(): void;
}

export function createMembers(
	{ sdk, report }: Pick<FeatureContext, 'sdk' | 'report'>,
	onChange: () => void,
): Members {
	let known: readonly ThreadMemberModel[] = [];
	const lookingUp = new Set<string>();

	const remember = (members: readonly IThreadMember[]) => {
		const ids = members.map(({ id }) => id);
		const others = known.filter(({ id }) => !ids.includes(id));
		// the sdk types a missing contact.iss differently in IThreadMember
		known = [
			...others,
			...(members as readonly ThreadMemberModel[]),
		];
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
		get known() {
			return known;
		},
		remember,
		async joined(thread, memberId, signal) {
			const isKnown = known.some(({ id }) => id === memberId);
			if (isKnown || lookingUp.has(memberId)) return;

			lookingUp.add(memberId);
			await lookUp(thread, signal);
			lookingUp.delete(memberId);
		},
		clear() {
			known = [];
			lookingUp.clear();
		},
	};
}
