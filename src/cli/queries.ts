import { declareNamed, type Declaration } from "./declaration.ts";
import { editedType } from "./edits.ts";
import {
	groupRoutes,
	reserveByRoute,
	sortRoutes,
	type Named,
} from "./names.ts";
import {
	membersOf,
	schemaName,
	schemaOf,
	type Operation,
	type Schema,
} from "./openapi.ts";
import {
	className,
	resourceName,
	type Api,
	type Resource,
} from "./resources.ts";
import {
	pathIn,
	scopeOf,
	typesOf,
	type Context,
	type Scope,
} from "./schema-type.ts";
import {
	declaredUnion,
	listOf,
	objectOf,
	propertyKey,
	unionOf,
} from "./typescript.ts";

/** Values that a filter takes under its own name, and the names it takes between brackets. */
type Filter = {
	values: { schema: Schema; isList: boolean }[];
	keys: Map<string, Filter>;
};

type Query = { filters: Filter; sorts: Set<string> };

/** Collection routes that return a resource, and what they document. */
type Listing = Map<string, Query>;

/** Filters or sorting that some collection routes share. */
export type NamedQuery = Named & { resource: Resource; query: Query };

const NAME = /^(!{0,2}[\w.-]+)((?:\[[\w.-]+\])*)(\[\])?$/;

/** Parameters that `QueryOptions` sends itself. */
const OPTIONS = /^(?:page|itemsPerPage|pagination|properties(?:\[.*)?\[\])$/;

const readQuery = ({ parameters = [] }: Operation): Query => {
	const query: Query = {
		filters: { values: [], keys: new Map() },
		sorts: new Set(),
	};
	parameters.forEach(({ name = "", in: place, schema = {} }) => {
		const [, root, keys = "", list] =
			(place === "query" && !OPTIONS.test(name) && NAME.exec(name)) || [];
		const path = keys.slice(1, -1).split("][").filter(Boolean);
		if (!root || [root, ...path].some((part) => part in Object.prototype)) {
			return;
		}
		if (root === "order" && path.length === 1 && !list) {
			query.sorts.add(path[0]);
			return;
		}
		const filter = [root, ...path].reduce((parent, key) => {
			const child: Filter = parent.keys.get(key) ?? {
				values: [],
				keys: new Map(),
			};
			parent.keys.set(key, child);
			return child;
		}, query.filters);
		filter.values.push({ schema, isList: Boolean(list) });
	});
	return query;
};

export const readListings = (api: Api) => {
	const listings = new Map<Resource, Listing>();
	Object.entries(api.paths).forEach(([path, { get }]) => {
		const members = schemaName(membersOf(schemaOf(get?.responses?.["200"])));
		const owner = api.resources.get(resourceName(members, api) ?? "");
		const resource =
			owner?.collection === path
				? owner
				: api.resources.get(className(members, api));
		if (get && resource) {
			const listing = listings.get(resource) ?? new Map();
			listings.set(resource, listing.set(`GET ${path}`, readQuery(get)));
		}
	});
	return listings;
};

const writeFilter = (filter: Filter, scope: Scope): string => {
	const values = filter.values.flatMap(({ schema, isList }) => {
		const written = typesOf(schema, { ...scope, path: undefined });
		const types = unionOf(written) === "unknown" ? ["string"] : written;
		const { type } = scope.api.schemas[schemaName(schema) ?? ""] ?? schema;
		return !isList || [type].flat().includes("array")
			? types
			: [listOf(unionOf(types))];
	});
	const lines = [...filter.keys].flatMap(([key, nested]) => {
		const path = pathIn(scope, key);
		const type = editedType(scope.edits, path, () =>
			writeFilter(nested, { ...scope, property: scope.property || key, path }),
		)?.type;
		return type ? [`${propertyKey(key)}?: ${type};`] : [];
	});
	return unionOf([...values, ...(lines.length ? [objectOf(lines)] : [])]);
};

const sortedFilter = ({ values, keys }: Filter): Filter => ({
	values: [...values].sort((a, b) =>
		JSON.stringify(a) < JSON.stringify(b) ? -1 : 1,
	),
	keys: new Map(
		[...keys]
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([key, nested]) => [key, sortedFilter(nested)]),
	),
});

/** Names a part of the queries of a resource, one type for the routes that document the same, its own collection first. */
const nameQueries = (
	api: Api,
	resource: Resource,
	listing: Listing,
	{ name: own, suffix }: { name: string; suffix: string },
	taken: Set<string>,
	contentOf: (query: Query) => string,
): NamedQuery[] => {
	const queryOf = (route: string) => listing.get(route) as Query;
	return groupRoutes(
		sortRoutes([...listing.keys()], `GET ${resource.collection}`),
		(route) => contentOf(queryOf(route)),
	).map(({ routes }, index) => {
		const names = index
			? reserveByRoute(resource, routes, suffix, api, taken)
			: [{ name: own, routes }];
		return { resource, query: queryOf(routes[0]), name: names[0].name, names };
	});
};

export const nameFilters = (
	context: Context,
	resource: Resource,
	listing: Listing,
	name: string,
	taken: Set<string>,
) =>
	nameQueries(
		context.api,
		resource,
		listing,
		{ name, suffix: "Filters" },
		taken,
		({ filters }) =>
			writeFilter(sortedFilter(filters), scopeOf(context, resource.name, {})),
	);

export const nameSorts = (
	{ api }: Context,
	resource: Resource,
	listing: Listing,
	name: string,
	taken: Set<string>,
) =>
	nameQueries(
		api,
		resource,
		listing,
		{ name, suffix: "Sort" },
		taken,
		({ sorts }) => [...sorts].sort().join(),
	);

/** Declares a part of a query, without a comment when only the collection of the resource documents it. */
const declareQuery = (
	query: NamedQuery,
	heading: string,
	type: Declaration["type"],
): Declaration[] => {
	const { name, names, resource } = query;
	return names[0].routes.join() === `GET ${resource.collection}`
		? [{ name, type }]
		: declareNamed(query, heading, type);
};

export const declareFilters = (context: Context, filters: NamedQuery) =>
	declareQuery(filters, "Filters of", (edits) => {
		const { name, resource, query } = filters;
		const scope = scopeOf(
			{ ...context, edits },
			resource.name,
			{},
			{ path: name },
		);
		return writeFilter(query.filters, scope) || "{}";
	});

export const declareSort = (sort: NamedQuery) =>
	declareQuery(sort, "Sorting of", () => {
		const names = [...sort.query.sorts].map((name) => JSON.stringify(name));
		return declaredUnion(sort.name, names) || "never";
	});
