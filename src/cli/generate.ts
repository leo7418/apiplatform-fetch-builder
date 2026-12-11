type Schema = {
	$ref?: string;
	allOf?: Schema[];
	anyOf?: Schema[];
	oneOf?: Schema[];
	type?: string | string[];
	format?: string;
	enum?: unknown[];
	const?: unknown;
	items?: Schema;
	maxItems?: number;
	properties?: Record<string, Schema>;
	additionalProperties?: Schema | boolean;
	required?: string[];
	readOnly?: boolean;
	writeOnly?: boolean;
	nullable?: boolean;
};

type Content = { content?: Record<string, { schema?: Schema }> };

type Operation = {
	parameters?: { name?: string; in?: string; schema?: Schema }[];
	requestBody?: Content;
	responses?: Record<string, Content>;
};

type PathItem = Partial<
	Record<"get" | "post" | "put" | "patch" | "delete", Operation>
>;

export type OpenApiDocument = {
	servers?: { url?: string }[];
	paths?: Record<string, PathItem>;
	components?: { schemas?: Record<string, Schema> };
};

export type HydraDocument = Record<string, unknown>;

type Route = {
	path: string;
	item?: string;
	collection: string;
	identifier: string;
	read: Schema;
	writes: Schema[];
	selectable: boolean;
	output: boolean;
};

type Resource = Route & { name: string; routes: Route[] };

type Variant = { resource: Resource; schema: Schema; routes: string[] };

type Filter = {
	values: { schema: Schema; listed: boolean }[];
	keys: Map<string, Filter>;
};

type Query = { filters: Filter; sorts: Set<string> };

type Listing = { route: string; query: Query };

/** Changes to the generated file, for an API whose documentation cannot change. */
export type Config = {
	/** New name of a generated type, by the name the command gives it */
	rename?: Record<string, string>;
	/** Type written by hand for a generated type or a property, such as `User.settings.locale`, which a final `?` makes optional */
	types?: Record<string, string>;
	/** Generated types and properties to leave out */
	skip?: string[];
};

type Context = {
	schemas: Record<string, Schema>;
	resources: Map<string, Resource>;
	targets: Map<string, string>;
	aliases: Map<string, string>;
	taken: Set<string>;
	keepNullValues: boolean;
	selectable: boolean;
	stack: string[];
	names: Map<string, string>;
	given: Map<string, { type: string; optional: boolean }>;
	skipped: Set<string>;
	used: Set<string>;
	uses: Map<string, Map<string, number>>;
	path?: string;
	self?: string;
	sent?: "partial" | "required" | "typed";
};

type Declaration = {
	name: string;
	comment?: string | (() => string);
	type: () => string;
	isWritten?: () => boolean;
};

type Service = {
	name: string;
	path: string;
	at: string;
	isWritten: () => boolean;
	hasChildren: () => boolean;
	children: () => Map<string, string>;
};

const ITEM_PATH = /^\/(.+)\/\{([^/{}]+)\}$/;

const QUERY_NAME = /^([\w.-]+)((?:\[[\w.-]+\])*)(\[\])?$/;

