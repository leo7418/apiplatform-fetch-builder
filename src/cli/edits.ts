import { mapNames } from "./typescript.ts";

/** What a config changes, by the path of a generated type or of one of its properties, such as `User.settings.locale`. */
export type Edits = {
	/** Types written by hand */
	given: Map<string, { type: string; optional: boolean }>;
	skipped: Set<string>;
	/** Paths that matched something in the file */
	used: Set<string>;
	/** How many times the type of a path mentions each type left out */
	mentions: Map<string, Map<string, number>>;
};

export const noEdits = (): Edits => ({
	given: new Map(),
	skipped: new Set(),
	used: new Set(),
	mentions: new Map(),
});

export const isSkipped = (edits: Edits, path: string | undefined) => {
	if (path === undefined || !edits.skipped.has(path)) {
		return false;
	}
	edits.used.add(path);
	return true;
};

export const givenAt = (edits: Edits, path: string | undefined) => {
	if (path === undefined || !edits.given.has(path)) {
		return undefined;
	}
	edits.used.add(path);
	return edits.given.get(path);
};

export const countSkipped = (text: string, { skipped }: Edits) => {
	const counts = new Map<string, number>();
	mapNames(text, (name) => {
		if (skipped.has(name)) {
			counts.set(name, (counts.get(name) ?? 0) + 1);
		}
		return name;
	});
	return counts;
};

export const noteMentions = (
	edits: Edits,
	path: string | undefined,
	type: string,
) => {
	if (path !== undefined && edits.skipped.size) {
		const counts = edits.mentions.get(path) ?? new Map<string, number>();
		countSkipped(type, edits).forEach((count, name) =>
			counts.set(name, (counts.get(name) ?? 0) + count),
		);
		edits.mentions.set(path, counts);
	}
	return type;
};

/** Type of a property once the config is applied, nothing when it is left out. */
export const editedType = (
	edits: Edits,
	path: string | undefined,
	write: () => string,
) => {
	if (isSkipped(edits, path)) {
		return undefined;
	}
	const given = givenAt(edits, path);
	return {
		type: noteMentions(edits, path, given?.type ?? write()),
		optional: given?.optional ?? false,
	};
};
