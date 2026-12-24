export type Schema = {
	$ref?: string;
	allOf?: Schema[];
	anyOf?: Schema[];
	oneOf?: Schema[];
	type?: string | string[];
	format?: string;
	enum?: unknown[];
	const?: unknown;
	default?: unknown;
	items?: Schema;
	maxItems?: number;
	properties?: Record<string, Schema>;
	additionalProperties?: Schema | boolean;
	required?: string[];
	readOnly?: boolean;
	writeOnly?: boolean;
	nullable?: boolean;
};

export type Schemas = Record<string, Schema>;

type Content = { content?: Record<string, { schema?: Schema }> };

export type Operation = {
	parameters?: { name?: string; in?: string; schema?: Schema }[];
	requestBody?: Content;
	responses?: Record<string, Content>;
};

/** Operation of a route, such as `POST /books`. */
export type RouteOperation = Operation & { route: string };

/** What a route takes or answers with. */
export type Exchange = { route: string; schema: Schema };

export type PathItem = Partial<
	Record<"get" | "post" | "put" | "patch" | "delete", Operation>
>;

export type OpenApiDocument = {
	servers?: { url?: string }[];
	paths?: Record<string, PathItem>;
	components?: { schemas?: Schemas };
};

const METHODS = ["get", "post", "put", "patch"] as const;

const JSON_TYPES = [
	"application/ld+json",
	"application/json",
	"application/merge-patch+json",
];

const FORMATS = ["jsonld", "jsonhal", "jsonapi", "jsonMergePatch"];

/** Components that API Platform extends in JSON-LD, such as `HydraItemBaseSchema`. */
const BASE_COMPONENT = /^Hydra\w*BaseSchema/;

export const schemaOf = (content: Content | undefined) =>
	JSON_TYPES.map((type) => content?.content?.[type]?.schema).find(Boolean);

export const operationsOf = (
	paths: Record<string, PathItem>,
): RouteOperation[] =>
	Object.entries(paths).flatMap(([path, item]) =>
		METHODS.map((method) => ({
			route: `${method.toUpperCase()} ${path}`,
			...item[method],
		})),
	);

export const requestsOf = (operations: RouteOperation[]): Exchange[] =>
	operations.flatMap(({ route, requestBody }) => {
		const schema = schemaOf(requestBody);
		return schema ? [{ route, schema }] : [];
	});

export const partsOf = (parts: Schema[] | undefined): Schema[] =>
	Array.isArray(parts)
		? parts
		: typeof parts === "object" && parts !== null
			? [parts]
			: [];

/** Schema of the members of a collection. */
export const membersOf = (collection: Schema | undefined) =>
	[collection, ...partsOf(collection?.allOf)]
		.map((part) => part?.properties)
		.map((properties) => properties?.member ?? properties?.["hydra:member"])
		.find(Boolean)?.items;

/** What some operations answer with, then the members of the collections among them. */
export const answersOf = (operations: RouteOperation[]): Exchange[] =>
	operations.flatMap(({ route, responses }) => {
		const answers = ["200", "201"].map((status) =>
			schemaOf(responses?.[status]),
		);
		return [...answers, ...answers.map(membersOf)].flatMap((schema) =>
			schema ? [{ route, schema }] : [],
		);
	});

export const schemaName = (schema: Schema | undefined) =>
	schema?.$ref?.split("/").pop();

/** Classes that name a component, `Book` then `BookOutput` for `Book.BookOutput.jsonld-read`. */
export const classesOf = (name = "") =>
	BASE_COMPONENT.test(name)
		? []
		: name
				.replace(/-.*$/, "")
				.split(".")
				.filter((part) => part && !FORMATS.includes(part));

/** Elements of a body that is a list. */
export const elementsOf = (body: Schema | undefined, schemas: Schemas) =>
	(schemas[schemaName(body) ?? ""] ?? body)?.items;

export const isLinked = (name = "") =>
	name.replace(/-.*$/, "").split(".").includes("jsonld");

export const groupsOf = (schema: Schema) =>
	schemaName(schema)
		?.replace(/^[^-]*-?/, "")
		.replace(/(^|_)validation\..*$|\.jsonMergePatch$/, "") ?? "";

export const propertiesOf = (
	schema: Schema | undefined,
	schemas: Schemas,
): Record<string, Schema> =>
	schema
		? Object.assign(
				{},
				...[schemas[schemaName(schema) ?? ""], ...partsOf(schema.allOf)].map(
					(part) => propertiesOf(part, schemas),
				),
				schema.properties,
			)
		: {};

/** `required` of a schema alone, without the one of the component it references. */
export const ownRequired = (schema: Schema) =>
	Array.isArray(schema.required) ? schema.required : undefined;

export const requiredOf = (
	schema: Schema | undefined,
	schemas: Schemas,
): string[] =>
	schema
		? [schemas[schemaName(schema) ?? ""], ...partsOf(schema.allOf)]
				.flatMap((part) => requiredOf(part, schemas))
				.concat(ownRequired(schema) ?? [])
		: [];

/** What tells two serializations of a class apart: their groups and their properties. */
export const serializationOf = (schema: Schema, schemas: Schemas) =>
	`${groupsOf(schema)} ${Object.keys(propertiesOf(schema, schemas))
		.filter((property) => !property.startsWith("@"))
		.sort()
		.join()}`;

const isNull = (schema: Schema) =>
	[schema.type].flat().every((type) => type === "null");

/** Keys of a schema that say its type. */
const TYPE_KEYS = [
	"$ref",
	"type",
	"enum",
	"const",
	"properties",
	"allOf",
	"anyOf",
	"oneOf",
] as const;

/** Members of the union that a schema is, none when they only constrain the type that it says. */
export const alternativesOf = ({ anyOf, oneOf }: Schema) =>
	[anyOf, oneOf]
		.map(partsOf)
		.filter((parts) =>
			parts.every((part) => TYPE_KEYS.some((key) => part[key] !== undefined)),
		)
		.flat()
		.filter((part) => !isNull(part));

export const isNullable = (schema: Schema): boolean =>
	schema.nullable === true ||
	[schema.type].flat().includes("null") ||
	[
		...partsOf(schema.anyOf),
		...partsOf(schema.oneOf),
		...partsOf(schema.allOf),
	].some(isNullable);