const QUERY_OPTIONS =
	/^(?:page|itemsPerPage|pagination|properties(?:\[.*)?\[\])$/;

const RESOURCE_KEYS = [
	"iri",
	"model",
	"body",
	"collection",
	"filters",
	"sortBy",
	"output",
	"pagination",
	"children",
];

const WRITTEN: Record<string, string | undefined> = {
	POST: "Created",
	PUT: "Updated",
	PATCH: "Updated",
};

const SCALAR_TYPE =
	/^(?:"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|string|number|boolean|unknown)$/;

const NAMES =
	/\/\*[\s\S]*?\*\/|\/\/(?! As a service: )[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|(?<![\p{ID_Continue}$]|(?<!\.)\.)[\p{ID_Start}_$][\p{ID_Continue}$]*(?![\p{ID_Continue}$]|\??:)/gu;

const SUBSTITUTIONS = /\$\{((?:[^{}]|\{[^{}]*\})*)\}/g;

const mapNames = (text: string, change: (name: string) => string): string =>
	text.replace(NAMES, (token) =>
		token.startsWith("`")
			? token.replace(
					SUBSTITUTIONS,
					(_, inner: string) => `\${${mapNames(inner, change)}}`,
				)
			: /^["'/]/.test(token)
				? token
				: change(token),
	);

const namesIn = (text: string) => {
	const names = new Set<string>();
	mapNames(text, (name) => {
		names.add(name);
		return name;
	});
	return names;
};

const lib = (
	context: Context,
	name: "AnyIri" | "Embedded" | "Iri" | "WriteBody",
) => {
	let alias: string = name;
	while (context.taken.has(alias)) {
		alias = `Api${alias}`;
	}
	return alias;
};

const pathOf = (context: Context, property: string) =>
	context.path === undefined ? undefined : `${context.path}.${property}`;

const givenAt = (context: Context, path: string | undefined) => {
	if (path === undefined || !context.given.has(path)) {
		return undefined;
	}
	context.used.add(path);
	return context.given.get(path);
};

const countUses = (text: string, skipped: Set<string>) => {
	const counts = new Map<string, number>();
	mapNames(text, (name) => {
		if (skipped.has(name)) {
			counts.set(name, (counts.get(name) ?? 0) + 1);
		}
		return name;
	});
	return counts;
};

const noteUses = (context: Context, path: string | undefined, type: string) => {
	if (path !== undefined && context.skipped.size) {
		const counts = context.uses.get(path) ?? new Map<string, number>();
		countUses(type, context.skipped).forEach((count, name) =>
			counts.set(name, (counts.get(name) ?? 0) + count),
		);
		context.uses.set(path, counts);
	}
	return type;
};

const isSkipped = (context: Context, path: string | undefined) => {
	if (path === undefined || !context.skipped.has(path)) {
		return false;
	}
	context.used.add(path);
	return true;
};

const partsOf = (parts: Schema[] | undefined): Schema[] =>
	Array.isArray(parts)
		? parts
		: typeof parts === "object" && parts !== null
			? [parts]
			: [];

const schemaName = (schema: Schema | undefined) =>
	schema?.$ref?.split("/").pop();

const JSON_TYPES = [
	"application/ld+json",
	"application/json",
	"application/merge-patch+json",
];

const FORMATS = ["jsonld", "jsonhal", "jsonapi", "jsonMergePatch"];

const WORDS = /[A-Z]?[a-z\d]+|[A-Z]+(?![a-z])/g;

const baseName = (name: string | undefined) => name?.match(/^[^.-]+/)?.[0];

const isLinked = (name: string | undefined) =>
	(name ?? "").replace(/-.*$/, "").split(".").includes("jsonld");

const twinOf = (name: string, aliases: Map<string, string>) =>
	name.replace(/^[^.-]+/, (base) => aliases.get(base) ?? base);

const isSame = (name: string, other: string, context: Context) =>
	name === other ||
	(twinOf(name, context.aliases) === twinOf(other, context.aliases) &&
		Object.keys(propertiesOf(context.schemas[name], context)).join() ===
			Object.keys(propertiesOf(context.schemas[other], context)).join());

const groupsOf = (schema: Schema) =>
	schemaName(schema)
		?.replace(/^[^-]*-?/, "")
		.replace(/(^|_)validation\..*$|\.jsonMergePatch$/, "") ?? "";

const variantName = (resource: Resource, groups: string) => {
	const words = (groups.match(WORDS) ?? []).join("_");
	const own = resource.name.match(WORDS) ?? [];
	const spellings = [
		resource.collection.split("/").pop()?.match(WORDS) ?? [],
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
			text
				.split("_")
				.filter(
					(word, index, all) =>
						all.findIndex(
							(other) => other.toLowerCase() === word.toLowerCase(),
						) === index,
				)
				.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
				.join(""),
		)
		.find(Boolean);
	return `${resource.name}${suffix}`;
};

const routeName = (
	resource: Resource,
	route: string,
	{ resources, aliases }: Pick<Context, "resources" | "aliases">,
	resourceFirst = false,
) => {
	const own = resource.collection.split("/");
	const twins = [...aliases]
		.filter(([, stem]) => stem === resource.name)
		.map(([twin]) => twin.toLowerCase());
	const isOwn = (segment: string) =>
		segment === own[own.length - 1] ||
		twins.some((twin) =>
			segment
				.toLowerCase()
				.replace(/[^a-z\d]/g, "")
				.startsWith(twin),
		);
	const spelled = (text: string) => text.toLowerCase().replace(/[^a-z\d]/g, "");
	const parts = route
		.replace(/^\S+ /, "")
		.split("/")
		.flatMap((segment, index, segments) => {
			if (
				!segment ||
				segment.includes("{") ||
				(!isOwn(segment) && own.includes(segment))
			) {
				return [];
			}
			const [, key = ""] =
				/^\{(.+)(?:Id|_id)\}$/.exec(segments[index + 1] ?? "") ?? [];
			const singular =
				key && spelled(segment).startsWith(spelled(key).replace(/y$/, ""));
			return [
				isOwn(segment)
					? resource.name
					: ([...resources.values()].find(
							({ collection }) => collection.split("/").pop() === segment,
						)?.name ??
						((singular ? key : segment).match(WORDS) ?? [])
							.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
							.join("")),
			];
		});
	const others = parts.filter((part) => part !== resource.name).join("");
	const name =
		parts.includes(resource.name) || others.startsWith(resource.name)
			? parts.join("")
			: `${resource.name}${others}`;
	return !resourceFirst && /^[\p{ID_Start}_$]/u.test(name)
		? name
		: `${resource.name}${others}`;
};

const resourceName = (
	name: string | undefined,
	aliases: Map<string, string>,
) => {
	const base = baseName(name);
	return base && (aliases.get(base) ?? base);
};

const schemaOf = (content: Content | undefined) =>
	JSON_TYPES.map((type) => content?.content?.[type]?.schema).find(Boolean);

const hydra = (node: unknown, key: string): unknown =>
	typeof node === "object" && node !== null
		? ((node as Record<string, unknown>)[key] ??
			(node as Record<string, unknown>)[`hydra:${key}`])
		: undefined;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const readTargets = (
	document: HydraDocument | undefined,
	aliases: Map<string, string>,
) => {
	const classes = list(hydra(document, "supportedClass"));
	const titleOf = (item: unknown) => {
		const title = String(hydra(item, "title"));
		return aliases.get(title) ?? title;
	};
	const titles = new Map(
		classes.map((item) => [hydra(item, "@id"), titleOf(item)]),
	);
	const ids = [...new Set(classes.map((item) => hydra(item, "@id")))];
	const targets = new Map<string, string>();
	classes.forEach((item) =>
		list(hydra(item, "supportedProperty")).forEach((supported) => {
			const property = hydra(supported, "property");
			const range = JSON.stringify(
				hydra(property, "range") ?? hydra(property, "rdfs:range") ?? "",
			);
			const [id, ...others] = ids.filter((candidate) =>
				range.includes(JSON.stringify(candidate)),
			);
			const target = others.length ? undefined : titles.get(id);
			if (target) {
				targets.set(`${titleOf(item)}.${hydra(supported, "title")}`, target);
			}
		}),
	);
	return targets;
};

const isSelectable = (operation: Operation | undefined, read: Schema) =>
	!groupsOf(read) &&
	(operation?.parameters ?? []).some(({ name }) => name === "properties[]");

const writesOf = (operations: (Operation | undefined)[]) =>
	operations.flatMap((operation) => schemaOf(operation?.requestBody) ?? []);

const membersOf = (collection: Schema | undefined) =>
	[collection, ...partsOf(collection?.allOf)]
		.map((part) => part?.properties)
		.map((properties) => properties?.member ?? properties?.["hydra:member"])
		.find(Boolean)?.items;

const hasOutput = (writing: (Operation | undefined)[]) =>
	!writing.some((operation) => operation?.responses?.["204"]) ||
	writing.some(
		(operation) =>
			schemaOf(operation?.responses?.["200"]) ??
			schemaOf(operation?.responses?.["201"]),
	);

const readResources = (
	document: OpenApiDocument,
	aliases: Map<string, string>,
) => {
	const url = document.servers?.[0]?.url;
	const server = (typeof url === "string" ? url : "")
		.replace(/^(?:[a-z][a-z\d+.-]*:)?\/\/[^/]*/i, "")
		.replace(/^\/*|[?#].*$|\/+$/g, "");
	const base = server && !server.includes("{") ? `/${server}` : "";
	const resources = new Map<string, Resource>();
	const paths = Object.entries(document.paths ?? {});
	const items = paths.flatMap(([path, item]): (Route & { name: string })[] => {
		const [, prefix, identifier] = ITEM_PATH.exec(path) ?? [];
		const read = schemaOf(item.get?.responses?.["200"]);
		const name = resourceName(schemaName(read), aliases);
		if (!prefix || !identifier || !read || !name) {
			return [];
		}
		const collection = document.paths?.[`/${prefix}`];
		const writing = [collection?.post, item.put, item.patch];
		return [
			{
				name,
				path: `${base}/${prefix}`.slice(1),
				item: path,
				collection: `/${prefix}`,
				identifier,
				read,
				writes: writesOf(writing),
				selectable: isSelectable(collection?.get, read),
				output: hasOutput(writing),
			},
		];
	});
	const rank = ({ path, writes }: Route) => [
		path.split("{").length,
		path.split("/").length,
		writes.length ? 0 : 1,
	];
	const byOrder = (a: number[], b: number[]) =>
		a.map((value, index) => value - b[index]).find(Boolean) ?? 0;
	const ranked = [...items].sort((a, b) => byOrder(rank(a), rank(b)));
	ranked.forEach((item) => {
		if (!resources.has(item.name)) {
			resources.set(item.name, {
				...item,
				routes: ranked.filter(({ name }) => name === item.name),
			});
		}
	});
	paths
		.flatMap(([path, item]) => {
			const members = membersOf(schemaOf(item.get?.responses?.["200"]));
			const read = members ?? schemaOf(item.post?.responses?.["201"]);
			const returned = (schemaName(read) ?? "")
				.replace(/-.*$/, "")
				.split(".")
				.filter((part) => !FORMATS.includes(part));
			const name =
				returned.length === 1
					? resourceName(schemaName(read), aliases)
					: undefined;
			if (!read || !name || items.some((other) => other.name === name)) {
				return [];
			}
			const [, one] =
				paths.find(([other]) => `/${ITEM_PATH.exec(other)?.[1]}` === path) ??
				[];
			const writing = [item.post, one?.put, one?.patch];
			const route = {
				path: `${base}${path}`.slice(1),
				collection: path,
				identifier: "id",
				read,
				writes: writesOf(writing),
				selectable: isSelectable(item.get, read),
				output: hasOutput(writing),
			};
			return [{ name, route, order: [members ? 0 : 1, ...rank(route)] }];
		})
		.sort((a, b) => byOrder(a.order, b.order))
		.forEach(({ name, route }) => {
			if (!resources.has(name)) {
				resources.set(name, { ...route, name, routes: [route] });
			}
		});
	return resources;
};

const propertiesOf = (
	schema: Schema | undefined,
	context: Context,
): Record<string, Schema> => {
	if (!schema) {
		return {};
	}
	const name = schemaName(schema);
	const parts = [
		name ? context.schemas[name] : undefined,
		...partsOf(schema.allOf),
	];
	return Object.assign(
		{},
		...parts.map((part) => propertiesOf(part, context)),
		schema.properties,
	);
};

const isNull = (schema: Schema) =>
	[schema.type].flat().every((type) => type === "null");

const isNullable = (schema: Schema): boolean =>
	schema.nullable === true ||
	[schema.type].flat().includes("null") ||
	[
		...partsOf(schema.anyOf),
		...partsOf(schema.oneOf),
		...partsOf(schema.allOf),
	].some(isNullable);

const listed = (schema: Schema) =>
	Array.isArray(schema.required) ? schema.required : undefined;

const indent = (text: string) => text.replaceAll("\n", "\n\t");

const key = (name: string) =>
	/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);

const objectType = (
	owner: string,
	properties: Record<string, Schema>,
	written: Record<string, Schema> | undefined,
	context: Context,
	required?: string[],
): string => {
	const lines = Object.entries(properties)
		.filter(
			([name, schema]) =>
				!name.startsWith("@") &&
				!schema.writeOnly &&
				!isSkipped(context, pathOf(context, name)),
		)
		.map(([name, schema]) => {
			const path = pathOf(context, name);
			const given = givenAt(context, path);
			const readOnly =
				schema.readOnly || (written && !Object.hasOwn(written, name));
			const nullable = isNullable(schema);
			const optional =
				nullable || given?.optional || required?.includes(name) === false;
			const type = noteUses(
				context,
				path,
				given?.type ??
					`${typeOf(schema, owner, name, { ...context, path })}${nullable && context.keepNullValues ? " | null" : ""}`,
			);
			return `${readOnly ? "readonly " : ""}${key(name)}${optional ? "?" : ""}: ${type};`;
		});
	return lines.length ? `{\n\t${indent(lines.join("\n"))}\n}` : "{}";
};

const iriOf = (name: string) => `${name}Iri`;

const typeOf = (
	schema: Schema,
	owner: string,
	property: string,
	context: Context,
): string => {
	const alternatives = [...partsOf(schema.anyOf), ...partsOf(schema.oneOf)]
		.filter((alternative) => !isNull(alternative))
		.map((alternative) => typeOf(alternative, owner, property, context));
	if (alternatives.length) {
		return [...new Set(alternatives)].join(" | ");
	}
	const name = schemaName(schema);
	if (!name && partsOf(schema.allOf).length) {
		const { allOf, ...own } = schema;
		const parts = [...partsOf(allOf), ...(own.properties ? [own] : [])]
			.map((part) => typeOf(part, owner, property, context))
			.filter((part) => part !== "unknown");
		return parts.length < 2
			? (parts[0] ?? "unknown")
			: parts
					.map((part) => (part.includes(" | ") ? `(${part})` : part))
					.join(" & ");
	}
	if (name) {
		const component = context.schemas[name];
		if (component && !component.properties && !component.allOf) {
			return typeOf(component, owner, property, context);
		}
		const target = resourceName(name, context.aliases) ?? name;
		const known = context.resources.has(target);
		const open = context.stack.some((other) => isSame(other, name, context));
		if (context.sent) {
			const sent = open
				? "{ [key: string]: unknown }"
				: sentObject(
						target,
						Object.entries(propertiesOf(schema, context)),
						requiredOf(schema, context),
						{ ...context, stack: [...context.stack, name] },
					);
			return !known
				? sent
				: open
					? iriOf(target)
					: `${iriOf(target)} | ${sent}`;
		}
		if (open) {
			const model =
				context.self && isSame(context.stack[0] ?? "", name, context)
					? context.self
					: ([...context.names].find(([other]) =>
							isSame(other, name, context),
						)?.[1] ?? "{ [key: string]: unknown }");
			return known && isLinked(name)
				? `${lib(context, "Embedded")}<${model}, ${iriOf(target)}>`
				: model;
		}
		const body = objectType(target, propertiesOf(schema, context), undefined, {
			...context,
			stack: [...context.stack, name],
		});
		if (!known || !isLinked(name)) {
			return body;
		}
		const embedded = lib(context, "Embedded");
		const line = `${embedded}<${body.replace(/\n\t*/g, " ").replace(/; }$/, " }")}, ${iriOf(target)}>`;
		return line.length <= 60 &&
			body.split("{").length === 2 &&
			!body.includes("//")
			? line
			: `${embedded}<\n\t${indent(body)},\n\t${iriOf(target)}\n>`;
	}
	if (schema.const !== undefined && schema.const !== null) {
		return JSON.stringify(schema.const);
	}
	if (schema.enum?.some((value) => value !== null)) {
		return schema.enum
			.filter((value) => value !== null)
			.map((value) => JSON.stringify(value))
			.join(" | ");
	}
	const types = [schema.type]
		.flat()
		.filter((candidate) => candidate && candidate !== "null");
	if (types.length > 1) {
		return [
			...new Set(
				types.map((type) =>
					typeOf({ ...schema, type }, owner, property, context),
				),
			),
		].join(" | ");
	}
	const [type] = types;
	if (schema.format === "iri-reference") {
		const target = context.targets.get(`${owner}.${property}`);
		if (target && context.resources.has(target)) {
			return context.selectable && !context.skipped.has(target)
				? `${target} | ${iriOf(target)}`
				: iriOf(target);
		}
		return lib(context, "AnyIri");
	}
	if (type === "array" && schema.maxItems === 0) {
		return "[]";
	}
	if (type === "array") {
		const items = `${typeOf(schema.items ?? {}, owner, property, context)}${schema.items && isNullable(schema.items) ? " | null" : ""}`;
		return `${items.includes(" ") ? `(${items})` : items}[]`;
	}
	if (schema.properties && (!type || type === "object")) {
		return context.sent
			? sentObject(
					owner,
					Object.entries(schema.properties),
					listed(schema) ?? [],
					context,
					listed(schema),
				)
			: objectType(
					owner,
					schema.properties,
					undefined,
					context,
					listed(schema),
				);
	}
	if (type === "object") {
		const values = schema.additionalProperties;
		return `{ [key: string]: ${typeof values === "object" ? `${typeOf(values, owner, property, context)}${isNullable(values) ? " | null" : ""}` : "unknown"} }`;
	}
	if (type === "integer" || type === "number") {
		return "number";
	}
	return type === "string" || type === "boolean" ? type : "unknown";
};

const writtenBy = (routes: Route[], context: Context) =>
	Object.assign(
		{},
		...routes
			.flatMap(({ writes }) => writes)
			.map((write) => propertiesOf(write, context)),
	) as Record<string, Schema>;

const requiredOf = (schema: Schema | undefined, context: Context): string[] => {
	if (!schema) {
		return [];
	}
	const name = schemaName(schema);
	return [name ? context.schemas[name] : undefined, ...partsOf(schema.allOf)]
		.flatMap((part) => requiredOf(part, context))
		.concat(listed(schema) ?? []);
};

const sentObject = (
	owner: string,
	properties: [string, Schema][],
	required: string[],
	context: Context,
	own?: string[],
): string => {
	const lines = properties
		.filter(
			([name, schema]) =>
				!name.startsWith("@") &&
				!schema.readOnly &&
				!isSkipped(context, pathOf(context, name)),
		)
		.map(([name, schema]) => {
			const path = pathOf(context, name);
			const given = givenAt(context, path);
			const nullable = isNullable(schema);
			const needed = context.sent === "required" && required.includes(name);
			const optional =
				context.sent === "typed"
					? nullable || own?.includes(name) === false
					: !needed;
			const type = noteUses(
				context,
				path,
				given?.type ??
					`${typeOf(schema, owner, name, { ...context, path })}${nullable && !needed ? " | null" : ""}`,
			);
			return `${key(name)}${optional || given?.optional ? "?" : ""}: ${type};`;
		});
	return lines.length ? `{\n\t${indent(lines.join("\n"))}\n}` : "{}";
};

const bodyType = (
	resource: Resource,
	context: Context,
	model = resource.name,
	returned = resource.read,
	routes: Route[] = [resource],
) => {
	const read = propertiesOf(returned, context);
	const extras = sentObject(
		resource.name,
		Object.entries(writtenBy(routes, context)).filter(
			([name, schema]) => schema.writeOnly || !Object.hasOwn(read, name),
		),
		[],
		{ ...context, selectable: false, sent: "partial" },
	);
	return extras === "{}"
		? undefined
		: `${lib(context, "WriteBody")}<${model}> & ${extras}`;
};

const modelOf = (
	resource: Resource,
	schema: Schema,
	context: Context,
	routes: Route[] = [],
	self = resource.name,
) =>
	objectType(
		resource.name,
		propertiesOf(schema, context),
		writtenBy(routes, context),
		{ ...context, stack: [schemaName(schema) ?? resource.name], self },
	);

const comment = (text: string) => `/** ${text.replaceAll("*/", "*\\/")} */`;

const readQuery = (operation: Operation): Query => {
	const query: Query = {
		filters: { values: [], keys: new Map() },
		sorts: new Set(),
	};
	(operation.parameters ?? []).forEach(({ name, in: place, schema = {} }) => {
		const [, root, keys = "", listed] =
			(place === "query" && QUERY_NAME.exec(name ?? "")) || [];
		const path = keys.slice(1, -1).split("][").filter(Boolean);
		if (
			!root ||
			QUERY_OPTIONS.test(name ?? "") ||
			[root, ...path].some((part) => part in Object.prototype)
		) {
			return;
		}
		if (root === "order" && path.length === 1 && !listed) {
			query.sorts.add(path[0]);
			return;
		}
		const filter = [root, ...path].reduce((parent, name) => {
			const child: Filter = parent.keys.get(name) ?? {
				values: [],
				keys: new Map(),
			};
			parent.keys.set(name, child);
			return child;
		}, query.filters);
		filter.values.push({ schema, listed: Boolean(listed) });
	});
	return query;
};

const alternativesOf = (type: string) => {
	const parts = type.split(" | ");
	return parts.every((part) => SCALAR_TYPE.test(part)) ? parts : [type];
};

const filterType = (
	filter: Filter,
	owner: string,
	name: string,
	context: Context,
): string => {
	const values = filter.values.map(({ schema, listed }) => {
		const written = typeOf(schema, owner, name, {
			...context,
			path: undefined,
		});
		const type = written === "unknown" ? "string" : written;
		const { type: kind } = context.schemas[schemaName(schema) ?? ""] ?? schema;
		return !listed || [kind].flat().includes("array")
			? type
			: `${type.includes(" ") ? `(${type})` : type}[]`;
	});
	const lines = [...filter.keys]
		.filter(([property]) => !isSkipped(context, pathOf(context, property)))
		.flatMap(([property, nested]) => {
			const path = pathOf(context, property);
			const type = noteUses(
				context,
				path,
				givenAt(context, path)?.type ??
					filterType(nested, owner, name || property, { ...context, path }),
			);
			return type ? [`${key(property)}?: ${type};`] : [];
		});
	return [
		...new Set(values.flatMap(alternativesOf)),
		...(lines.length ? [`{\n\t${indent(lines.join("\n"))}\n}`] : []),
	].join(" | ");
};

const sortedFilter = (filter: Filter): Filter => ({
	values: [...filter.values].sort((a, b) =>
		JSON.stringify(a) < JSON.stringify(b) ? -1 : 1,
	),
	keys: new Map(
		[...filter.keys]
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([name, nested]) => [name, sortedFilter(nested)]),
	),
});

const byPath = (routes: string[]) =>
	[...routes].sort((a, b) =>
		a.split(" ").reverse().join() < b.split(" ").reverse().join() ? -1 : 1,
	);

/** Writes the IRI type and the model of every resource an API Platform application documents, with the body of its writes when it cannot be deduced, a model for each other serialization its routes return, a body for each write route of its own and the filters and sorts of its collections, then the other objects its operations take or return. */
/** Writes the generated file, and counts the resources whose model it holds. */
export const generate = (
	openApi: OpenApiDocument,
	hydraDocument?: HydraDocument,
	keepNullValues = false,
	config: Config = {},
): { text: string; resources: number } => {
	const renames = new Map(Object.entries(config.rename ?? {}));
	const invalid = [...renames.values()].find(
		(name) => !/^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u.test(name),
	);
	if (invalid !== undefined) {
		throw new Error(`${JSON.stringify(invalid)} is not a valid type name`);
	}
	const schemas = openApi.components?.schemas ?? {};
	const bases = new Set(Object.keys(schemas).map(baseName));
	const aliases = new Map(
		[...bases].flatMap((base) => {
			const digits = base?.match(/\d+$/)?.[0].length ?? 0;
			const stem = Array.from({ length: digits }, (_, index) =>
				base?.slice(0, -(index + 1)),
			).find((candidate) => candidate && bases.has(candidate));
			return base && stem ? [[base, stem] as const] : [];
		}),
	);
	const context: Context = {
		schemas,
		resources: readResources(openApi, aliases),
		targets: readTargets(hydraDocument, aliases),
		aliases,
		taken: new Set(),
		keepNullValues,
		selectable: false,
		stack: [],
		names: new Map(),
		given: new Map(),
		skipped: new Set(),
		used: new Set(),
		uses: new Map(),
	};
	context.resources.forEach(({ name, read }) =>
		context.names.set(schemaName(read) ?? name, name),
	);
	const serialization = (schema: Schema) =>
		`${groupsOf(schema)} ${Object.keys(propertiesOf(schema, context))
			.filter((property) => !property.startsWith("@"))
			.sort()
			.join()}`;
	const used = new Set(
		[...context.resources.values()]
			.flatMap(({ routes }) => routes)
			.flatMap(({ read, writes }) => [read, ...writes])
			.map(schemaName),
	);
	const others = new Map<
		string,
		{ type: string; schema: Schema; returned: string[]; taken: string[] }
	>();
	const variants = new Map<string, Variant>();
	const inputs = new Map<string, Variant>();
	Object.entries(openApi.paths ?? {})
		.flatMap(([path, item]) =>
			(["get", "post", "put", "patch"] as const).flatMap((method) => {
				const answers = ["200", "201"].map((status) =>
					schemaOf(item[method]?.responses?.[status]),
				);
				const route = `${method.toUpperCase()} ${path}`;
				return [
					{ schema: schemaOf(item[method]?.requestBody), route, taken: true },
					...[...answers, ...answers.map(membersOf)].map((schema) => ({
						schema,
						route,
						taken: false,
					})),
				];
			}),
		)
		.forEach(({ schema, route, taken }) => {
			const name = schemaName(schema);
			const type = name
				?.replace(/-.*$/, "")
				.split(".")
				.filter((part) => !FORMATS.includes(part))
				.pop();
			if (!schema || !name || !type) {
				return;
			}
			const resource = context.resources.get(aliases.get(type) ?? type);
			const draft = { ...context, selectable: resource?.selectable ?? false };
			if (!resource) {
				const properties = propertiesOf(schema, context);
				const written = Object.entries(properties)
					.filter(([, property]) => property.writeOnly)
					.map(([property]) => property);
				const content = `${type} ${objectType(type, properties, undefined, { ...draft, stack: [name] })} ${written.join()}`;
				const object = others.get(content) ?? {
					type,
					schema,
					returned: [],
					taken: [],
				};
				if (!used.has(name)) {
					others.set(
						content,
						taken
							? { ...object, taken: [...new Set([...object.taken, route])] }
							: {
									...object,
									returned: [...new Set([...object.returned, route])],
								},
					);
				}
				return;
			}
			const sent = (body: Schema) =>
				sentObject(
					resource.name,
					Object.entries(propertiesOf(body, context)),
					[],
					{
						...draft,
						selectable: false,
						sent: "partial",
						stack: [schemaName(body) ?? name],
					},
				);
			const same = serialization(schema);
			const standard = resource.routes.flatMap(({ writes }) => writes);
			const model = taken ? sent(schema) : modelOf(resource, schema, draft);
			const known = taken
				? used.has(name) ||
					model === "{}" ||
					standard.some(
						(write) => serialization(write) === same || sent(write) === model,
					)
				: serialization(resource.read) === same ||
					model === modelOf(resource, resource.read, draft);
			if (known) {
				return;
			}
			const found = taken ? inputs : variants;
			const [joined] =
				[...found].find(
					([, other]) =>
						!taken &&
						other.resource === resource &&
						serialization(other.schema) === same,
				) ?? [];
			const content =
				joined ??
				`${resource.name} ${model} ${taken ? requiredOf(schema, context).join() : ""}`;
			const variant = found.get(content) ?? { resource, schema, routes: [] };
			found.set(content, {
				...variant,
				routes: byPath([...new Set([...variant.routes, route])]),
			});
		});
	[...context.resources.keys()]
		.flatMap((name) => [name, iriOf(name)])
		.forEach((name) => context.taken.add(name));
	const reserve = (base: string) => {
		let name = base;
		for (let count = 2; context.taken.has(name); count++) {
			name = `${base}${count}`;
		}
		context.taken.add(name);
		return name;
	};
	const objects = [...others.values()]
		.map((object, _, all) => {
			const owner = resourceName(schemaName(object.schema), aliases) ?? "";
			const words = (object.type.match(WORDS) ?? []).map((word) =>
				word.toLowerCase(),
			);
			const groups = (groupsOf(object.schema).match(WORDS) ?? [])
				.filter((word) => !words.includes(word.toLowerCase()))
				.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
				.join("");
			const shared = all.filter(({ type }) => type === object.type).length > 1;
			return {
				...object,
				base: shared
					? `${object.type.startsWith(owner) ? "" : owner}${object.type}${groups}`
					: object.type,
			};
		})
		.sort((a, b) => (a.base < b.base ? -1 : 1))
		.map((object) => ({ ...object, name: reserve(object.base) }));
	const bodies = new Map(
		[...context.resources.keys()].map((name) => [
			name,
			reserve(
				context.taken.has(`${name}Body`) ? `${name}WriteBody` : `${name}Body`,
			),
		]),
	);
	const name = (found: Map<string, Variant>, suffix: string) => {
		const drafts = [...found.values()]
			.map((variant) => {
				const { resource, routes } = variant;
				const groups = `${variantName(resource, groupsOf(variant.schema))}${suffix}`;
				const families = new Map<string, string[]>();
				byPath(routes).forEach((route) => {
					const [family, second] = [false, true]
						.map((first) => routeName(resource, route, context, first))
						.filter((candidate) => !context.resources.has(candidate));
					const base =
						!suffix && route === `GET ${resource.collection}`
							? `${resource.name}List`
							: !family || family === resource.name
								? !suffix && WRITTEN[route.split(" ")[0]]
									? `${resource.name}${WRITTEN[route.split(" ")[0]]}`
									: groups
								: `${second && context.taken.has(`${family}${suffix}`) ? second : family}${suffix}`;
					families.set(base, [...(families.get(base) ?? []), route]);
				});
				const [first, ...rest] = [...families].sort(
					([a], [b]) =>
						Number(b === `${resource.name}List`) -
						Number(a === `${resource.name}List`),
				);
				return { variant, groups, first, rest };
			})
			.sort((a, b) =>
				`${a.first[0]} ${a.first[1][0]}` < `${b.first[0]} ${b.first[1][0]}`
					? -1
					: 1,
			)
			.map(({ variant, groups, first: [base, routes], rest }) => ({
				variant,
				routes,
				rest,
				name: reserve(context.taken.has(base) ? groups : base),
			}));
		return drafts
			.map(({ rest, ...draft }) => ({
				...draft,
				aliases: rest
					.filter(([alias]) => !context.taken.has(alias))
					.map(([alias, routes]) => ({ name: reserve(alias), routes })),
			}))
			.sort((a, b) => (a.name < b.name ? -1 : 1));
	};
	const listings = new Map<string, { resource: Resource; routes: Listing[] }>();
	Object.entries(openApi.paths ?? {}).forEach(([path, { get }]) => {
		const members = schemaName(membersOf(schemaOf(get?.responses?.["200"])));
		const type = members
			?.replace(/-.*$/, "")
			.split(".")
			.filter((part) => !FORMATS.includes(part))
			.pop();
		const owner = context.resources.get(resourceName(members, aliases) ?? "");
		const resource =
			owner?.collection === path
				? owner
				: context.resources.get(aliases.get(type ?? "") ?? type ?? "");
		if (get && resource) {
			const { routes } = listings.get(resource.name) ?? { routes: [] };
			listings.set(resource.name, {
				resource,
				routes: [...routes, { route: `GET ${path}`, query: readQuery(get) }],
			});
		}
	});
	const listed = [...listings.values()].sort((a, b) =>
		a.resource.name < b.resource.name ? -1 : 1,
	);
	const firsts = new Map(
		listed.flatMap(({ resource }) =>
			["Filters", "Sort"].map((suffix) => [
				`${resource.name} ${suffix}`,
				reserve(`${resource.name}${suffix}`),
			]),
		),
	);
	const descriptions = new Map(
		[...context.resources.keys()]
			.sort()
			.map((resource) => [resource, reserve(`${resource}Resource`)]),
	);
	const named = name(variants, "");
	const taken = name(inputs, "Body");
	const queried = new Map(
		listed.map(({ resource, routes }) => {
			const { name } = resource;
			const own = `GET ${resource.collection}`;
			const order = byPath(routes.map(({ route }) => route));
			const rank = ({ route }: Listing) =>
				route === own ? -1 : order.indexOf(route);
			const grouped = (suffix: string, signature: (query: Query) => string) => {
				const groups = new Map<string, { routes: string[]; query: Query }>();
				[...routes]
					.sort((a, b) => rank(a) - rank(b))
					.forEach(({ route, query }) => {
						const id = signature(query);
						const group = groups.get(id) ?? { routes: [], query };
						groups.set(id, { ...group, routes: [...group.routes, route] });
					});
				return [...groups.values()].map((group, index) => {
					if (!index) {
						return {
							query: group.query,
							name: firsts.get(`${name} ${suffix}`) ?? name,
							routes:
								group.routes.join() === own
									? undefined
									: group.routes.join(", "),
							list: group.routes,
							aliases: [],
						};
					}
					const families = new Map<string, string[]>();
					group.routes.forEach((route) => {
						const family =
							[false, true]
								.map((first) => routeName(resource, route, context, first))
								.find(
									(candidate) =>
										candidate !== name &&
										!context.resources.has(candidate) &&
										!context.taken.has(`${candidate}${suffix}`),
								) ??
							variantName(
								resource,
								route
									.split("/")
									.filter(
										(segment) =>
											!segment.includes("{") &&
											!own.split("/").includes(segment),
									)
									.join("_"),
							);
						families.set(family, [...(families.get(family) ?? []), route]);
					});
					const [first, ...rest] = [...families].map(([family, routes]) => ({
						name: reserve(`${family}${suffix}`),
						routes: routes.join(", "),
						list: routes,
					}));
					return { query: group.query, ...first, aliases: rest };
				});
			};
			return [
				name,
				{
					filters: grouped("Filters", ({ filters }) =>
						filterType(sortedFilter(filters), name, "", context),
					),
					sorts: grouped("Sort", ({ sorts }) => [...sorts].sort().join()),
				},
			] as const;
		}),
	);
	[
		...named,
		...objects.map((object) => ({ ...object, variant: object })),
	].forEach(({ name, variant }) =>
		context.names.set(schemaName(variant.schema) ?? name, name),
	);
	const served = new Map<string, Service>();
	const mains = new Map<string, Service>();
	const resourceTypes = new Set<string>();
	const pattern = (path: string) => path.replace(/\{[^}]+\}/g, "{}");
	const models = [...context.resources.values()]
		.sort((a, b) => (a.name < b.name ? -1 : 1))
		.map((resource) => {
			const scoped = {
				...context,
				selectable: resource.selectable,
				stack: [schemaName(resource.read) ?? resource.name],
			};
			const shape = (schema: Schema) => modelOf(resource, schema, scoped);
			const returning = (schema: Schema, routes: string[]) =>
				resource.routes.filter(
					(route) =>
						serialization(route.read) === serialization(schema) ||
						shape(route.read) === shape(schema) ||
						routes.includes(`GET ${route.collection}`),
				);
			const iris = [
				...new Set(
					resource.routes.map(({ path, item, identifier, read }) => {
						const types = [propertiesOf(read, context)[identifier]?.type]
							.flat()
							.filter((candidate) => candidate !== "null");
						const numeric =
							types.length > 0 &&
							types.every((type) => type === "integer" || type === "number");
						const id =
							numeric && item
								? ""
								: types.join() === "string"
									? ", string"
									: ", string | number";
						const literal = !item
							? "string"
							: path.includes("{")
								? `\`${path.replace(/[`\\]/g, "\\$&").replace(/\{[^}]+\}/g, "${string}")}\``
								: JSON.stringify(path);
						return `${lib(context, "Iri")}<${literal}${id}>`;
					}),
				),
			];
			const body = bodyType(resource, scoped) && bodies.get(resource.name);
			const others = named.filter(
				({ variant }) => variant.resource === resource,
			);
			const listed = others.find(({ variant }) =>
				variant.routes.includes(`GET ${resource.collection}`),
			);
			const isKept = (name: string | undefined) =>
				name !== undefined && !context.skipped.has(name);
			const query = queried.get(resource.name);
			const own = [query?.filters[0].name, query?.sorts[0].name];
			const typed = [
				others.flatMap((model) => [
					{ name: model.name, list: model.routes },
					...model.aliases.map((alias) => ({ ...alias, list: alias.routes })),
				]),
				...[query?.filters, query?.sorts].map((groups) =>
					(groups ?? []).slice(1).flatMap((group) => [group, ...group.aliases]),
				),
			];
			const root = `/${resource.path}`.slice(0, -resource.collection.length);
			const service = (
				name: string,
				path: string,
				model = resource.name,
			): Service => {
				const at = pattern(path.slice(root.length));
				const item = `${at}/{}/`;
				const isItem = resource.routes.some(
					(route) => route.item && `${pattern(route.item)}/` === item,
				);
				const under = () =>
					[...served]
						.sort(([a], [b]) => (a < b ? -1 : 1))
						.flatMap(([other, child]): [string, Service][] => {
							const segment = other.slice(item.length);
							return isItem &&
								other.startsWith(item) &&
								/^[^/{}]+$/.test(segment)
								? [[segment, child]]
								: [];
						});
				resourceTypes.add(name);
				return {
					name,
					path,
					at,
					isWritten: () =>
						isKept(name) && isKept(model) && isKept(iriOf(resource.name)),
					hasChildren: () => under().length > 0,
					children: () => {
						const prefix = `${name}.children.`;
						const listed = new Map<string, Service | undefined>(under());
						[...context.given.keys()]
							.filter((given) => given.startsWith(prefix))
							.map((given) => given.slice(prefix.length))
							.filter((segment) => /^[^/{}.]+$/.test(segment))
							.sort()
							.forEach((segment) => listed.set(segment, listed.get(segment)));
						return new Map(
							[...listed].flatMap(([segment, child]): [string, string][] => {
								const option = `${prefix}${segment}`;
								if (isSkipped(context, option)) {
									return [];
								}
								const given = givenAt(context, option);
								const type = given?.type ?? (child?.isWritten() && child.name);
								return type
									? [
											[
												segment,
												`${key(segment)}${given?.optional ? "?" : ""}: ${type};`,
											],
										]
									: [];
							}),
						);
					},
				};
			};
			const call = ({ name, path }: Service): string => {
				const [, above = "", id = "", segment = ""] =
					/^(.*)\/\{([^/{}]+)\}\/([^/{}]+)$/.exec(path) ?? [];
				const at = pattern(above.slice(root.length));
				const parent = served.get(at) ?? mains.get(at);
				const listing = `${parent?.name}.children`;
				const variable = (placeholder: string) => {
					const word = placeholder
						.replace(/\W/g, "_")
						.replace(/^[A-Z]/, (letter) => letter.toLowerCase())
						.replace(/^\d/, "_$&");
					return /^[a-z]+$/.test(word) && word !== "id" ? `${word}Id` : word;
				};
				if (
					parent?.at === at &&
					parent.isWritten() &&
					!context.skipped.has(listing) &&
					![parent.name, listing, `${listing}.${segment}`].some((given) =>
						context.given.has(given),
					) &&
					parent.children().has(segment)
				) {
					return `${call(parent)}.sub(${variable(id)}, ${JSON.stringify(segment)})`;
				}
				const literal = path.includes("{")
					? `\`${path
							.replace(/[`\\]/g, "\\$&")
							.replace(
								/\{([^}]+)\}/g,
								(_, placeholder: string) => `\${${variable(placeholder)}}`,
							)}\``
					: JSON.stringify(path);
				return `entityServiceBuilder<${name}>(api, ${literal})`;
			};
			const described = (
				one: Service,
				options: () => [string, string | false | undefined][],
			): Declaration => ({
				name: one.name,
				comment: () => `// As a service: ${call(one)}`,
				isWritten: one.isWritten,
				type: () => {
					const listing = `${one.name}.children`;
					const children =
						context.given.has(listing) || context.skipped.has(listing)
							? []
							: [...one.children().values()];
					const written = new Map([
						...options().flatMap(([option, type]): [string, string][] =>
							type && (option === "collection" || isKept(type))
								? [[option, type]]
								: [],
						),
						...(children.length
							? [["children", `{\n\t\t${children.join("\n\t\t")}\n\t}`]]
							: []),
					] as [string, string][]);
					const lines = RESOURCE_KEYS.flatMap((option) => {
						const path = `${one.name}.${option}`;
						const isLeftOut =
							!/^(iri|model)$/.test(option) &&
							(written.has(option) ||
								(option === "children" && one.hasChildren())) &&
							isSkipped(context, path);
						if (
							isLeftOut ||
							(!written.has(option) && !context.given.has(path))
						) {
							return [];
						}
						const given = givenAt(context, path);
						const type = given?.type ?? written.get(option) ?? "";
						return [
							`${option}${given?.optional ? "?" : ""}: ${noteUses(context, path, type)};`,
						];
					});
					return `{\n\t${lines.join("\n\t")}\n}`;
				},
			});
			const main = service(
				descriptions.get(resource.name) ?? resource.name,
				`/${resource.path}`,
			);
			mains.set(main.at, main);
			const written = new Map<string, Declaration>();
			const writtenOn = (model: string) => {
				const { name, variant } =
					others.find(
						(other) =>
							other.name === model ||
							other.aliases.some((alias) => alias.name === model),
					) ?? {};
				if (!name || !variant) {
					return undefined;
				}
				const type = (context: Context) =>
					bodyType(
						resource,
						context,
						name,
						variant.schema,
						returning(variant.schema, variant.routes),
					);
				if (!written.has(name) && type(scoped)) {
					const body = reserve(`${name}Body`);
					written.set(name, {
						name: body,
						type: () =>
							type({ ...scoped, path: body }) ??
							`${lib(context, "WriteBody")}<${name}>`,
					});
				}
				return written.get(name)?.name;
			};
			const families = (query?.filters ?? [])
				.flatMap((group) =>
					[group, ...group.aliases].flatMap(({ list }) => list),
				)
				.flatMap((route) => {
					const [model, filters, sorting] = typed.map(
						(types) => types.find(({ list }) => list.includes(route))?.name,
					);
					const at = route.replace(/^\S+ /, "");
					const sent = taken
						.filter(({ variant }) => variant.resource === resource)
						.flatMap((input) => [input, ...input.aliases])
						.find(({ routes }) => routes.includes(`POST ${at}`))?.name;
					const path = pattern(at);
					const single = typed[0].find(({ list }) =>
						list.some(
							(other) => pattern(other.replace(/^GET /, "")) === `${path}/{}`,
						),
					)?.name;
					const [, one] =
						Object.entries(openApi.paths ?? {}).find(
							([other]) => pattern(other) === `${path}/{}`,
						) ?? [];
					const writing = [openApi.paths?.[at]?.post, one?.put, one?.patch];
					const output = writing.some(Boolean)
						? hasOutput(writing)
						: resource.output;
					const differs =
						(listed !== undefined && model === undefined) ||
						output !== resource.output;
					const base =
						model ??
						filters?.replace(/Filters\d*$/, "") ??
						sorting?.replace(/Sort\d*$/, "") ??
						sent?.replace(/Body\d*$/, "") ??
						single ??
						(differs
							? [false, true]
									.map((first) => routeName(resource, route, context, first))
									.find(
										(candidate) =>
											candidate !== resource.name &&
											!context.resources.has(candidate),
									)
							: undefined);
					if (base === undefined || route === `GET ${resource.collection}`) {
						served.set(path, main);
						return [];
					}
					const item = single ?? resource.name;
					const taking = sent ?? (single ? writtenOn(single) : body);
					const members = model ?? resource.name;
					const child = service(
						reserve(`${base}Resource`),
						`${root}${at}`,
						item,
					);
					served.set(path, child);
					return [
						described(child, () => [
							["iri", iriOf(resource.name)],
							["model", item],
							["body", taking],
							["collection", members !== item && members],
							["filters", filters ?? own[0]],
							["sortBy", sorting ?? own[1]],
							["output", !output && "false"],
						]),
					];
				});
			const declarations: Declaration[] = [
				{
					name: iriOf(resource.name),
					type: () => {
						const union = iris.join(" | ");
						return `export type ${iriOf(resource.name)} = ${union};`.length <=
							80 || iris.length === 1
							? union
							: `\n\t| ${iris.join("\n\t| ")}`;
					},
				},
				{
					name: resource.name,
					type: () =>
						modelOf(
							resource,
							resource.read,
							{ ...scoped, path: resource.name },
							returning(resource.read, []),
						),
				},
				...(body
					? [
							{
								name: body,
								type: () =>
									bodyType(resource, { ...scoped, path: body }) ??
									`${lib(context, "WriteBody")}<${resource.name}>`,
							},
						]
					: []),
				...others.flatMap(({ name, variant, routes, aliases }) => {
					const returned = (by: string[]) =>
						comment(
							`Returned${isLinked(schemaName(variant.schema)) ? "" : " in plain JSON"} by ${by.join(", ")}.`,
						);
					return [
						{
							name,
							comment: returned(routes),
							type: () =>
								modelOf(
									resource,
									variant.schema,
									{
										...context,
										selectable: scoped.selectable && !groupsOf(variant.schema),
										path: name,
									},
									returning(variant.schema, variant.routes),
									name,
								),
						},
						...aliases.map((alias) => ({
							name: alias.name,
							comment: returned(alias.routes),
							type: () => name,
						})),
					];
				}),
				...taken
					.filter(({ variant }) => variant.resource === resource)
					.flatMap(({ name, variant, routes, aliases }) => [
						{
							name,
							comment: comment(`Taken by ${routes.join(", ")}.`),
							type: () =>
								sentObject(
									resource.name,
									Object.entries(propertiesOf(variant.schema, context)),
									requiredOf(variant.schema, context),
									{
										...context,
										sent: variant.routes.every((route) =>
											/^(POST|PUT) /.test(route),
										)
											? "required"
											: "partial",
										stack: [schemaName(variant.schema) ?? name],
										path: name,
									},
								),
						},
						...aliases.map((alias) => ({
							name: alias.name,
							comment: comment(`Taken by ${alias.routes.join(", ")}.`),
							type: () => name,
						})),
					]),
				...[...written.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
				...(query?.filters ?? []).flatMap(
					({ name, routes, query, aliases }) => [
						{
							name,
							...(routes && { comment: comment(`Filters of ${routes}.`) }),
							type: () =>
								filterType(query.filters, resource.name, "", {
									...context,
									path: name,
								}) || "{}",
						},
						...aliases.map((alias) => ({
							name: alias.name,
							comment: comment(`Filters of ${alias.routes}.`),
							type: () => name,
						})),
					],
				),
				...(query?.sorts ?? []).flatMap(({ name, routes, query, aliases }) => [
					{
						name,
						...(routes && { comment: comment(`Sorting of ${routes}.`) }),
						type: () => {
							const names = [...query.sorts].map((sort) =>
								JSON.stringify(sort),
							);
							const union = names.join(" | ") || "never";
							return `export type ${name} = ${union};`.length <= 80
								? union
								: `\n\t| ${names.join("\n\t| ")}`;
						},
					},
					...aliases.map((alias) => ({
						name: alias.name,
						comment: comment(`Sorting of ${alias.routes}.`),
						type: () => name,
					})),
				]),
				described(main, () => [
					["iri", iriOf(resource.name)],
					["model", resource.name],
					["body", body],
					["collection", listed?.name],
					["filters", own[0]],
					["sortBy", own[1]],
					["output", !resource.output && "false"],
				]),
				...families,
			];
			return { name: resource.name, iri: iriOf(resource.name), declarations };
		});
	const plain = objects.map(
		({ name, type, schema, returned, taken }): Declaration => {
			const routes = [
				returned.length && `Returned by ${byPath(returned).join(", ")}.`,
				taken.length && `Taken by ${byPath(taken).join(", ")}.`,
			].filter(Boolean);
			const scoped = {
				...context,
				keepNullValues: keepNullValues || taken.length > 0,
				stack: [schemaName(schema) ?? type],
				self: name,
				path: name,
			};
			const properties = propertiesOf(schema, context);
			return {
				name,
				comment: comment(routes.join(" ")),
				type: () =>
					returned.length
						? objectType(type, properties, undefined, scoped)
						: sentObject(type, Object.entries(properties), [], {
								...scoped,
								sent: "typed",
							}),
			};
		},
	);
	const all = new Set(
		[...models.flatMap(({ declarations }) => declarations), ...plain].map(
			({ name }) => name,
		),
	);
	const generatedOf = (key: string) => {
		const [head = "", ...rest] = key.replace(/\?$/, "").split(".");
		const original = all.has(head)
			? head
			: [...renames].find(([, name]) => name === head)?.[0];
		return [original ?? head, ...rest].join(".");
	};
	const typed = Object.entries(config.types ?? {}).map(([key, type]) => ({
		key,
		type,
		path: generatedOf(key),
	}));
	const asked = (config.skip ?? []).map(generatedOf);
	const whole = models.filter(({ name }) => asked.includes(name));
	const skips = [
		...asked,
		...whole.flatMap(({ iri, declarations }) =>
			declarations.map(({ name }) => name).filter((name) => name !== iri),
		),
	];
	const identities = new Set(whole.map(({ iri }) => iri));
	const empty = typed.find(({ type }) => !type.trim());
	if (empty) {
		throw new Error(`The type of ${empty.key} is empty`);
	}
	const paths = typed.map(({ path }) => path);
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
	const lost = [...paths, ...renames.keys()].flatMap((path) => {
		const parts = path.split(".");
		const above = parts
			.map((_, index) => parts.slice(0, index + 1).join("."))
			.find((prefix) => skips.includes(prefix));
		const owner = asked.includes(above ?? "")
			? above
			: whole.find(({ declarations }) =>
					declarations.some(({ name }) => name === above),
				)?.name;
		return owner ? [`${path} with ${owner}`] : [];
	});
	if (lost.length) {
		throw new Error(
			`"skip" leaves out what the config changes: ${lost.join(", ")}`,
		);
	}
	typed.forEach(({ key, type, path }) =>
		context.given.set(path, { type, optional: key.endsWith("?") }),
	);
	skips.forEach((path) => context.skipped.add(path));
	const declare = ({ name, comment, type }: Declaration) => {
		const written = givenAt(context, name)?.type ?? type();
		const heading = typeof comment === "function" ? comment() : comment;
		return `${heading ? `${heading}\n` : ""}export type ${name} =${written.startsWith("\n") ? "" : " "}${written};`;
	};
	const drafts = [
		...models.map(({ declarations }) => declarations),
		...plain.map((declaration) => [declaration]),
	].map((declarations) =>
		declarations
			.filter(
				({ name, isWritten }) =>
					!context.skipped.has(name) && (isWritten?.() ?? true),
			)
			.map((declaration) => ({
				declaration,
				text: identities.has(declaration.name)
					? undefined
					: declare(declaration),
			})),
	);
	const mentions = namesIn(
		drafts.flatMap((draft) => draft.map(({ text }) => text ?? "")).join("\n"),
	);
	const identified = new Map<string, string>();
	const awaited = () =>
		drafts
			.flat()
			.find(
				({ declaration: { name }, text }) =>
					text === undefined && !identified.has(name) && mentions.has(name),
			)?.declaration;
	for (let next = awaited(); next; next = awaited()) {
		const text = declare(next);
		identified.set(next.name, text);
		namesIn(text).forEach((name) => mentions.add(name));
	}
	const blocks = drafts
		.map((draft) => ({
			declarations: draft.flatMap(({ declaration: { name }, text }) => {
				const written = text ?? identified.get(name);
				return written === undefined ? [] : [{ name, text: written }];
			}),
		}))
		.filter(({ declarations }) => declarations.length);
	const kept = new Set(
		blocks.flatMap(({ declarations }) => declarations.map(({ name }) => name)),
	);
	const unknown = [
		...Object.keys(config.rename ?? {}).filter((name) => !kept.has(name)),
		...Object.keys(config.types ?? {}).filter(
			(key) => !context.used.has(generatedOf(key)),
		),
		...(config.skip ?? []).filter((key) => {
			const path = generatedOf(key);
			const parts = path.split(".");
			const left = parts.some(
				(_, index) =>
					index > 0 && context.skipped.has(parts.slice(0, index).join(".")),
			);
			return !all.has(path) && !context.used.has(path) && !left;
		}),
	];
	const required = unknown.filter((key) => {
		const [, type] = /^(.+)\.(?:iri|model)$/.exec(generatedOf(key)) ?? [];
		return type !== undefined && kept.has(type) && resourceTypes.has(type);
	});
	if (required.length) {
		throw new Error(
			`A resource type cannot lose its iri or its model: ${required.join(", ")}`,
		);
	}
	if (unknown.length) {
		throw new Error(
			`The generated file has no type or property named ${unknown.join(", ")}`,
		);
	}
	const nested = new Map<string, [string, Map<string, number>][]>();
	context.uses.forEach((counts, path) => {
		const parent = path.slice(0, path.lastIndexOf("."));
		nested.set(parent, [...(nested.get(parent) ?? []), [path, counts]]);
	});
	const usersOf = (
		path: string,
		counts: Map<string, number>,
		used: string,
	): string[] => {
		const children = nested.get(path) ?? [];
		const inside = children.reduce(
			(sum, [, own]) => sum + (own.get(used) ?? 0),
			0,
		);
		return (counts.get(used) ?? 0) > inside
			? [path]
			: children.flatMap(([other, own]) => usersOf(other, own, used));
	};
	const conflicts = new Set(
		blocks.flatMap(({ declarations }) =>
			declarations.flatMap(({ name, text }) => {
				const counts = countUses(text, context.skipped);
				const uses = [...counts.keys()].flatMap((used) =>
					usersOf(name, counts, used).map((path) => [path, used] as const),
				);
				return uses
					.filter(
						([path]) => !uses.some(([above]) => path.startsWith(`${above}.`)),
					)
					.map(([path, used]) => `${path} uses ${used}`);
			}),
		),
	);
	if (conflicts.size) {
		throw new Error(
			`Kept types use skipped ones: ${[...conflicts].join(", ")}`,
		);
	}
	const sections = blocks.map(({ declarations }) =>
		mapNames(
			declarations.map(({ text }) => text).join("\n"),
			(name) => renames.get(name) ?? name,
		),
	);
	const mentioned = namesIn(sections.join("\n"));
	const imports = (["AnyIri", "Embedded", "Iri", "WriteBody"] as const)
		.map((name) => [name, lib(context, name)] as const)
		.filter(([, alias]) => mentioned.has(alias))
		.map(([name, alias]) => (name === alias ? name : `${name} as ${alias}`));
	const register = JSON.stringify(openApi.paths ?? {}).includes(
		'"hydra:member"',
	)
		? [
				'declare module "apiplatform-fetch-builder" {\n\tinterface Register {\n\t\thydraPrefix: true;\n\t}\n}',
			]
		: [];
	const generated = [
		`// Generated by apiplatform-fetch-builder${keepNullValues ? " with --keep-null-values" : ""}. Do not edit.`,
		...(imports.length
			? [
					`import type { ${imports.join(", ")} } from "apiplatform-fetch-builder";`,
				]
			: []),
		...register,
		...sections,
	].join("\n\n");
	const names = [
		...imports.map((name) => name.replace(/^.+ as /, "")),
		...[...generated.matchAll(/^export type (\S+) =/gm)].map(
			([, name]) => name,
		),
	];
	const twice = names.find((name, index) => names.indexOf(name) !== index);
	if (twice) {
		throw new Error(`Two generated types are named ${twice}`);
	}
	return {
		text: `${generated}\n`,
		resources: models.filter(({ name }) => kept.has(name)).length,
	};
};

export const generateTypes = (...args: Parameters<typeof generate>): string =>
	generate(...args).text;
