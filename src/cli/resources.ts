import {
	classesOf,
	elementsOf,
	groupsOf,
	membersOf,
	requestsOf,
	schemaName,
	schemaOf,
	type Exchange,
	type OpenApiDocument,
	type Operation,
	type PathItem,
	type RouteOperation,
	type Schema,
	type Schemas,
} from "./openapi.ts";

export type HydraDocument = Record<string, unknown>;

/** A collection route, with the item route under it when the API has one. */
export type Route = {
	collection: string;
	item?: string;
	identifier: string;
	read: Schema;
	writes: Exchange[];
	/** Whether the reads take `properties[]` */
	selectable: boolean;
	/** Whether the writes answer with the resource */
	output: boolean;
};

/** A resource, on the shortest of its routes. */
export type Resource = Route & { name: string; routes: Route[] };

/** Names that API Platform gives to the other declarations of a class, `Company2` for `Company`. */
type Twins = Map<string, string>;

export type Api = {
	/** Path that comes before every route, such as `/api` */
	base: string;
	paths: Record<string, PathItem>;
	schemas: Schemas;
	twins: Twins;
	/** Resource that a relation holds, by `Class.property` */
	targets: Map<string, string>;
	resources: Map<string, Resource>;
};

const ITEM_PATH = /^\/(.+)\/\{([^/{}]+)\}$/;

/** Resource that a component belongs to, `Book` for `Book.BookOutput.jsonld`. */
export const resourceName = (
	name: string | undefined,
	{ twins }: Pick<Api, "twins">,
) => {
	const [base] = classesOf(name);
	return base && (twins.get(base) ?? base);
};

/** Class that a component describes, `BookOutput` for `Book.BookOutput.jsonld`. */
export const className = (
	name: string | undefined,
	{ twins }: Pick<Api, "twins">,
) => {
	const described = classesOf(name).pop() ?? "";
	return twins.get(described) ?? described;
};

/** Whether a path segment spells a name, in the singular or in the plural. */
export const spells = (segment: string, name: string) => {
	const [text, start] = [segment, name].map((part) =>
		part.toLowerCase().replace(/[^a-z\d]/g, ""),
	);
	return text.startsWith(start.replace(/y$/, ""));
};

/** Resource that a path segment reads, or that it names when no route reads it. */
export const resourceAt = ({ paths, resources }: Api, segment: string) =>
	[...resources.values()].find(
		({ name, collection, item }) =>
			collection.split("/").pop() === segment &&
			(item ?? paths[collection]?.get ?? spells(segment, name)),
	);

const readTwins = (schemas: Schemas): Twins => {
	const bases = new Set(
		Object.keys(schemas).flatMap((name) => classesOf(name).slice(0, 1)),
	);
	return new Map(
		[...bases].flatMap((base) => {
			const [digits = ""] = base.match(/\d+$/) ?? [];
			const stem = [...digits]
				.map((_, index) => base.slice(0, -(index + 1)))
				.find((candidate) => candidate && bases.has(candidate));
			return stem ? [[base, stem] as const] : [];
		}),
	);
};

const hydra = (node: unknown, key: string): unknown =>
	typeof node === "object" && node !== null
		? ((node as Record<string, unknown>)[key] ??
			(node as Record<string, unknown>)[`hydra:${key}`])
		: undefined;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const readTargets = (document: HydraDocument | undefined, twins: Twins) => {
	const classes = list(hydra(document, "supportedClass"));
	const titleOf = (item: unknown) => {
		const title = String(hydra(item, "title"));
		return twins.get(title) ?? title;
	};
	const titles = new Map(
		classes.map((item) => [hydra(item, "@id"), titleOf(item)]),
	);
	const targets = new Map<string, string>();
	classes.forEach((item) =>
		list(hydra(item, "supportedProperty")).forEach((supported) => {
			const property = hydra(supported, "property");
			const range = JSON.stringify(
				hydra(property, "range") ?? hydra(property, "rdfs:range") ?? "",
			);
			const [target, ...others] = [...titles].filter(([id]) =>
				range.includes(JSON.stringify(id)),
			);
			if (target && !others.length) {
				targets.set(`${titleOf(item)}.${hydra(supported, "title")}`, target[1]);
			}
		}),
	);
	return targets;
};

