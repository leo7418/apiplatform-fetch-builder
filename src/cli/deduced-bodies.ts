import { declareNamed, type Declaration } from "./declaration.ts";
import { type Edits } from "./edits.ts";
import { itemRoutesOf, writtenBy, type NamedModel } from "./models.ts";
import { reserveByRoute, sortRoutes, type Named } from "./names.ts";
import { propertiesOf, type Schema } from "./openapi.ts";
import { type Resource, type Route } from "./resources.ts";
import { scopeOf, takenType, type Context } from "./schema-type.ts";

/** Model of the items of some routes that have writes. */
type WrittenModel = {
	resource: Resource;
	model: string;
	schema: Schema;
	writers: Route[];
};

/** Body deduced from a model, with what the writes of its routes take besides it. */
export type DeducedBody = WrittenModel & Named;

/** Properties that some writes take and that a model does not return. */
const writeExtras = (
	context: Context,
	{ resource, schema, writers }: WrittenModel,
	path?: string,
) => {
	const model = propertiesOf(schema, context.api.schemas);
	const extras = Object.entries(writtenBy(writers, context.api)).filter(
		([name, { writeOnly }]) => writeOnly || !Object.hasOwn(model, name),
	);
	return takenType(
		Object.fromEntries(extras),
		[],
		scopeOf(context, resource.name, resource.read, { sent: "partial", path }),
	);
};

/** Groups the routes of a model by what their writes take besides it, those that take no more than the route of the resource with it. */
const groupWriters = (context: Context, model: WrittenModel) => {
	const extrasOf = (...writers: Route[]) =>
		writeExtras(context, { ...model, writers });
	const own = model.writers.filter(
		(route) => route === model.resource.routes[0],
	);
	const groups = new Map<string, Route[]>();
	model.writers.forEach((route) => {
		const isCovered = extrasOf(...own, route) === extrasOf(...own);
		const extras = extrasOf(...(isCovered ? own : [route]));
		groups.set(extras, [...(groups.get(extras) ?? []), route]);
	});
	groups.delete("{}");
	return [...groups.values()];
};

/** Names the bodies deduced from the models of the items of a resource, for the routes whose writes take more than these models return. */
export const deduceBodies = (
	context: Context,
	resource: Resource,
	models: NamedModel[],
	ownName: string,
	taken: Set<string>,
): DeducedBody[] =>
	[{ resource, schema: resource.read, name: resource.name }, ...models].flatMap(
		(item) => {
			const model = {
				resource,
				model: item.name,
				schema: item.schema,
				writers: itemRoutesOf(context, item).filter(
					({ writes }) => writes.length,
				),
			};
			return groupWriters(context, model).map((writers) => {
				const requests = writers.flatMap(({ writes }) => writes);
				const routes = sortRoutes([
					...new Set(requests.map(({ route }) => route)),
				]);
				const names = writers.includes(resource.routes[0])
					? [{ name: ownName, routes }]
					: reserveByRoute(resource, routes, "Body", context.api, taken);
				return { ...model, writers, name: names[0].name, names };
			});
		},
	);

/** Declares a deduced body, without a comment when only the route of the resource takes it. */
export const declareDeducedBody = (
	context: Context,
	body: DeducedBody,
): Declaration[] => {
	const { name, model, resource, writers } = body;
	const type = (edits: Edits) => {
		const extras = writeExtras({ ...context, edits }, body, name);
		const deduced = `${context.library.WriteBody}<${model}>`;
		return extras === "{}" ? deduced : `${deduced} & ${extras}`;
	};
	const declarations = writers.every((route) => route === resource.routes[0])
		? [{ name, type }]
		: declareNamed(body, "Taken by", type);
	return declarations.map((declaration) => ({
		...declaration,
		isWritten: ({ skipped }) => !skipped.has(model),
	}));
};
