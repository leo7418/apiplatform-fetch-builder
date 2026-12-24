import { declareNamed } from "./declaration.ts";
import { itemRoutesOf } from "./models.ts";
import {
	freeName,
	groupsName,
	methodOf,
	nameByRoute,
	pathOf,
	routeNames,
	sortRoutes,
	type Named,
} from "./names.ts";
import {
	alternativesOf,
	classesOf,
	elementsOf,
	groupsOf,
	isNullable,
	operationsOf,
	partsOf,
	propertiesOf,
	requestsOf,
	requiredOf,
	schemaName,
	serializationOf,
	type Schema,
	type Schemas,
} from "./openapi.ts";
import {
	className,
	resourceAt,
	resourceName,
	type Api,
	type Resource,
} from "./resources.ts";
import {
	isValue,
	requiredIn,
	scopeOf,
	takenType,
	typeOf,
	type Context,
} from "./schema-type.ts";
import { listOf } from "./typescript.ts";

/** What a body is written from: the component of a resource or of another class, or only what the route describes. */
type Content = {
	kind: "resource" | "class" | "inline";
	base: Schema;
	/** Properties that the route adds to the component, and those that it requires */
	added: Record<string, Schema>;
	required: string[];
	hasAdditions: boolean;
	/** Whether it is an object with properties, rather than a union or a value */
	hasProperties: boolean;
};

/** Body that routes take and that the writes of its resource do not describe, alone or as the elements of a list. */
type Body = {
	resource: Resource;
	schema: Schema;
	content: Content;
	isList: boolean;
	/** Method of the route that the schema was read on */
	method: string;
	routes: string[];
};

export type NamedBody = Body & Named;

/** Class that a route takes, alone or as the elements of a list. */
export type TakenClass = { route: string; schema: Schema; isList: boolean };

const VERBS: Record<string, string | undefined> = {
	POST: "Create",
	PUT: "Replace",
	PATCH: "Update",
};

const isResource = (schema: Schema, api: Api) =>
	api.resources.has(className(schemaName(schema), api));

/** Schemas that a body puts together, with those of a component that extends the one of a resource. */
const partsIn = (schema: Schema, api: Api): Schema[] => {
	const { $ref, allOf, ...own } = schema;
	const name = schemaName(schema);
	const component = name && !isResource(schema, api) && api.schemas[name];
	const extended = component ? partsIn(component, api) : [];
	return [
		...(extended.some((part) => isResource(part, api))
			? extended
			: classesOf(name).length
				? [{ $ref }]
				: []),
		...partsOf(allOf).flatMap((part) => partsIn(part, api)),
		own,
	];
};

const contentOf = (schema: Schema, api: Api): Content => {
	const parts = partsIn(schema, api);
	const resource = parts.find((part) => isResource(part, api));
	const base = resource ?? parts.find(({ $ref }) => $ref);
	const additions = { allOf: parts.filter((part) => part !== base) };
	const added = propertiesOf(additions, api.schemas);
	const required = requiredOf(additions, api.schemas);
	const hasAdditions = Object.keys(added).length > 0 || required.length > 0;
	return {
		kind: resource ? "resource" : base ? "class" : "inline",
		base: base ?? {},
		added,
		required,
		hasAdditions,
		hasProperties:
			!parts.some((part) => alternativesOf(part).length) &&
			(base ? !isValue(schemaName(base), api) : hasAdditions),
	};
};

/** Resource that a body belongs to: the one of its component, else the last one whose collection is in the path. */
const resourceOf = (base: Schema, route: string, api: Api) => {
	const resources = [...api.resources.values()];
	const segments = pathOf(route).split("/");
	const onPath = segments.flatMap((segment, index) => {
		const path = segments.slice(0, index + 1).join("/");
		return (
			resources.find(({ collection }) => collection === path) ??
			resourceAt(api, segment) ??
			[]
		);
	});
	const name = schemaName(base);
	return (
		api.resources.get(className(name, api)) ??
		api.resources.get(resourceName(name, api) ?? "") ??
		onPath.pop()
	);
};

/** Properties of a body: those that the route lists, even when its component only returns them, then those that the component takes. */
const takenProperties = (
	{ resource, content, isList, method }: Body,
	schemas: Schemas,
): Record<string, Schema> => {
	const { kind, base, added, required } = content;
	const own = propertiesOf(base, schemas);
	const known: Record<string, Schema> = {
		...propertiesOf(resource.read, schemas),
		...own,
		...added,
		"@id": { type: "string", format: "iri-reference" },
	};
	const isIdentified = isList && method !== "POST" && kind === "resource";
	const identifier = [resource.identifier, "id"].find((name) => known[name]);
	const listed = new Set([
		...Object.keys(added).filter((name) => !added[name].readOnly),
		...required,
		...(isIdentified && identifier ? [identifier] : []),
	]);
	return Object.fromEntries([
		...[...listed].map((name) => [name, { ...known[name], readOnly: false }]),
		...Object.entries(own).filter(([name]) => !listed.has(name)),
	]);
};

