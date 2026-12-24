import { type NamedBody } from "./bodies.ts";
import { type Declaration } from "./declaration.ts";
import { type DeducedBody } from "./deduced-bodies.ts";
import { givenAt, isSkipped, noteMentions, type Edits } from "./edits.ts";
import { type NamedModel } from "./models.ts";
import { iriOf, nameOn, pathOf, reserveByRoute } from "./names.ts";
import { type NamedObject } from "./objects.ts";
import { requestsOf } from "./openapi.ts";
import { type NamedQuery } from "./queries.ts";
import { hasOutput, writesOf, type Api, type Resource } from "./resources.ts";
import { objectOf, pathLiteral, propertyKey } from "./typescript.ts";

/** Types of a resource that its services can take. */
type ResourceTypes = {
	resource: Resource;
	models: NamedModel[];
	bodies: NamedBody[];
	deduced: DeducedBody[];
	filters: NamedQuery[];
	sorts: NamedQuery[];
	objects: NamedObject[];
};

/** Type arguments of a service, by the key of the resource type that gives them. */
type Arguments = {
	iri: string;
	model: string;
	body?: string;
	collection?: string;
	filters?: string;
	sortBy?: string;
	output?: string;
};

/** A resource type, which describes the service of a collection route. */
type Service = {
	name: string;
	resource: Resource;
	/** Path of the collection, without the base path of the API */
	path: string;
	types: Arguments;
};

/** Services of the API: the one of each resource, and the one that reads each collection route, by the pattern of its path. */
type Services = { own: Service[]; reading: Map<string, Service> };

const KEYS = [
	"iri",
	"model",
	"body",
	"collection",
	"filters",
	"sortBy",
	"output",
	"pagination",
	"children",
] as const;

const patternOf = (path: string) => path.replace(/\{[^}]+\}/g, "{}");

const isWritten = ({ name, types }: Service, { skipped }: Edits) =>
	![name, types.iri, types.model].some((type) => skipped.has(type));

/** Services of the routes one segment under the items of a service, by segment. */
const childrenOf = ({ path, resource }: Service, { reading }: Services) => {
	const item = `${patternOf(path)}/{}/`;
	const hasItem = resource.routes.some(
		(route) => route.item && `${patternOf(route.item)}/` === item,
	);
	return new Map(
		[...reading]
			.filter(([route]) => hasItem && route.startsWith(item))
			.map(([route, child]) => [route.slice(item.length), child] as const)
			.filter(([segment]) => /^[^/{}]+$/.test(segment))
			.sort(([a], [b]) => (a < b ? -1 : 1)),
	);
};

/** Segments listed in the `children` of a service, with those that the config adds. */
const segmentsOf = (service: Service, services: Services, edits: Edits) => {
	const prefix = `${service.name}.children.`;
	const added = [...edits.given.keys()]
		.filter((path) => path.startsWith(prefix))
		.map((path) => path.slice(prefix.length))
		.filter((segment) => /^[^/{}.]+$/.test(segment))
		.sort();
	return new Set([...childrenOf(service, services).keys(), ...added]);
};

/** Lines of the `children` of a service, by segment. */
const childLines = (service: Service, services: Services, edits: Edits) => {
	const children = childrenOf(service, services);
	return new Map(
		[...segmentsOf(service, services, edits)].flatMap((segment) => {
			const path = `${service.name}.children.${segment}`;
			if (isSkipped(edits, path)) {
				return [];
			}
			const given = givenAt(edits, path);
			const child = children.get(segment);
			const type =
				given?.type ?? (child && isWritten(child, edits) && child.name);
			return type
				? [
						[
							segment,
							`${propertyKey(segment)}${given?.optional ? "?" : ""}: ${type};`,
						] as const,
					]
				: [];
		}),
	);
};

const serviceType = (service: Service, services: Services, edits: Edits) => {
	const types: Partial<Record<(typeof KEYS)[number], string>> = service.types;
	return objectOf(
		KEYS.flatMap((key) => {
			const path = `${service.name}.${key}`;
			const type = types[key];
			const exists =
				key === "children"
					? segmentsOf(service, services, edits).size > 0
					: type !== undefined &&
						(key === "collection" || !edits.skipped.has(type));
			const isRequired = key === "iri" || key === "model";
			if (
				exists ? !isRequired && isSkipped(edits, path) : !edits.given.has(path)
			) {
				return [];
			}
			const given = givenAt(edits, path);
			const written =
				given?.type ??
				(key === "children"
					? objectOf([...childLines(service, services, edits).values()])
					: (type ?? ""));
			return written === "{}" && !given
				? []
				: [
						`${key}${given?.optional ? "?" : ""}: ${noteMentions(edits, path, written)};`,
					];
		}),
	);
};

const variableOf = (placeholder: string) => {
	const word = placeholder
		.replace(/\W/g, "_")
		.replace(/^[A-Z]/, (letter) => letter.toLowerCase())
		.replace(/^\d/, "_$&");
	return /^[a-z]+$/.test(word) && word !== "id" ? `${word}Id` : word;
};

