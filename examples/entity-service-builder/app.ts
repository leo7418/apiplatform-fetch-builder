import fetchBuilder, { entityServiceBuilder } from "apiplatform-fetch-builder";
import type {
	AnyIri,
	Collection,
	EntityService,
	EntityResource,
	Fetcher,
	IriId,
	Item,
	PropertyPath,
	QueryFilter,
	QueryOptions,
	QuerySort,
	Read,
	Selected,
	SelectionPath,
	SortPath,
} from "apiplatform-fetch-builder";

import type { CompanyIri, Company } from "./types/company.ts";

const companyServiceBuilder = entityServiceBuilder<{
	iri: CompanyIri;
	model: Company;
}>;

const companiesService = companyServiceBuilder(
	fetchBuilder("https://your-api.com"),
	"/companies",
);

/* OR
const companiesService = companyServiceBuilder(
	{ entrypoint: "https://your-api.com" },
	"/companies"
);
*/

/* OR
const companiesService = companyServiceBuilder(
	"https://your-api.com",
	"/companies"
);
*/

const companies = await companiesService.getAll({
	pagination: true,
	pageIndex: 1,
	pageSize: 10,
	sortBy: [{ id: "name", desc: false }],
	properties: [
		"name",
		"description",
		"stats",
		"ceo",
		"employees.id",
		"employees.email",
		"employees.fullName",
	],
});

console.log(companies.member);

const company = await companiesService.get(1);

/* OR
const company = await companiesService.get("/companies/1");
*/

console.log(company);

// Send an item back as it was read, with a change
const renamed = await companiesService.update({ ...company, name: "Acme" });
console.log(renamed.name);

// Send back an item narrowed by a selection
const narrowed = await companiesService.get(1, {
	properties: ["name", "website"],
});
await companiesService.update(narrowed);

// Identify an item by its IRI or by its id, whichever is known
const known: { iri?: CompanyIri; id?: number } = { id: 1 };
await companiesService.upsert({
	"@id": known.iri,
	id: known.id,
	name: "Acme",
});
await companiesService.update({
	"@id": company["@id"],
	id: known.id,
	ceo: { "@id": undefined, firstName: "Ada" },
});

// Create with the properties the API does not fill itself
const created = await companiesService.create({
	name: "Globex",
	description: "Energy",
	ceo: "/users/1",
});
console.log(created["@id"]);

// Fetch all companies across all pages
const allCompanies = await companiesService.getAllPages();
console.log(`Fetched ${allCompanies.totalItems} companies`);

// With filters and sorting
const allActive = await companiesService.getAllPages({
	sortBy: [{ id: "name", desc: false }],
	pageSize: 50,
});
console.log(`Fetched ${allActive.totalItems} companies`);

// On another route of the collection, such as a sub-resource
const subsidiaries = await companiesService.getAllPages({
	from: `${created["@id"]}/subsidiaries`,
	filters: [{ id: "exists", value: { ceo: true } }],
});
console.log(`Fetched ${subsidiaries.totalItems} subsidiaries`);

// With progress reporting — return false to stop early
const partial = await companiesService.getAllPages(
	({ page, fetchedItems, totalItems, progressPercent }) => {
		console.log(
			`Page ${page}: ${fetchedItems}/${totalItems} (${progressPercent}%)`,
		);
		// Stop if there are too many results
		if (totalItems !== undefined && totalItems > 10000) return false;
	},
);
console.log(`Fetched ${partial.totalItems} companies`);

// With both query and onProgress
const filtered = await companiesService.getAllPages(
	{ sortBy: [{ id: "name", desc: false }], pageSize: 100 },
	({ progressPercent }) => console.log(`${progressPercent}%`),
);
console.log(`Fetched ${filtered.totalItems} companies`);

// A helper that is generic over the model, typed like the service itself
const list = <
	T extends object,
	I extends AnyIri,
	P extends PropertyPath<Collection<T, I>>[],
