export interface Store<State> {
	getSnapshot(): State;
	setState(update: (state: State) => State): void;
	subscribe(listener: () => void): () => void;
}