/** Writes a body, or the elements of the one that is a list. */
const writeElement = (context: Context, body: Body, path?: string) => {
	const { api } = context;
	const { resource, schema, content, isList, method } = body;
	const { kind, base, required, hasAdditions, hasProperties } = content;
	const isMerged = method === "PATCH" && (kind !== "class" || hasAdditions);
	const scope = scopeOf(
		context,
		(kind === "class" && resourceName(schemaName(base), api)) || resource.name,
		base,
		{
			sent: isMerged ? "partial" : kind === "class" ? "typed" : "required",
			path,
		},
	);
	const filled = requiredIn(base, scope);
	const type = hasProperties
		? takenType(
				takenProperties(body, api.schemas),
				[...required, ...filled],
				scope,
				filled,
			)
		: typeOf(schema, { ...scope, stack: [] });
	return isList && isNullable(schema) ? `${type} | null` : type;
};

const writeBody = (context: Context, body: Body, path: string) => {
	const type = writeElement(context, body, path);
	const isObject = /^\{(?:\n\t.*)*\n\}$/.test(type);
	return !body.isList ? type : isObject ? `${type}[]` : listOf(type);
};

/** Whether a body is what the route of its resource takes, by its groups and properties or by its type, whatever it requires. */
const isStandard = (context: Context, { resource, schema, content }: Body) => {
	const { schemas } = context.api;
	const serialization = serializationOf(schema, schemas);
	const sent = (body: Schema) =>
		takenType(
			propertiesOf(body, schemas),
			[],
			scopeOf(context, resource.name, body, { sent: "partial" }),
		);
	return (
		!content.hasAdditions &&
		resource.writes.some(
			(write) =>
				serializationOf(write.schema, schemas) === serialization ||
				sent(write.schema) === sent(schema),
		)
	);
};

/** Routes whose body is deduced from the model of their items, which is the one of the resource or one that `readModels` reads. */
const deducedRoutes = (context: Context) =>
	new Set(
		[...context.api.resources.values()]
			.flatMap((resource) => {
				const own = itemRoutesOf(context, { resource, schema: resource.read });
				return resource.routes.filter(
					(route) =>
						own.includes(route) ||
						className(schemaName(route.read), context.api) === resource.name,
				);
			})
			.flatMap(({ writes }) => writes.map(({ route }) => route)),
	);

/** Reads the bodies that the writes of the resources do not describe, and the classes that routes take as they are. */
export const readBodies = (context: Context) => {
	const { api } = context;
	const standard = new Set(
		[...api.resources.values()]
			.flatMap(({ writes }) => writes)
			.map(({ schema }) => schemaName(schema)),
	);
	const deduced = deducedRoutes(context);
	const classes: TakenClass[] = [];
	const bodies = new Map<string, Body>();
	requestsOf(operationsOf(api.paths)).forEach(({ route, schema: request }) => {
		const elements = elementsOf(request, api.schemas);
		const isList = elements !== undefined;
		const schema = elements ?? request;
		const content = contentOf(schema, api);
		const { kind, base, added, hasAdditions, hasProperties } = content;
		const resource = resourceOf(base, route, api);
		const isAlone = !isList && !hasAdditions;
		if (
			(!isList && (kind === "inline" || deduced.has(route))) ||
			(kind === "class" && isAlone && standard.has(schemaName(base)))
		) {
			return;
		}
		const isWhole = hasProperties && !Object.keys(added).length;
		if (kind === "class" && (isAlone || (!resource && isWhole))) {
			classes.push({ route, schema: base, isList });
			return;
		}
		if (!resource) {
			return;
		}
		const method = methodOf(route);
		const routes = [route];
		const body = { resource, schema, content, isList, method, routes };
		const type = writeElement(context, body);
		if (
			type === "{}" ||
			type === "unknown" ||
			(!isList && isStandard(context, body))
		) {
			return;
		}
		const key = `${resource.name} ${isList} ${type}`;
		const known = bodies.get(key);
		bodies.set(
			key,
			known ? { ...known, routes: sortRoutes([...known.routes, route]) } : body,
		);
	});
	return { classes, bodies: [...bodies.values()] };
};

/** Names bodies after their routes, with `List` when a single body has the name of a list, and the method when it tells two bodies apart. */
export const nameBodies = (
	bodies: Body[],
	api: Api,
	taken: Set<string>,
): NamedBody[] => {
	const singles = new Set(
		[
			...[...api.resources.values()].map((resource) => ({
				resource,
				routes: resource.routes.map(({ collection }) => collection),
			})),
			...bodies.filter(({ isList }) => !isList),
		].flatMap(({ resource, routes }) =>
			routes.map((route) => routeNames(resource, route, api)[0]),
		),
	);
	const namesOf = ({ resource, isList }: Body, route: string) =>
		routeNames(resource, route, api).map((name) =>
			isList && (name.endsWith(resource.name) || singles.has(name))
				? `${name}List`
				: name,
		);
	const uses = bodies.flatMap((body) =>
		body.routes.map((route) => ({
			body,
			method: methodOf(route),
			name: namesOf(body, route)[0],
		})),
	);
	return nameByRoute(
		bodies,
		taken,
		(body, route) => {
			const names = namesOf(body, route);
			const isShared = uses.some(
				(other) =>
					other.name === names[0] &&
					other.body !== body &&
					other.method !== methodOf(route),
			);
			const verb = (isShared && VERBS[methodOf(route)]) || "";
			return freeName(names, `${verb}Body`, api, taken);
		},
		({ resource, content }) =>
			`${groupsName(resource, groupsOf(content.base))}Body`,
	);
};

export const declareBody = (context: Context, body: NamedBody) =>
	declareNamed(body, body.isList ? "List taken by" : "Taken by", (edits) =>
		writeBody({ ...context, edits }, body, body.name),
	);
