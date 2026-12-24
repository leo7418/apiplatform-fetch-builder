import { declareBody, nameBodies, readBodies } from "./bodies.ts";
import { checkConfig, resolveConfig, type Config } from "./config.ts";
import { type Block } from "./declaration.ts";
import {
	declareDeducedBody,
	deduceBodies,
	type DeducedBody,
} from "./deduced-bodies.ts";
import { noEdits } from "./edits.ts";
import { writeBlocks, writeFile } from "./file.ts";
import {
	declareIri,
	declareItem,
	declareModel,
	nameModels,
	readModels,
} from "./models.ts";
import { iriOf, libraryNames, reserve } from "./names.ts";
import { declareObject, nameObjects, readObjects } from "./objects.ts";
import { schemaName, type OpenApiDocument, type Schema } from "./openapi.ts";
import {
	declareFilters,
	declareSort,
	nameFilters,
	nameSorts,
	readListings,
} from "./queries.ts";
import {
	readApi,
	type Api,
	type HydraDocument,
	type Resource,
} from "./resources.ts";
import { type Context } from "./schema-type.ts";
import { declareService, nameServices } from "./services.ts";

/** Takes the names of the types that a resource has whatever its other routes are. */
const reserveNames = ({ name }: Resource, taken: Set<string>) => ({
	body: reserve(
		taken,
		taken.has(`${name}Body`) ? `${name}WriteBody` : `${name}Body`,
	),
	filters: reserve(taken, `${name}Filters`),
	sort: reserve(taken, `${name}Sort`),
	service: reserve(taken, `${name}Resource`),
});

/** Names every type of the file, those that each resource has before the ones that its other routes add. */
const nameTypes = (api: Api, keepNullValues: boolean) => {
	const resources = [...api.resources.values()].sort((a, b) =>
		a.name < b.name ? -1 : 1,
	);
	const items = resources.map(({ name, read }) => ({ name, schema: read }));
	const taken = new Set(items.flatMap(({ name }) => [name, iriOf(name)]));
	const contextOf = (types: { name: string; schema: Schema }[]): Context => ({
		api,
		library: libraryNames(taken),
		names: new Map(
			types.map(({ name, schema }) => [schemaName(schema) ?? name, name]),
		),
		edits: noEdits(),
		keepNullValues,
	});

	const draft = contextOf(items);
	const read = readBodies(draft);
	const objects = nameObjects(readObjects(draft, read.classes), api, taken);
	const reserved = resources.map((resource) => ({
		resource,
		names: reserveNames(resource, taken),
	}));
	const models = nameModels(readModels(draft), api, taken);
	const bodies = nameBodies(read.bodies, api, taken);
	const context = contextOf([...items, ...models, ...objects]);

	const listings = readListings(api);
	const named = reserved.map(({ resource, names }) => {
		const isOwn = (type: { resource: Resource }) => type.resource === resource;
		const listing = listings.get(resource) ?? new Map();
		const own = models.filter(isOwn);
		const types = {
			resource,
			models: own,
			bodies: bodies.filter(isOwn),
			deduced: deduceBodies(context, resource, own, names.body, taken),
			filters: nameFilters(draft, resource, listing, names.filters, taken),
			sorts: nameSorts(draft, resource, listing, names.sort, taken),
			objects,
		};
		return {
			...types,
			services: nameServices(types, names.service, api, taken),
		};
	});
	return { context, resources: named, objects };
};

/** Declares the types of each resource, then the objects that belong to none. */
const declareTypes = ({
	context,
	resources,
	objects,
}: ReturnType<typeof nameTypes>): Block[] => {
	const all = {
		own: resources.map(({ services }) => services.own),
		reading: new Map(resources.flatMap(({ services }) => services.reading)),
	};
	const isOfItem = ({ resource, model }: DeducedBody) =>
		model === resource.name;
	const declareDeduced = (bodies: DeducedBody[]) =>
		bodies.flatMap((body) => declareDeducedBody(context, body));
	return [
		...resources.map(
			({ resource, models, bodies, deduced, filters, sorts, services }) => ({
				name: resource.name,
				iri: iriOf(resource.name),
				declarations: [
					declareIri(context, resource),
					declareItem(context, resource),
					...declareDeduced(deduced.filter(isOfItem)),
					...models.flatMap((model) => declareModel(context, model)),
					...bodies.flatMap((body) => declareBody(context, body)),
					...declareDeduced(deduced.filter((body) => !isOfItem(body))),
					...filters.flatMap((filter) => declareFilters(context, filter)),
					...sorts.flatMap(declareSort),
					...[
						...new Set([
							services.own,
							...services.reading.map(([, service]) => service),
						]),
					].map((service) => declareService(service, all, context.api)),
				],
			}),
		),
		...objects.map((object) => declareObject(context, object)),
	];
};

/** Writes the types of an API from its OpenAPI document, and counts the resources whose model the file holds. */
export const generate = (
	openApi: OpenApiDocument,
	hydraDocument?: HydraDocument,
	keepNullValues = false,
	config: Config = {},
): { text: string; resources: number } => {
	const named = nameTypes(readApi(openApi, hydraDocument), keepNullValues);
	const blocks = declareTypes(named);
	const changes = resolveConfig(config, blocks);
	const written = writeBlocks(blocks, changes);
	checkConfig(changes, blocks, written);
	return {
		text: writeFile(written, named.context.library, {
			renames: changes.renames,
			keepNullValues,
			isPrefixed: JSON.stringify(openApi.paths ?? {}).includes(
				'"hydra:member"',
			),
		}),
		resources: written.filter(
			({ name, iri, declarations }) =>
				iri && declarations.some((declaration) => declaration.name === name),
		).length,
	};
};
