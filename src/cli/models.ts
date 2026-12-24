import { declareNamed, type Declaration } from "./declaration.ts";
import {
	freeName,
	groupsName,
	iriOf,
	methodOf,
	nameByRoute,
	routeNames,
	sortRoutes,
	type Named,
} from "./names.ts";
import {
	answersOf,
	groupsOf,
	isLinked,
	operationsOf,
	propertiesOf,
	schemaName,
	serializationOf,
	type Schema,
} from "./openapi.ts";
import { className, type Api, type Resource, type Route } from "./resources.ts";
import {
	returnedType,
	scopeOf,
	type Context,
	type ScopeOptions,
} from "./schema-type.ts";
import { declaredUnion, pathLiteral } from "./typescript.ts";

/** Serialization of a resource, and the routes that return it. */
type Model = { resource: Resource; schema: Schema; routes: string[] };

export type NamedModel = Model & Named;

const ANSWERS: Record<string, string | undefined> = {
	POST: "Created",
	PUT: "Updated",
	PATCH: "Updated",
};

/** Properties that the writes of some routes take. */
export const writtenBy = (routes: Route[], { schemas }: Api) =>
	propertiesOf(
		{
			allOf: routes.flatMap(({ writes }) => writes.map(({ schema }) => schema)),
		},
		schemas,
	);

const writeModel = (
	context: Context,
	{ resource, schema }: Omit<Model, "routes">,
	writers: Route[] = [],
	options: ScopeOptions = {},
) =>
	returnedType(
		propertiesOf(schema, context.api.schemas),
		scopeOf(context, resource.name, schema, {
			selectable: context.api.selectable.has(resource.name),
			self: resource.name,
			...options,
		}),
		{ written: writtenBy(writers, context.api) },
	);

/** Routes of a resource whose items are a model. */
export const itemRoutesOf = (
	context: Context,
	{ resource, schema }: Omit<Model, "routes">,
) => {
	const { api } = context;
	const classes = [resource.name, className(schemaName(schema), api)];
	const serialization = serializationOf(schema, api.schemas);
	const type = writeModel(context, { resource, schema });
	return resource.routes.filter(
		({ read }) =>
			classes.includes(className(schemaName(read), api)) &&
			(serializationOf(read, api.schemas) === serialization ||
				writeModel(context, { resource, schema: read }) === type),
	);
};

/** Routes whose writes take the properties of a model: its items are the model, or its collection lists it. */
const writersOf = (context: Context, { routes, ...model }: Model) => {
	const items = itemRoutesOf(context, model);
	return model.resource.routes.filter(
		(route) =>
			items.includes(route) || routes.includes(`GET ${route.collection}`),
	);
};

/** Reads the models that routes return besides the one of the item. */
export const readModels = (context: Context): Model[] => {
	const { api } = context;
	const models: (Model & { serialization: string; type: string })[] = [];
	answersOf(operationsOf(api.paths)).forEach(({ route, schema }) => {
		const resource = api.resources.get(className(schemaName(schema), api));
		if (!resource) {
			return;
		}
		const [item, model] = [resource.read, schema].map((schema) => ({
			serialization: serializationOf(schema, api.schemas),
			type: writeModel(context, { resource, schema }),
		}));
		if (
			item.serialization === model.serialization ||
			item.type === model.type
		) {
			return;
		}
		const own = models.filter((other) => other.resource === resource);
		const known =
			own.find(({ serialization }) => serialization === model.serialization) ??
			own.find(({ type }) => type === model.type);
		if (known) {
			known.routes.push(route);
		} else {
			models.push({ resource, schema, routes: [route], ...model });
		}
	});
	return models.map(({ resource, schema, routes }) => ({
		resource,
		schema,
		routes: sortRoutes([...new Set(routes)], `GET ${resource.collection}`),
	}));
};

/** Names models after their routes: `UserList` for the collection of the resource, `UserCreated` for the answer of its creation. */
export const nameModels = (
	models: Model[],
	api: Api,
	taken: Set<string>,
): NamedModel[] =>
	nameByRoute(
		models,
		taken,
		({ resource }, route) => {
			if (route === `GET ${resource.collection}`) {
				return `${resource.name}List`;
			}
			const answer = ANSWERS[methodOf(route)];
			return (
				freeName(routeNames(resource, route, api), "", api, taken) ??
				(answer && `${resource.name}${answer}`)
			);
		},
		({ resource, schema }) => groupsName(resource, groupsOf(schema)),
	);

/** Declares the IRI of a resource, on all the routes that read one of its items. */
export const declareIri = (
	{ api, library }: Context,
	{ name, routes }: Resource,
): Declaration => {
	const types = routes.map(({ collection, item, identifier, read }) => {
		const ids = [propertiesOf(read, api.schemas)[identifier]?.type]
			.flat()
			.filter((type) => type !== "null");
		const isNumeric =
			item &&
			ids.length > 0 &&
			ids.every((type) => type === "integer" || type === "number");
		const id = isNumeric
			? ""
			: ids.join() === "string"
				? ", string"
				: ", string | number";
		const path = item
			? pathLiteral(`${api.base}${collection}`.slice(1), () => "string")
			: "string";
		return `${library.Iri}<${path}${id}>`;
	});
	return {
		name: iriOf(name),
		type: () => declaredUnion(iriOf(name), [...new Set(types)]),
	};
};

export const declareItem = (
	context: Context,
	resource: Resource,
): Declaration => {
	const model = { resource, schema: resource.read, routes: [] };
	return {
		name: resource.name,
		type: (edits) =>
			writeModel({ ...context, edits }, model, writersOf(context, model), {
				path: resource.name,
			}),
	};
};

export const declareModel = (
	context: Context,
	model: NamedModel,
): Declaration[] => {
	const { name, resource, schema } = model;
	return declareNamed(
		model,
		`Returned${isLinked(schemaName(schema)) ? "" : " in plain JSON"} by`,
		(edits) =>
			writeModel({ ...context, edits }, model, writersOf(context, model), {
				path: name,
				self: name,
				selectable:
					context.api.selectable.has(resource.name) && !groupsOf(schema),
			}),
	);
};
