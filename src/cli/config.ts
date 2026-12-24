import { type Block, type WrittenBlock } from "./declaration.ts";
import { countSkipped, noEdits, type Edits } from "./edits.ts";
import { isTypeName } from "./typescript.ts";

/** Changes to the generated file, for an API whose documentation cannot change. */
export type Config = {
	/** New name of a generated type, by the name the command gives it */
	rename?: Record<string, string>;
	/** Type written by hand for a generated type or a property, such as `User.settings.locale`, which a final `?` makes optional */
	types?: Record<string, string>;
	/** Generated types and properties to leave out */
	skip?: string[];
};

/** Entry of a config, with the path that it changes under the generated names. */
type Change = { key: string; path: string };

export type Changes = {
	edits: Edits;
	renames: Map<string, string>;
	types: Change[];
	skips: Change[];
	/** IRI types of the resources left out, written when a kept type still names them */
	leftIris: Set<string>;
};

const namesOf = (blocks: { declarations: { name: string }[] }[]) =>
	new Set(
		blocks.flatMap(({ declarations }) => declarations.map(({ name }) => name)),
	);

/** Path and the ones above it, `User` then `User.settings` for `User.settings`. */
const prefixesOf = (path: string) => {
	const parts = path.split(".");
	return parts.map((_, index) => parts.slice(0, index + 1).join("."));
};

/** Reads a config against the types of the file, and refuses the one that contradicts itself. */
export const resolveConfig = (
	{ rename = {}, types = {}, skip = [] }: Config,
	blocks: Block[],
): Changes => {
	const renames = new Map(Object.entries(rename));
	const names = namesOf(blocks);
	const aliases = new Map(
		blocks
			.flatMap(({ declarations }) => declarations)
			.map(({ name, aliasOf }) => [name, aliasOf]),
	);
	const originalOf = (key: string) =>
		key
			.replace(/\?$/, "")
			.replace(/^[^.]*/, (head) =>
				names.has(head)
					? head
					: ([...renames].find(([, name]) => name === head)?.[0] ?? head),
			);
	const replaced = new Set([...Object.keys(types), ...skip].map(originalOf));
	const changeOf = (key: string): Change => {
		const [name, ...rest] = originalOf(key).split(".");
		const owner =
			rest.length && !replaced.has(name) ? aliases.get(name) : undefined;
		return { key, path: [owner ?? name, ...rest].join(".") };
	};
	const typed = Object.keys(types).map(changeOf);
	const skips = skip.map(changeOf);

	const invalid = [...renames.values()].find((name) => !isTypeName(name));
	if (invalid !== undefined) {
		throw new Error(`${JSON.stringify(invalid)} is not a valid type name`);
	}
	const empty = typed.find(({ key }) => !types[key].trim());
	if (empty) {
		throw new Error(`The type of ${empty.key} is empty`);
	}
	const paths = typed.map(({ path }) => path);
	const asked = skips.map(({ path }) => path);
	const clashes = [
		...paths.filter(
			(path, index) => paths.indexOf(path) !== index || asked.includes(path),
		),
		...[...renames.keys()].filter((name) => asked.includes(name)),
	];
	if (clashes.length) {
		throw new Error(
			`The config changes ${[...new Set(clashes)].join(", ")} more than once`,
		);
	}
	const left = blocks.filter(({ name }) => asked.includes(name));
	const ownerOf = (path: string) =>
		asked.includes(path)
			? path
			: left.find(({ iri, declarations }) =>
					declarations.some(({ name }) => name === path && name !== iri),
				)?.name;
	const lost = [...paths, ...renames.keys()].flatMap((path) => {
		const owner = prefixesOf(path).map(ownerOf).find(Boolean);
		return owner ? [`${path} with ${owner}`] : [];
	});
	if (lost.length) {
		throw new Error(
			`"skip" leaves out what the config changes: ${lost.join(", ")}`,
		);
	}
	const leftIris = new Set(left.flatMap(({ iri }) => iri ?? []));
	return {
		renames,
		types: typed,
		skips,
		leftIris,
		edits: {
			...noEdits(),
			given: new Map(
				typed.map(({ key, path }) => [
					path,
					{ type: types[key], optional: key.endsWith("?") },
				]),
			),
			skipped: new Set([
				...asked,
				...[...namesOf(left)].filter((name) => !leftIris.has(name)),
			]),
		},
	};
};

/** Paths of a type that mention a type left out by themselves, not through one of their properties. */
const pathsUsing = (
	path: string,
	count: number,
	used: string,
	nested: Map<string, [string, Map<string, number>][]>,
): string[] => {
	const properties = (nested.get(path) ?? []).map(
		([property, counts]) => [property, counts.get(used) ?? 0] as const,
	);
	const inside = properties.reduce((sum, [, count]) => sum + count, 0);
	return count > inside
		? [path]
		: properties.flatMap(([property, count]) =>
				pathsUsing(property, count, used, nested),
			);
};

const conflictsIn = (blocks: WrittenBlock[], edits: Edits) => {
	const nested = new Map<string, [string, Map<string, number>][]>();
	edits.mentions.forEach((counts, path) => {
		const parent = path.slice(0, path.lastIndexOf("."));
		nested.set(parent, [...(nested.get(parent) ?? []), [path, counts]]);
	});
	return new Set(
		blocks
			.flatMap(({ declarations }) => declarations)
			.flatMap(({ name, text }) => {
				const uses = [...countSkipped(text, edits)].flatMap(([used, count]) =>
					pathsUsing(name, count, used, nested).map((path) => ({ path, used })),
				);
				return uses
					.filter(
						({ path }) =>
							!uses.some((above) => path.startsWith(`${above.path}.`)),
					)
					.map(({ path, used }) => `${path} uses ${used}`);
			}),
	);
};

/** Refuses a config that changes something the file does not hold, or that leaves out a type a kept one uses. */
export const checkConfig = (
	{ edits, renames, types, skips }: Changes,
	blocks: Block[],
	written: WrittenBlock[],
) => {
	const all = namesOf(blocks);
	const kept = namesOf(written);
	const isKnown = ({ path }: Change) =>
		edits.used.has(path) ||
		all.has(path) ||
		prefixesOf(path)
			.slice(0, -1)
			.some((prefix) => edits.skipped.has(prefix));
	const unknown = [
		...[...renames.keys()]
			.filter((name) => !kept.has(name))
			.map((name) => ({ key: name, path: name })),
		...types.filter(({ path }) => !edits.used.has(path)),
		...skips.filter((change) => !isKnown(change)),
	];
	const needed = written.flatMap(({ declarations }) =>
		declarations.flatMap(({ required }) => required ?? []),
	);
	const required = unknown.filter(({ path }) => needed.includes(path));
	if (required.length) {
		throw new Error(
			`A resource type cannot lose its iri or its model: ${required.map(({ key }) => key).join(", ")}`,
		);
	}
	if (unknown.length) {
		throw new Error(
			`The generated file has no type or property named ${unknown.map(({ key }) => key).join(", ")}`,
		);
	}
	const conflicts = conflictsIn(written, edits);
	if (conflicts.size) {
		throw new Error(
			`Kept types use skipped ones: ${[...conflicts].join(", ")}`,
		);
	}
};
