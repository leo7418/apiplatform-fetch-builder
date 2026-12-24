import { resourceAt, spells, type Api, type Resource } from "./resources.ts";

/** Name that some routes give to a type. */
type RouteName = { name: string; routes: string[] };

/** Type under the name of its first routes, which has an alias for each other name. */
export type Named = { name: string; names: RouteName[] };

const LIBRARY = ["AnyIri", "Embedded", "Iri", "WriteBody"] as const;

export type Library = Record<(typeof LIBRARY)[number], string>;

/** Names of the types of the library, changed when a generated type takes them. */
export const libraryNames = (taken: Set<string>) =>
	Object.fromEntries(
		LIBRARY.map((name) => {
			let alias: string = name;
			while (taken.has(alias)) {
				alias = `Api${alias}`;
			}
			return [name, alias];
		}),
	) as Library;

/** Takes a name for a type, with a number when another one has it. */
export const reserve = (taken: Set<string>, base: string) => {
	let name = base;
	for (let count = 2; taken.has(name); count++) {
		name = `${base}${count}`;
	}
	taken.add(name);
	return name;
};

export const iriOf = (name: string) => `${name}Iri`;

export const methodOf = (route: string) => route.split(" ")[0];

export const pathOf = (route: string) => route.replace(/^\S+ /, "");

/** Sorts routes by path, after the one to put first. */
export const sortRoutes = (routes: string[], first?: string) => {
	const key = (route: string) =>
		`${Number(route !== first)} ${route.split(" ").reverse().join()}`;
	return [...routes].sort((a, b) => (key(a) < key(b) ? -1 : 1));
};

export const groupRoutes = (
	routes: string[],
	nameOf: (route: string) => string,
): RouteName[] => {
	const groups = new Map<string, string[]>();
	routes.forEach((route) => {
		const name = nameOf(route);
		groups.set(name, [...(groups.get(name) ?? []), route]);
	});
	return [...groups].map(([name, routes]) => ({ name, routes }));
};

/** Name that a route gives to its type. */
export const nameOn = (types: Named[], isRoute: (route: string) => boolean) =>
	types.flatMap(({ names }) => names).find(({ routes }) => routes.some(isRoute))
		?.name;

/** Names types after their routes, or by the fallback when another type has the name. A route whose alias is taken keeps the first name. */
export const nameByRoute = <T extends { routes: string[] }>(
	types: T[],
	taken: Set<string>,
	nameOf: (type: T, route: string) => string | undefined,
	fallbackOf: (type: T) => string,
): (T & Named)[] =>
	types
		.map((type) => ({
			type,
			names: groupRoutes(
				type.routes,
				(route) => nameOf(type, route) ?? fallbackOf(type),
			),
		}))
		.sort(({ names: [a] }, { names: [b] }) =>
			`${a.name} ${a.routes[0]}` < `${b.name} ${b.routes[0]}` ? -1 : 1,
		)
		.map(({ type, names: [first, ...others] }) => ({
			type,
			name: reserve(
				taken,
				taken.has(first.name) ? fallbackOf(type) : first.name,
			),
			routes: first.routes,
			others,
		}))
		.map(({ type, name, routes, others }) => {
			const aliases = others.filter((other) => !taken.has(other.name));
			aliases.forEach((alias) => taken.add(alias.name));
			const unnamed = others
				.filter((other) => !aliases.includes(other))
				.flatMap((other) => other.routes);
			return {
				...type,
				name,
				names: [{ name, routes: [...routes, ...unnamed] }, ...aliases],
			};
		})
		.sort((a, b) => (a.name < b.name ? -1 : 1));

export const wordsOf = (text: string): string[] =>
	text.match(/[A-Z]?[a-z\d]+|[A-Z]+(?![a-z])/g) ?? [];

export const joinWords = (words: string[]) =>
	words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");

const isOneOf = (words: string[], word: string) =>
	words.some((other) => other.toLowerCase() === word.toLowerCase());

/** Words of a text that another one does not hold, whatever their case. */
export const otherWords = (text: string, words: string[]) =>
	wordsOf(text).filter((word) => !isOneOf(words, word));

/** Name that serialization groups give to a type of a resource, `UserExport` for `user:export`. */
export const groupsName = (resource: Resource, groups: string) => {
	const words = wordsOf(groups).join("_");
	const own = wordsOf(resource.name);
	const spellings = [
		wordsOf(resource.collection.split("/").pop() ?? ""),
		...own.map((_, index) => own.slice(index)),
	]
		.filter((spelling) => spelling.length)
		.map((spelling) => spelling.join("_?"));
	const others = words.replace(
		new RegExp(`(^|_)(?:${spellings.join("|")})s?(?=_|$)`, "gi"),
		"$1",
	);
	const suffix = [others, words, "full"]
		.map((text) =>
			joinWords(
				text
					.split("_")
					.filter((word, index, all) => !isOneOf(all.slice(0, index), word)),
			),
		)
		.find(Boolean);
	return `${resource.name}${suffix}`;
};

/** Names that a route gives to a type of a resource: its segments in order, then the resource first. */
export const routeNames = (
	resource: Resource,
	route: string,
	api: Api,
): [string, string] => {
	const own = resource.collection.split("/");
	const twins = [...api.twins].filter(([, name]) => name === resource.name);
	const isOwn = (segment: string) =>
		segment === own[own.length - 1] ||
		twins.some(([twin]) => spells(segment, twin));
	const parts = pathOf(route)
		.split("/")
		.flatMap((segment, index, segments) => {
			if (!segment || segment.includes("{")) {
				return [];
			}
			if (isOwn(segment)) {
				return [resource.name];
			}
			if (own.includes(segment)) {
				return [];
			}
			const [, key = ""] =
				/^\{(.+)(?:Id|_id)\}$/.exec(segments[index + 1] ?? "") ?? [];
			return [
				resourceAt(api, segment)?.name ??
					joinWords(wordsOf(key && spells(segment, key) ? key : segment)),
			];
		});
	const others = parts.filter((part) => part !== resource.name).join("");
	const resourceFirst = `${resource.name}${others}`;
	const inOrder =
		parts.includes(resource.name) || others.startsWith(resource.name)
			? parts.join("")
			: resourceFirst;
	return [
		/^[\p{ID_Start}_$]/u.test(inOrder) ? inOrder : resourceFirst,
		resourceFirst,
	];
};

/** First of the names of a route that no resource and no other type has, once completed by a suffix. */
export const freeName = (
	names: string[],
	suffix: string,
	{ resources }: Api,
	taken: Set<string>,
) =>
	names
		.filter((name) => !resources.has(name))
		.map((name) => `${name}${suffix}`)
		.find((name) => !taken.has(name));

/** Name made of the segments that the collection of the resource does not have, for a route whose names are taken. */
const segmentsName = (resource: Resource, route: string) => {
	const own = resource.collection.split("/");
	const others = pathOf(route)
		.split("/")
		.filter((segment) => !segment.includes("{") && !own.includes(segment));
	return groupsName(resource, others.join("_"));
};

/** Takes the names that its routes give to a type with a suffix, such as the filters of some collections. */
export const reserveByRoute = (
	resource: Resource,
	routes: string[],
	suffix: string,
	api: Api,
	taken: Set<string>,
): RouteName[] =>
	groupRoutes(
		routes,
		(route) =>
			freeName(routeNames(resource, route, api), suffix, api, taken) ??
			`${segmentsName(resource, route)}${suffix}`,
	).map((named) => ({ ...named, name: reserve(taken, named.name) }));