/** Code that builds a service, from the one above it when its type lists it. */
const serviceCall = (
	{ name, path }: Service,
	services: Services,
	edits: Edits,
	base: string,
): string => {
	const [, above = "", id = "", segment = ""] =
		/^(.*)\/\{([^/{}]+)\}\/([^/{}]+)$/.exec(path) ?? [];
	const lists = (parent: Service) => {
		const listing = `${parent.name}.children`;
		return (
			patternOf(parent.path) === patternOf(above) &&
			isWritten(parent, edits) &&
			!edits.skipped.has(listing) &&
			![parent.name, listing, `${listing}.${segment}`].some((changed) =>
				edits.given.has(changed),
			) &&
			childLines(parent, services, edits).has(segment)
		);
	};
	const parent = [...services.reading.values(), ...services.own].find(lists);
	return parent
		? `${serviceCall(parent, services, edits, base)}.sub(${variableOf(id)}, ${JSON.stringify(segment)})`
		: `entityServiceBuilder<${name}>(api, ${pathLiteral(`${base}${path}`, variableOf)})`;
};

/** Body deduced from the model of the items of a collection route, for the writes of this route. */
const bodyOn = (deduced: DeducedBody[], model: string, path: string) => {
	const paths = [patternOf(path), `${patternOf(path)}/{}`];
	return nameOn(
		deduced.filter((body) => body.model === model),
		(route) => paths.includes(patternOf(pathOf(route))),
	);
};

/** What a collection route has of its own: the types named after it, and whether its writes answer with the resource. */
const readRoute = (
	api: Api,
	{ resource, models, bodies, deduced, filters, sorts, objects }: ResourceTypes,
	route: string,
) => {
	const path = pathOf(route);
	const itemPattern = `${patternOf(path)}/{}`;
	const itemPath = Object.keys(api.paths).find(
		(other) => patternOf(other) === itemPattern,
	);
	const isRoute = (other: string) => other === route;
	const isItem = (other: string) => patternOf(other) === `GET ${itemPattern}`;
	const item = models.find((model) => nameOn([model], isItem));
	const writes = writesOf(api, path, itemPath);
	const [first] = requestsOf(writes);
	const isFirstWrite = (other: string) => other === first?.route;
	return {
		members: nameOn(models, isRoute),
		item,
		model: item && nameOn([item], isItem),
		sent:
			nameOn(bodies, isFirstWrite) ??
			objects.find((object) => object.taken.some(isFirstWrite))?.name ??
			bodyOn(deduced, item?.name ?? resource.name, path),
		filters: nameOn(filters.slice(1), isRoute),
		sortBy: nameOn(sorts.slice(1), isRoute),
		output: writes.length ? hasOutput(writes) : resource.output,
	};
};

/** Names the services of a resource: its own, and the one that reads each of its collection routes. */
export const nameServices = (
	types: ResourceTypes,
	name: string,
	api: Api,
	taken: Set<string>,
) => {
	const { resource, models, deduced, filters, sorts } = types;
	const own: Service = {
		name,
		resource,
		path: resource.collection,
		types: {
			iri: iriOf(resource.name),
			model: resource.name,
			body: bodyOn(deduced, resource.name, resource.collection),
			collection: nameOn(
				models,
				(route) => route === `GET ${resource.collection}`,
			),
			filters: filters[0]?.name,
			sortBy: sorts[0]?.name,
			output: resource.output ? undefined : "false",
		},
	};
	const serviceOn = (route: string): Service => {
		const path = pathOf(route);
		const { members, item, model, sent, output, ...query } = readRoute(
			api,
			types,
			route,
		);
		const body = sent ?? (item ? undefined : own.types.body);
		const isShared =
			!(members ?? item ?? query.filters ?? query.sortBy) &&
			body === own.types.body &&
			own.types.collection === undefined &&
			output === resource.output;
		if (isShared || path === resource.collection) {
			return own;
		}
		const [{ name }] = reserveByRoute(
			resource,
			[route],
			"Resource",
			api,
			taken,
		);
		return {
			name,
			resource,
			path,
			types: {
				iri: iriOf(resource.name),
				model: model ?? resource.name,
				body,
				collection: members === model ? undefined : (members ?? resource.name),
				filters: query.filters ?? own.types.filters,
				sortBy: query.sortBy ?? own.types.sortBy,
				output: output ? undefined : "false",
			},
		};
	};
	const routes = filters
		.flatMap(({ names }) => names)
		.flatMap(({ routes }) => routes);
	return {
		own,
		reading: routes.map(
			(route) => [patternOf(pathOf(route)), serviceOn(route)] as const,
		),
	};
};

export const declareService = (
	service: Service,
	services: Services,
	{ base }: Api,
): Declaration => ({
	name: service.name,
	comment: (edits) =>
		`// As a service: ${serviceCall(service, services, edits, base)}`,
	type: (edits) => serviceType(service, services, edits),
	isWritten: (edits) => isWritten(service, edits),
	required: [`${service.name}.iri`, `${service.name}.model`],
});