const basePath = ({ servers }: OpenApiDocument) => {
	const url = servers?.[0]?.url;
	const path = (typeof url === "string" ? url : "")
		.replace(/^(?:[a-z][a-z\d+.-]*:)?\/\/[^/]*/i, "")
		.replace(/^\/*|[?#].*$|\/+$/g, "");
	return path && !path.includes("{") ? `/${path}` : "";
};

/** Writes of an item on a collection route and on the item route under it, without those that take a list. */
export const writesOf = (
	{ paths, schemas }: Pick<Api, "paths" | "schemas">,
	collection: string,
	item = "",
): RouteOperation[] =>
	Object.entries({
		[`POST ${collection}`]: paths[collection]?.post,
		[`PUT ${item}`]: paths[item]?.put,
		[`PATCH ${item}`]: paths[item]?.patch,
	}).flatMap(([route, operation]) =>
		operation && !elementsOf(schemaOf(operation.requestBody), schemas)
			? [{ ...operation, route }]
			: [],
	);

export const hasOutput = (writes: Operation[]) =>
	!writes.some(({ responses }) => responses?.["204"]) ||
	writes.some(
		({ responses }) =>
			schemaOf(responses?.["200"]) ?? schemaOf(responses?.["201"]),
	);

const byOrder = (a: number[], b: number[]) =>
	a.map((value, index) => value - b[index]).find(Boolean) ?? 0;

const orderOf = ({ collection, writes }: Route) => [
	collection.split("{").length,
	collection.split("/").length,
	writes.length ? 0 : 1,
];

const readResources = (api: Omit<Api, "resources" | "targets">) => {
	const paths = Object.entries(api.paths);
	const routeOf = (path: string, read: Schema, item?: string) => {
		const writes = writesOf(api, path, item);
		return {
			collection: path,
			read,
			writes: requestsOf(writes),
			selectable:
				!groupsOf(read) &&
				(api.paths[path]?.get?.parameters ?? []).some(
					({ name }) => name === "properties[]",
				),
			output: hasOutput(writes),
		};
	};
	const items = paths
		.flatMap(([path, item]) => {
			const [, prefix, identifier] = ITEM_PATH.exec(path) ?? [];
			const read = schemaOf(item.get?.responses?.["200"]);
			const name = resourceName(schemaName(read), api);
			return prefix && identifier && read && name
				? [
						{
							...routeOf(`/${prefix}`, read, path),
							name,
							item: path,
							identifier,
						},
					]
				: [];
		})
		.sort((a, b) => byOrder(orderOf(a), orderOf(b)));
	const others = paths
		.flatMap(([path, collection]) => {
			const members = membersOf(schemaOf(collection.get?.responses?.["200"]));
			const read = members ?? schemaOf(collection.post?.responses?.["201"]);
			const name = resourceName(schemaName(read), api);
			if (
				!read ||
				!name ||
				classesOf(schemaName(read)).length > 1 ||
				items.some((item) => item.name === name)
			) {
				return [];
			}
			const [item] =
				paths.find(([other]) => `/${ITEM_PATH.exec(other)?.[1]}` === path) ??
				[];
			const route = { ...routeOf(path, read, item), name, identifier: "id" };
			return [{ route, order: [members ? 0 : 1, ...orderOf(route)] }];
		})
		.sort((a, b) => byOrder(a.order, b.order))
		.map(({ route }) => route);
	const resources = new Map<string, Resource>();
	[...items, ...others].forEach((route) => {
		const { name } = route;
		if (!resources.has(name)) {
			const routes = items.filter((item) => item.name === name);
			resources.set(name, {
				...route,
				routes: routes.length ? routes : [route],
			});
		}
	});
	return resources;
};

export const readApi = (
	document: OpenApiDocument,
	hydraDocument: HydraDocument | undefined,
): Api => {
	const schemas = document.components?.schemas ?? {};
	const api = {
		base: basePath(document),
		paths: document.paths ?? {},
		schemas,
		twins: readTwins(schemas),
	};
	return {
		...api,
		targets: readTargets(hydraDocument, api.twins),
		resources: readResources(api),
	};
};
