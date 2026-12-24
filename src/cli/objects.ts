import { type TakenClass } from "./bodies.ts";
import { type Block } from "./declaration.ts";
import {
	joinWords,
	otherWords,
	reserve,
	sortRoutes,
	wordsOf,
} from "./names.ts";
import {
	answersOf,
	classesOf,
	groupsOf,
	operationsOf,
	propertiesOf,
	schemaName,
	type Schema,
} from "./openapi.ts";
import { className, resourceName, type Api } from "./resources.ts";
import {
	requiredIn,
	returnedType,
	scopeOf,
	takenType,
	type Context,
	type ScopeOptions,
} from "./schema-type.ts";
import { comment } from "./typescript.ts";

/** Object of a class that is no resource, by the routes that exchange it. */
type PlainObject = {
	schema: Schema;
	returned: string[];
	taken: string[];
	listed: string[];
};

export type NamedObject = PlainObject & { name: string };

const classOf = (schema: Schema) => classesOf(schemaName(schema)).pop() ?? "";

const ownerOf = (schema: Schema, api: Api) =>
	resourceName(schemaName(schema), api) ?? "";

const writeReturned = (
	context: Context,
	schema: Schema,
	options?: ScopeOptions,
) =>
	returnedType(
		propertiesOf(schema, context.api.schemas),
		scopeOf(context, ownerOf(schema, context.api), schema, options),
	);

const writeTaken = (
	context: Context,
	schema: Schema,
	options?: ScopeOptions,
) => {
	const scope = scopeOf(context, ownerOf(schema, context.api), schema, {
		...options,
		sent: "typed",
	});
	return takenType(
		propertiesOf(schema, context.api.schemas),
		requiredIn(schema, scope),
		scope,
	);
};

/** Reads the classes that routes return or take and that no type of a resource describes. */
export const readObjects = (
	context: Context,
	classes: TakenClass[],
): PlainObject[] => {
	const { api } = context;
	const standard = new Set(
		[...api.resources.values()].map(({ read }) => schemaName(read)),
	);
	const objects = new Map<string, PlainObject>();
	const add = (
		use: "returned" | "taken" | "listed",
		route: string,
		schema: Schema,
	) => {
		const properties = propertiesOf(schema, api.schemas);
		const returned = [
			classOf(schema),
			writeReturned(context, schema),
			...Object.keys(properties).filter((name) => properties[name].writeOnly),
		].join();
		const key =
			use === "returned" || objects.has(returned)
				? returned
				: `${returned} ${writeTaken(context, schema)}`;
		const object = objects.get(key) ?? {
			schema,
			returned: [],
			taken: [],
			listed: [],
		};
		objects.set(key, {
			...object,
			[use]: sortRoutes([...new Set([...object[use], route])]),
		});
	};
	answersOf(operationsOf(api.paths))
		.filter(({ schema }) => {
			const name = schemaName(schema);
			return (
				classesOf(name).length > 0 &&
				!api.resources.has(className(name, api)) &&
				!standard.has(name)
			);
		})
		.forEach(({ route, schema }) => add("returned", route, schema));
	classes.forEach(({ route, schema, isList }) =>
		add(isList ? "listed" : "taken", route, schema),
	);
	return [...objects.values()];
};

/** Names objects after their class, with their resource and their groups when several have the same one. */
export const nameObjects = (
	objects: PlainObject[],
	api: Api,
	taken: Set<string>,
): NamedObject[] => {
	const keyOf = ({ name, returned, taken, listed }: NamedObject) =>
		`${name} ${sortRoutes([...returned, ...taken, ...listed])[0]}`;
	return objects
		.map((object) => {
			const type = classOf(object.schema);
			const owner = ownerOf(object.schema, api);
			const isShared = objects.some(
				(other) => other !== object && classOf(other.schema) === type,
			);
			const groups = joinWords(
				otherWords(groupsOf(object.schema), wordsOf(type)),
			);
			return {
				...object,
				name: isShared
					? `${type.startsWith(owner) ? "" : owner}${type}${groups}`
					: type,
			};
		})
		.sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1))
		.map((object) => ({ ...object, name: reserve(taken, object.name) }));
};

export const declareObject = (context: Context, object: NamedObject): Block => {
	const { name, schema, returned, taken, listed } = object;
	const uses = [
		["Returned by", returned],
		["Taken by", taken],
		["Taken as a list by", listed],
	] as const;
	const isTaken = taken.length + listed.length > 0;
	return {
		name,
		declarations: [
			{
				name,
				comment: comment(
					uses
						.filter(([, routes]) => routes.length)
						.map(([use, routes]) => `${use} ${routes.join(", ")}.`)
						.join(" "),
				),
				type: (edits) =>
					(returned.length ? writeReturned : writeTaken)(
						{ ...context, edits },
						schema,
						{
							keepNullValues: context.keepNullValues || isTaken,
							self: name,
							path: name,
						},
					),
			},
		],
	};
};