>(
	fetcher: Fetcher,
	path: string,
	query?: QueryOptions<Collection<T, I>, P>,
) => {
	const builder = fetcher.get<Collection<T, I>>(path);
	return query ? builder.withQuery(query).fetch() : builder.fetch();
};

const listed = await list<Company, CompanyIri, ["name"]>(
	fetchBuilder("https://your-api.com"),
	"/companies",
	{ properties: ["name"] },
);
console.log(listed.member.map(({ name }) => name));

// The same for a service, with its options and the type of what a read resolves with
const load = <R extends EntityResource>(
	service: EntityService<R>,
	id: IriId<R["iri"]>,
): Promise<Item<Read<R["model"]>, R["iri"]>> => service.get(id);

const loaded = await load(companiesService, 1);
console.log(loaded.name);

// A service declared with its filters and its sorting, as a generated file names them
type CompanyFilters = { name?: string | string[]; exists?: { ceo?: boolean } };
type CompanySort = "name";

const checkedCompanies = entityServiceBuilder<{
	iri: CompanyIri;
	model: Company;
	filters: CompanyFilters;
	sortBy: CompanySort;
}>(fetchBuilder("https://your-api.com"), "/companies");

// A helper for any service takes its filters and its sorting from the type of that service
const listPage = <R extends EntityResource>(
	service: EntityService<R>,
	{
		filters,
		sortBy,
	}: Pick<
		NonNullable<Parameters<EntityService<R>["getAll"]>[0]>,
		"filters" | "sortBy"
	>,
	pageIndex: number,
) => service.getAll({ filters, sortBy, pageIndex, pageSize: 20 });

const ledCompanies = await listPage(
	checkedCompanies,
	{
		filters: { exists: { ceo: true } },
		sortBy: [{ id: "name", desc: false }],
	},
	0,
);
console.log((await load(checkedCompanies, 1)).name, ledCompanies.totalItems);

// Generic code can use what a service reads, when the model declares it
const names = async <I extends AnyIri, T extends { name: string }>(
	service: EntityService<{ iri: I; model: T }>,
	id: IriId<I>,
): Promise<string[]> => {
	const one = await service.get(id);
	const page = await service.getAll({ pageSize: 20 });
	return [one.name, ...page.member.map((member) => member.name)];
};
console.log(await names(companiesService, 1), listed.totalItems);

// Options of the request: next to the query of a read, after the body of a write
const controller = new AbortController();
const cancellable = await companiesService.getAll({
	pageSize: 10,
	signal: controller.signal,
});
await companiesService.update(
	1,
	{ name: "Acme" },
	{ signal: controller.signal },
);
console.log(cancellable.totalItems);

// The entries of a query, built apart from the call: from the state of a table for instance
const toFilters = (state: { id: string; value: string[] }[]): QueryFilter[] =>
	state.filter(({ value }) => value.length > 0);
const byName: QuerySort<SortPath<Collection<Company, CompanyIri>>>[] = [
	{ id: "name", desc: false },
];
const searched = await companiesService.getAll({
	filters: toFilters([{ id: "name", value: ["Acme", "Globex"] }]),
	sortBy: byName,
});
console.log(searched.totalItems);

// A name for a company reduced to some properties, wherever it was read
type CompanyLabel = Selected<Company, CompanyIri, "name" | "ceo.email">;

const labelOf = (label: CompanyLabel) => `${label.name} (${label.ceo.email})`;

const labelled = await companiesService.get(1, {
	properties: ["name", "website", "ceo.email"],
});
console.log(labelOf(labelled), companies.member.length);

// A function generic over the selection, which adds the properties of its caller to its own
const named = <P extends SelectionPath<Collection<Company, CompanyIri>>[]>(
	...properties: P
) => companiesService.getAll({ properties: ["name", ...properties] });

const withCeo = await named("website", "ceo.email");
console.log(withCeo.member.map(labelOf), withCeo.member[0]?.website);
