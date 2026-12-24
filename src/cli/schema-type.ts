import { editedType, type Edits } from "./edits.ts";
import { iriOf, type Library } from "./names.ts";
import {
	alternativesOf,
	isLinked,
	isNullable,
	ownRequired,
	partsOf,
	propertiesOf,
	requiredOf,
	schemaName,
	type Schema,
} from "./openapi.ts";
import { resourceName, type Api } from "./resources.ts";
import {
	indent,
	listOf,
	objectOf,
	propertyKey,
	unionOf,
} from "./typescript.ts";

/** What every type of the file is written with. */
export type Context = {
	api: Api;
	library: Library;
	/** Generated types by the component they are written from */
	names: Map<string, string>;
	edits: Edits;
	keepNullValues: boolean;
};

/** Where a schema is written. */
export type Scope = Context & {
	/** Class and property that hold the schema, which give the target of a relation */
	owner: string;
	property: string;
	/** Components being written, from the outermost to the innermost, none for a schema described in place */
	stack: string[];
	/** Path of the property in the config, none for a type that is only compared */
	path?: string;
	/** Name of the outermost type, for a component that holds itself */
	self?: string;
	/** Whether a relation can also be read as the resource it targets */
	selectable?: boolean;
	/** What the components of a body require, none for what the API returns: nothing, what they list, or also what an input class declares */
	sent?: "partial" | "required" | "typed";
};

export type ScopeOptions = Partial<
	Pick<Scope, "path" | "self" | "selectable" | "sent" | "keepNullValues">
>;

export const scopeOf = (
	context: Context,
	owner: string,
	schema: Schema,
	options: ScopeOptions = {},
): Scope => ({
	...context,
	owner,
	property: "",
	stack: [schemaName(schema)].filter((name) => name !== undefined),
	...options,
});

export const pathIn = ({ path }: Scope, property: string) =>
	path === undefined ? undefined : `${path}.${property}`;

const twinOf = (name: string, { twins }: Api) =>
	name.replace(/^[^.-]+/, (base) => twins.get(base) ?? base);

const isSame = (name: string, other: string, api: Api) => {
	const [keys, others] = [name, other].map((component) =>
		Object.keys(propertiesOf(api.schemas[component], api.schemas)).join(),
	);
	return (
		name === other ||
		(twinOf(name, api) === twinOf(other, api) && keys === others)
	);
};

type Property = { readOnly?: boolean; optional: boolean; nullable: boolean };

const objectType = (
	properties: Record<string, Schema>,
	scope: Scope,
	describe: (name: string, schema: Schema) => Property | undefined,
) =>
	objectOf(
		Object.entries(properties).flatMap(([name, schema]) => {
			const property = describe(name, schema);
			const path = pathIn(scope, name);
			const edited =
				property &&
				editedType(
					scope.edits,
					path,
					() =>
						`${typeOf(schema, { ...scope, property: name, path })}${property.nullable ? " | null" : ""}`,
				);
			return edited
				? [
						`${property.readOnly ? "readonly " : ""}${propertyKey(name)}${property.optional || edited.optional ? "?" : ""}: ${edited.type};`,
					]
				: [];
		}),
	);

/** Object as the API returns it, whose properties are read only when they are not among the written ones. */
export const returnedType = (
	properties: Record<string, Schema>,
	scope: Scope,
	{
		written,
		required,
	}: { written?: Record<string, Schema>; required?: string[] } = {},
) =>
	objectType(properties, scope, (name, schema) => {
		const canBeNull = isNullable(schema);
		return schema.writeOnly || name.startsWith("@")
			? undefined
			: {
					readOnly:
						schema.readOnly || (written && !Object.hasOwn(written, name)),
					optional: canBeNull || required?.includes(name) === false,
					nullable: canBeNull && scope.keepNullValues,
				};
	});

/** Properties that a body has to hold: those its schema requires, but for a component taken in parts, and those an input class declares without a default. */
export const requiredIn = (
	schema: Schema,
	{ api: { schemas }, sent, stack }: Scope,
) => {
	if (sent === "partial") {
		return stack.length ? [] : (ownRequired(schema) ?? []);
	}
	const properties = propertiesOf(schema, schemas);
	const declared = Object.keys(properties).filter(
		(name) =>
			!isNullable(properties[name]) && properties[name].default === undefined,
	);
	return [
		...requiredOf(schema, schemas),
		...(sent === "typed" ? declared : []),
	].filter((name) => !properties[name]?.readOnly);
};

/** Object as the API takes it, with the properties that it has to hold and those that cannot be null. */
export const takenType = (
	properties: Record<string, Schema>,
	required: string[],
	scope: Scope,
	filled = required,
) =>
	objectType(properties, scope, (name, schema) =>
		(schema.readOnly ?? name.startsWith("@"))
			? undefined
			: {
					optional: !required.includes(name),
					nullable: isNullable(schema) && !filled.includes(name),
				},
	);

/** Whether a component is a list, an enumeration or a union rather than an object with properties. */
export const isValue = (name = "", { schemas }: Api) =>
	name in schemas && !schemas[name].properties && !schemas[name].allOf;

/** Relation that the API gives as an IRI, the one of any resource when the target is unknown. */
const relationTypes = ({
	api,
	edits,
	library,
	owner,
	property,
	selectable,
}: Scope) => {
	const target =
		property === "@id" ? owner : api.targets.get(`${owner}.${property}`);
	if (!target || !api.resources.has(target)) {
		return [library.AnyIri];
	}
	return selectable && !edits.skipped.has(target)
		? [target, iriOf(target)]
		: [iriOf(target)];
};

/** Relation that holds properties of its resource, on one line when it is short. */
const embeddedType = (type: string, iri: string, { library }: Scope) => {
	const line = `${library.Embedded}<${type.replace(/\n\t*/g, " ").replace(/; }$/, " }")}, ${iri}>`;
	return line.length <= 60 &&
		type.split("{").length === 2 &&
		!type.includes("//")
		? line
		: `${library.Embedded}<\n\t${indent(type)},\n\t${iri}\n>`;
};

const componentTypes = (
	schema: Schema,
	name: string,
	scope: Scope,
): string[] => {
	const { api, library, names, self, sent, stack } = scope;
	if (isValue(name, api)) {
		const inner = stack.slice(stack.lastIndexOf(name));
		return stack.includes(name) && inner.every((other) => isValue(other, api))
			? ["unknown"]
			: typesOf(api.schemas[name], { ...scope, stack: [...stack, name] });
	}
	const target = resourceName(name, api) ?? name;
	const iri = iriOf(target);
	const isResource = api.resources.has(target);
	const isOpen = stack.some((other) => isSame(other, name, api));
	const properties = propertiesOf(schema, api.schemas);
	const inner = {
		...scope,
		owner: target,
		stack: [...stack, name],
		sent: isResource && sent === "typed" ? ("required" as const) : sent,
	};
	if (sent) {
		const type = isOpen
			? "{ [key: string]: unknown }"
			: takenType(properties, requiredIn(schema, inner), inner);
		return !isResource ? [type] : isOpen ? [iri] : [iri, type];
	}
	const isEmbedded = isResource && isLinked(name);
	if (isOpen) {
		const type =
			(self !== undefined && isSame(stack[0], name, api)
				? self
				: [...names].find(([other]) => isSame(other, name, api))?.[1]) ??
			"{ [key: string]: unknown }";
		return [isEmbedded ? `${library.Embedded}<${type}, ${iri}>` : type];
	}
	const type = returnedType(properties, inner);
	return [isEmbedded ? embeddedType(type, iri, scope) : type];
};

const intersectionOf = (
	{ allOf, anyOf, oneOf, ...own }: Schema,
	scope: Scope,
) => {
	const parts = [
		...partsOf(allOf),
		{ anyOf, oneOf },
		...(own.properties ? [own] : []),
	]
		.map((part) => typesOf(part, scope))
		.filter((types) => unionOf(types) !== "unknown");
	return parts.length < 2
		? (parts[0] ?? ["unknown"])
		: [
				parts
					.map(unionOf)
					.map((part) => (part.includes(" | ") ? `(${part})` : part))
					.join(" & "),
			];
};

const valueType = (schema: Schema, scope: Scope) =>
	`${typeOf(schema, scope)}${isNullable(schema) ? " | null" : ""}`;

/** Members of the union that a schema is written as. */
export const typesOf = (schema: Schema, scope: Scope): string[] => {
	const alternatives = alternativesOf(schema);
	const isUnion = alternatives.length > 0;
	const isPart = partsOf(schema.allOf).length > 0 || schema.properties;
	if (isUnion && !isPart) {
		return alternatives.flatMap((alternative) => typesOf(alternative, scope));
	}
	const name = schemaName(schema);
	if (name) {
		return componentTypes(schema, name, scope);
	}
	if (isUnion || partsOf(schema.allOf).length) {
		return intersectionOf(schema, scope);
	}
	if (schema.const !== undefined && schema.const !== null) {
		return [JSON.stringify(schema.const)];
	}
	const values = (schema.enum ?? []).filter((value) => value !== null);
	if (values.length) {
		return values.map((value) => JSON.stringify(value));
	}
	const types = [schema.type].flat().filter((type) => type && type !== "null");
	if (types.length > 1) {
		return types.flatMap((type) => typesOf({ ...schema, type }, scope));
	}
	const [type] = types;
	if (schema.format === "iri-reference") {
		return relationTypes(scope);
	}
	if (type === "array") {
		const list =
			schema.maxItems === 0
				? "[]"
				: listOf(valueType(schema.items ?? {}, scope));
		return [scope.sent ? `readonly ${list}` : list];
	}
	if (schema.properties && (!type || type === "object")) {
		const required = ownRequired(schema);
		return [
			scope.sent
				? takenType(
						schema.properties,
						(scope.sent === "typed" && required) || requiredIn(schema, scope),
						scope,
						[],
					)
				: returnedType(schema.properties, scope, { required }),
		];
	}
	if (type === "object") {
		const values = schema.additionalProperties;
		return [
			`{ [key: string]: ${typeof values === "object" ? valueType(values, scope) : "unknown"} }`,
		];
	}
	if (type === "integer" || type === "number") {
		return ["number"];
	}
	return [type === "string" || type === "boolean" ? type : "unknown"];
};

export const typeOf = (schema: Schema, scope: Scope): string =>
	unionOf(typesOf(schema, scope));
