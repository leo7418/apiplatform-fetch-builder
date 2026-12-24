# apiplatform-fetch-builder

[![npm version](https://img.shields.io/npm/v/apiplatform-fetch-builder.svg)](https://www.npmjs.com/package/apiplatform-fetch-builder)
[![Test](https://github.com/leo7418/apiplatform-fetch-builder/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/leo7418/apiplatform-fetch-builder/actions/workflows/test.yml)
[![npm downloads](https://img.shields.io/npm/dm/apiplatform-fetch-builder.svg)](https://www.npmjs.com/package/apiplatform-fetch-builder)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![GitHub issues](https://img.shields.io/github/issues/leo7418/apiplatform-fetch-builder.svg)](https://github.com/leo7418/apiplatform-fetch-builder/issues)
[![GitHub stars](https://img.shields.io/github/stars/leo7418/apiplatform-fetch-builder.svg?style=social&label=Star)](https://github.com/leo7418/apiplatform-fetch-builder)

**apiplatform-fetch-builder** is a TypeScript client for [API Platform](https://api-platform.com/) / Hydra APIs. It provides a builder-pattern interface for typed `fetch` requests with pagination, sorting, filtering, and property selection — plus an optional `entityServiceBuilder` for full CRUD with typed IRIs.

## Features

- **Typed requests** — the type of the response follows the request: `properties` narrows it to what was selected
- **Builder pattern** — chainable `.withQuery()`, `.withHeaders()`, `.withBody()`
- **API Platform conventions** — pagination, sorting, filtering, property selection, with or without the `hydra:` prefix
- **`entityServiceBuilder`** — typed CRUD for one resource: `create`, `get`, `getAll`, `getAllPages`, `update`, `replace`, `upsert`, `delete`, with the body of the writes deduced from the model, and `sub` for the resources read under an item
- **Authentication** — headers resolved before each request, and one shared refresh when the API answers 401
- **Security** — a URL on another origin is refused and a redirect is not followed, so the headers never leave the API; safe key assertions on filter/sort ids
- **No dependency, no bundler required** — pure ESM on top of the native `fetch`

## Table of contents

- [Scope](#scope)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [`fetchBuilder`](#fetchbuilder)
- [Error handling](#error-handling)
- [File downloads](#file-downloads)
- [`hydra:` prefix](#hydra-prefix)
- [`entityServiceBuilder`](#entityservicebuilder)
  - [Model of a resource](#model-of-a-resource)
  - [`entityServiceBuilder` initialization](#entityservicebuilder-initialization)
- [Generating the models](#generating-the-models)
- [API reference](#api-reference)
- [Recipes](#recipes)
- [Contributing](#contributing)
- [License](#license)

## Scope

The library types and sends JSON-LD requests. It does not retry, time out, cache or deduplicate them: leave that to the caller, for instance TanStack Query, and pass its `signal` to `fetch({ signal })` or to the method of a service. A response that is not JSON, such as a file download, is read with `fetchRaw()`.

## Requirements

- A runtime with the native `fetch`: Node.js 18 or later, or a browser
- ES modules: the package has no CommonJS build
- TypeScript 5.0 or later with `strict`, or at least `strictNullChecks`, which the types of the bodies rely on
- API Platform 3.4, 4.4 or 5.0, the versions the library is verified against

## Installation

```bash
npm install apiplatform-fetch-builder
# or
pnpm add apiplatform-fetch-builder
# or
yarn add apiplatform-fetch-builder
```

## Quick start

```ts
import fetchBuilder, { entityServiceBuilder } from "apiplatform-fetch-builder";
import type { Collection, Iri } from "apiplatform-fetch-builder";

type User = { readonly id: number; name: string; email: string };

const api = fetchBuilder("https://api.example.com");

// One typed request
const page = await api
  .get<Collection<User>>("/users")
  .withQuery({ pageSize: 20, sortBy: [{ id: "name", desc: false }], properties: ["name"] })
  .fetch();
console.log(page.totalItems, page.member.map((user) => user.name)); // `email` was not selected: it is not in the type

// A CRUD service for one resource
const users = entityServiceBuilder<{ iri: Iri<"users">; model: User }>(api, "/users");
const user = await users.get(1);
await users.update(user["@id"], { name: "Bob" });
```

The models do not have to be written by hand: `npx apiplatform-fetch-builder generate https://api.example.com/api src` [writes them](#generating-the-models) from the documentation of the API. The sections below detail both layers, and [examples/](./examples) holds complete programs.

## `fetchBuilder`

The low-level client sends one typed request at a time. Its configuration carries what every request needs, such as the authentication:

```ts
import fetchBuilder from "apiplatform-fetch-builder";
import type { Collection, ReplaceBody, WriteBody } from "apiplatform-fetch-builder";

type User = { name: string; email: string };

const api = fetchBuilder("https://api.example.com", {
  headers: () => {
    const token = localStorage.getItem("token");
    return {
      ...(token && { Authorization: `Bearer ${token}` }),
      "Accept-Language": navigator.language,
    };
  },
  refreshAuth: async (auth) => {
    const { token } = await auth
      .post<{ token: string }, { refresh_token: string | null }>("/token/refresh")
      .fetch({ refresh_token: localStorage.getItem("refreshToken") });
    localStorage.setItem("token", token);
  },
  onUnauthorized: () => router.push("/login"),
});

// GET
const user = await api.get<{ name: string }>("/users/1").fetch();
console.log(user.name);

// GET with a query
const list = await api
  .get<Collection<User>>("/users")
  .withQuery({
    pagination: true,
    pageIndex: 0,
    pageSize: 20,
    sortBy: [{ id: "name", desc: false }],
    filters: [{ id: "status", value: "active" }],
    properties: ["name", "email"],
  })
  .fetch();

// POST
const created = await api
  .post<User, WriteBody<User>>("/users")
  .fetch({ name: "Alice", email: "alice@example.com" });

// PATCH
const updated = await api.patch<User, WriteBody<User>>("/users/1").fetch({ name: "Bob" });

// PUT
const replaced = await api
  .put<User, ReplaceBody<User>>("/users/1")
  .fetch({ name: "Carol", email: "carol@example.com" });

// DELETE
const deleted = await api.delete("/users/1").fetch();

// Custom headers (chainable)
const result2 = await api
  .get<User>("/users/1")
  .withHeaders({ "X-Tenant": "acme" })
  .fetch();

// withHeaders after withQuery
const result3 = await api
  .get<Collection<User>>("/users")
  .withQuery({ pagination: false })
  .withHeaders({ "X-Tenant": "acme" })
  .fetch();

// Pre-configure body with withBody (POST/PATCH/PUT)
const builder = api
  .post<User, WriteBody<User>>("/users")
  .withBody({ name: "Alice", email: "alice@example.com" });
const created2 = await builder.fetch(); // no body argument needed

// Cancel a request with AbortSignal
const controller = new AbortController();
const pending = api.get<User>("/users/1").fetch({ signal: controller.signal });
controller.abort(); // cancels the request: `pending` rejects with an AbortError

// Clone a fetcher with config overrides
const tenantApi = api.clone({ headers: { "X-Tenant": "acme" } });
```

## Error handling

Every `.fetch()` resolves with the body of the response. A response that is not OK rejects with an `ApiError` carrying the HTTP `status`, the `body` sent by the API (parsed JSON, or the raw text when it is not JSON) and the `headers` of the response, with the `method` and the `url` of the request.

```ts
import { ApiError } from "apiplatform-fetch-builder";

try {
  await api.get<User>("/users/1").fetch();
} catch (error) {
  if (error instanceof ApiError && error.status === 404) {
    console.log(error.method, error.url, error.body); // GET https://api.example.com/users/1 …
  }
}
```

`isHydraError` narrows the body to the error format of API Platform, without a cast. An error that Symfony renders itself (unknown route, 405, a 401 or 403 from the firewall) only has this format when `handle_symfony_errors` is enabled, and a 401 can have an empty body:

```ts
import { ApiError, isHydraError } from "apiplatform-fetch-builder";

if (error instanceof ApiError && isHydraError(error.body)) {
  error.body.violations?.forEach(({ propertyPath, message }) => {
    form.setError(propertyPath, message);
  });
}
```

A `POST`, `PATCH`, `PUT` or `DELETE` response without a body (204) resolves with `null`. An OK response that is not JSON, or a `GET` response without a body, rejects with an `ApiError` too: read it with [`fetchRaw()`](#file-downloads). A URL on another origin than the entrypoint is rejected with a `TypeError`, and a redirect answered by the API is not followed but rejects with an `ApiError`, so the headers never leave the API. Outside a browser, its `headers` give the `Location`. Pass `redirect: "follow"` in the config or to `fetch()` to follow redirects, for instance when a path with a trailing slash is redirected. When the API writes its IRIs with another origin than the one you call (behind a proxy, for instance), list it in `originAliases`: these URLs are then sent to the entrypoint.

## File downloads

`fetchRaw()` sends the request like `fetch()`, with the same headers, authentication refresh and errors, but resolves with the native `Response` instead of parsing JSON. Use it for a file or any response that is not JSON, and set `Accept` to the format the endpoint declares, or to `*/*`:

```ts
const response = await api
  .get("/users")
  .withQuery({ filters: [{ id: "status", value: "active" }] })
  .withHeaders({ Accept: "text/csv" })
  .fetchRaw();

const file = await response.blob();
const disposition = response.headers.get("Content-Disposition"); // when the endpoint names its file
```

A file served outside the path of the entrypoint, such as `/media/1.png` next to an API under `/api`, is requested with its full URL: the entrypoint path is not prepended to it.

## `hydra:` prefix

The types follow the API Platform 4 default, where collections and errors have no `hydra:` prefix (`member`, `totalItems`, `view`). When the API keeps the prefix (API Platform 3, or `hydra_prefix: true`), declare it once in the project, which a [generated file](#generating-the-models) does by itself:

```ts
declare module "apiplatform-fetch-builder" {
  interface Register {
    hydraPrefix: true;
  }
}
```

Write it in a file that has an `import` or an `export` (in a declaration file, add `export {};`): alone in a file, the block would replace the types of the package instead of extending them. The declaration holds for the whole project, which can therefore read collections in one format only.

`Collection`, `PartialCollection` and `HydraError` then expose `hydra:member`, `hydra:totalItems`, `hydra:view`, `hydra:title`, `hydra:description`. `getAllPages` reads both formats at runtime. See [examples/hydra-prefix](./examples/hydra-prefix).

## `entityServiceBuilder`

Higher-level CRUD abstraction over `fetchBuilder` for a specific resource path.

```ts
import fetchBuilder, { entityServiceBuilder } from "apiplatform-fetch-builder";
import type { Iri } from "apiplatform-fetch-builder";

type UserIri = Iri<"users">;
type User = {
  readonly id: number;
  name: string;
  email: string;
  readonly createdAt: string;
};

const userService = entityServiceBuilder<{ iri: UserIri; model: User }>(
  fetchBuilder("https://api.example.com"),
  "/users"
);

// Create
await userService.create({ name: "Alice", email: "alice@example.com" });

// Get by id or IRI
const user = await userService.get(1);
const user2 = await userService.get("/users/1");

// String identifiers (UUID, ULID, slug): type the IRI with Iri<"users", string>
// const user3 = await userService.get("f47ac10b-58cc-4372-a567-0e02b2c3d479");

// IRIs returned as full URLs, with or without the protocol (url_generation_strategy: ABS_URL or NET_PATH): type them with AbsoluteIri<"users">
// const user4 = await userService.get("https://api.example.com/users/1");

// Get with property selection
const partial = await userService.get(1, { properties: ["name"] });

// Get collection
const all = await userService.getAll();
const filtered = await userService.getAll({
  pagination: true,
  pageIndex: 0,
  pageSize: 10,
  sortBy: [{ id: "name", desc: false }],
});

// Get the collection on another route that returns the same resource
const colleagues = await userService.getAll({ from: "/me/colleagues" });

// Get all pages (auto-pagination)
const everything = await userService.getAllPages();

// With filters, as a list of entries or as an object
const active = await userService.getAllPages({ filters: [{ id: "status", value: "active" }] });
const paused = await userService.getAllPages({ filters: { status: "paused", team } }); // `team` is left out while it is undefined

// With progress callback — return false to stop early
const partial2 = await userService.getAllPages(({ fetchedItems, totalItems, progressPercent }) => {
  console.log(`${progressPercent}% — ${fetchedItems}/${totalItems}`);
  return fetchedItems < 500; // stop after 500 items
});

// With both query and onProgress
const result = await userService.getAllPages(
  { pageSize: 50, sortBy: [{ id: "name", desc: false }] },
  ({ progressPercent }) => console.log(`${progressPercent}%`),
);

// Update (PATCH) — by id, IRI, or body with @id / id
await userService.update(1, { name: "Bob" });
await userService.update("/users/1", { name: "Bob" });
await userService.update({ "@id": "/users/1", name: "Bob" });

// Replace (PUT) — same pattern
await userService.replace(1, { name: "Carol", email: "carol@example.com" });
await userService.replace("/users/1", { name: "Carol", email: "carol@example.com" });

// Upsert — create if no id, update if @id or id present
await userService.upsert({ name: "Dave", email: "dave@example.com" }); // → POST
await userService.upsert({ "@id": "/users/1", name: "Dave" });          // → PATCH

// Delete
await userService.delete(1);
await userService.delete("/users/1");

// Options of the request (signal, headers…): next to the query of a read, after the body of a write
const controller = new AbortController();
const page = await userService.getAll({ pageSize: 10, signal: controller.signal });
await userService.update(1, { name: "Bob" }, { signal: controller.signal });
```

### Model of a resource

A resource is described once, as `get()` returns it. The body of `create`, `update` and `upsert` is deduced from that model, and `WriteBody<User>` gives it to `fetchBuilder` (`api.post<User, WriteBody<User>>("/users")`):

| In the model | Read | Written |
|--------------|------|---------|
| `name: string` | A property that is always returned | Optional, does not accept `null` |
| `readonly createdAt: string` | A property the API computes or normalizes | Not part of the body: naming it is a compile error |
| `nickname?: string` or `nickname: string \| null` | A property that can be null | Optional, and accepts `null` |
| `company: Company \| CompanyIri` or `company: Embedded<Company, CompanyIri>` | A relation, as described under [`QueryOptions`](#queryoptions) | Its IRI, or the object |
| `address: { city: string }` | A nested object | The object, with every property optional and without its `readonly` properties |
| `company: Company` | A relation that is always embedded, declared without its IRI | Any IRI, or the object |

Every property of the body is optional: a model does not tell a property the API requires from one it fills with a default, so the API decides what is missing. A validation constraint answers with a `422` and its violations; without one, the answer depends on the API.

A relation is written as its IRI, and an item can be sent back as it was read, `userService.update({ ...user, name: "Bob" })`: the service sends every embedded resource, an object whose `@id` is a path or a URL, as that IRI. A nested object that is not a resource, whose `@id` is generated (`/.well-known/genid/…`), stays an object and loses its `@id` and `@type`. An item whose own `@id` is generated, as a route declared with `output` returns it, is sent to its `id`. An object that carries a `@context` other than one of the API (`/contexts/…`), such as a JSON-LD document kept in a JSON column, is left as it is, with everything it contains. An object without `@id` is sent as it is, which API Platform takes only where nested documents are allowed and refuses otherwise, with a `400` or a `422` (`Nested documents for attribute "company" are not allowed. Use IRIs instead.`). To change a related resource through its relation, with its `@id` and its new values, use `fetchBuilder`, which sends a body as it is given.

A model does not tell a nested object from a relation declared without its IRI: both take any IRI at compile time, which the API ignores or refuses for a nested object, and an object that is not written in place is only checked on the properties it shares with the model, so the item of another resource is accepted. Declare the relation as `Company | CompanyIri` or `Embedded<Company, CompanyIri>` to have its IRI and its content checked.

Nothing else is changed before sending, apart from `id` and the JSON-LD keys of the body being removed: an item sent back still carries its `readonly` properties, which the API ignores unless it can write them. A nested object is merged by a `PATCH` when it is an embeddable and replaced as a whole when it is a JSON column.

`replace` takes `ReplaceBody<User>`, where every property that is not nullable is required: a standard `PUT` (`standard_put: true`) resets what the body leaves out, as well as the properties the API sets itself, such as a `createdAt` set in the constructor.

API Platform leaves out a property whose value is `null`, so `nickname?: string` is what it sends by default. With `skip_null_values: false` in the normalization context of the API, the property is always present and `nickname: string | null` is the exact type.

When the body cannot be deduced, for a property that is only written (a password), give it in the type of the service: `entityServiceBuilder<{ iri: UserIri; model: User; body: UserBody }>`. The same key requires a property at compile time: `{ body: WriteBody<User> & { email: string } }`. A given body stands for both deduced ones: `replace` takes it as it is, without the properties `ReplaceBody` would require.

### `entityServiceBuilder` initialization

Accepts three forms:

```ts
// From a fetcher instance (recommended — share across services)
entityServiceBuilder(fetchBuilder("https://api.example.com", config), "/users")

// From an entrypoint string
entityServiceBuilder("https://api.example.com", "/users")

// From an entrypoint + config object
entityServiceBuilder({ entrypoint: "https://api.example.com", config }, "/users")
```

## Generating the models

The models can be written from the documentation of the API instead of by hand:

```bash
npx apiplatform-fetch-builder generate https://api.example.com/api src
```

The command reads the OpenAPI and the Hydra documentation of a running API and writes `src/api-types.ts`, or the file itself when the output ends with `.ts`, `.mts` or `.cts`. For each resource, it writes the IRI type, the model, and the `UserResource` type that brings them together for `entityServiceBuilder<UserResource>`:

| In the documentation | In the model |
|----------------------|--------------|
| A property that is read-only, or that none of the standard writes accepts: the `POST`, `PUT` and `PATCH` of the routes that return this model, not a write route of its own | `readonly`. A property that only the `POST` accepts is writable: the model does not tell a creation from an update |
| A nullable property | Optional: `note?: string`, or `note?: string \| null` with `--keep-null-values` |
| A relation returned as an IRI | `CompanyIri`, or `Company \| CompanyIri` when the resource declares the property filter and has no serialization groups: the filter then embeds the relation once one of its properties is selected. API Platform documents the filter on the collections only: a resource without a collection counts as declaring it when it is held by one that does, whose selection embeds its relations too, or when its own route documents `properties[]` |
| A relation that the serialization groups embed | `Embedded<{ name: string }, CompanyIri>`, with the embedded properties |
| An enumeration | The union of its values |
| A property that is only written, such as a password | Not in the model: when the route of the resource takes one, a `UserBody` type is written next to the model, for the `body` option of the service. Another route where the item is read, such as `/admin/users/{id}`, gets a body of its own, `AdminUserBody`, when it takes one that `UserBody` does not have. These bodies are the model and what is only written: they also accept a property of the model that the route ignores |
| A route that returns a resource in another serialization than its item, such as a collection with groups of its own | A model named after that route, such as `UserList` for the collection of the resource and `CompanyUser` for `/companies/{companyId}/users`, with the routes that return it in its comment |
| A write route of its own that takes the resource with other groups, such as `POST /register` | A body named after that route, such as `AccountRegisterBody`, with the routes that take it in its comment. What the documentation requires is required, except in a `PATCH`, where only what the route adds to the resource is |
| A body that is a list, such as the one of `PATCH /users/bulk` | The list, named after its route, `UserBulkBody`, whatever its elements are: a resource, a DTO, an object described in place, IRIs, numbers. Under a path that holds no resource, such as `/me/favorites`, a list of a resource or of one of its DTOs, `Book.FavoriteInput`, is written too, a list of another DTO gives the type of the DTO, and any other list gives nothing. In a `PUT` or a `PATCH`, the elements that are a resource take their identifier even when the documentation leaves it out |
| An object that is not a resource: a DTO, what a custom operation takes or returns | A plain type under its own name, such as `TaskStats`, without an IRI, with the routes that use it in its comment. One that is only taken requires what its own schema requires, and its properties that are not nullable and have no default. Two of them that share a name take the one of their resource and their groups: `UserStats`, `TaskStats` |

```ts
export type UserIri = Iri<"api/users">;
export type User = {
  readonly id: number;
  name: string;
  email: string;
};
export type UserBody = WriteBody<User> & {
  plainPassword?: string;
};
/** Returned by GET /api/users. */
export type UserList = {
  readonly id: number;
  name: string;
};
/** Returned by GET /api/companies/{companyId}/employees. */
export type UserCompanyEmployees = UserList;
/** List taken by PATCH /api/users/bulk. */
export type UserBulkBody = {
  id: number;
  name?: string;
  email?: string;
  plainPassword?: string;
}[];
/** Taken by POST /api/register. */
export type UserRegisterBody = {
  email: string;
  plainPassword: string;
  locale?: string;
};
/** Filters of GET /api/users, GET /api/companies/{companyId}/employees. */
export type UserFilters = {
  name?: string;
};
/** Sorting of GET /api/users, GET /api/companies/{companyId}/employees. */
export type UserSort = "name";
// As a service: entityServiceBuilder<UserResource>(api, "/api/users")
export type UserResource = {
  iri: UserIri;
  model: User;
  body: UserBody;
  collection: UserList;
  filters: UserFilters;
  sortBy: UserSort;
};
// As a service: entityServiceBuilder<CompanyResource>(api, "/api/companies").sub(companyId, "employees")
export type UserCompanyEmployeesResource = {
  iri: UserIri;
  model: User;
  body: UserBody;
  collection: UserCompanyEmployees;
  filters: UserFilters;
  sortBy: UserSort;
};

const users = entityServiceBuilder<UserResource>(api, "/api/users");
const companies = entityServiceBuilder<CompanyResource>(api, "/api/companies"); // its `children` hold `employees: UserCompanyEmployeesResource`
const employees = await companies.sub(1, "employees").getAll();
const registered = await api.post<Item<User, UserIri>, UserRegisterBody>("/api/register").fetch({ email, plainPassword });
const renamed = await api.patch<Collection<User, UserIri>, UserBulkBody>("/api/users/bulk").fetch([{ id: 1, name: "Ada" }]);
```

The model of a resource is the one of its item, read on its shortest route when it has several, `/users/{id}` rather than `/admin/users/{id}`, and on the one that has writes when two are as short. The types of a resource follow each other and end with its `UserResource` type, written after the types it names, which holds what its service needs, the `body`, `collection`, `filters`, `sortBy` and `output` of the resource, and whose comment declares that service: on the path of the route, through `sub` from the service of the resource whose `children` list the route, or on a template such as `` `/api/depots/${depotId}/shipments` `` for a route under a placeholder that no resource type lists, which does not compile until the placeholder is given; `pagination: "partial"` is added by hand, `UserResource & { pagination: "partial" }` or `"UserResource.pagination": "\"partial\""` in the `types` of the config file, since the documentation of a partial collection is the same as any other. The resource type of a route whose items are read there too takes their model, `AdminUserResource` with `model: AdminUser`. The comment of every other model gives the routes that return it, to type them with `fetchBuilder` or with a service of their own. A few rules name these models and bodies:

- Another serialization of the collection of the resource is `UserList`, and what its `POST` or its `PUT` and `PATCH` return is `UserCreated` or `UserUpdated`. A model or a body of any other route is named after that route: its segments in order, the collection of a resource under the name of that resource, and the name of the resource first when the route does not hold its collection. `/companies/{companyId}/users` gives `CompanyUser`, `/admin/users` gives `AdminUser`, `/tickets/{id}/raw` gives `TicketRaw`, `/companies/{companyId}/employees` gives `UserCompanyEmployees` and `POST /register` gives `AccountRegisterBody`. A segment that is no resource is written as it is, or in the singular its placeholder gives: `DepotShipment` for `/depots/{depotId}/shipments`.
- When different bodies would have the same name, their method tells them apart: `UserBulkCreateBody` for the `POST` of `/users/bulk`, `UserBulkUpdateBody` for its `PATCH` and `UserBulkReplaceBody` for its `PUT`. A list leaves its name to a single body: it is `UserListBody` on the collection of the resource, `CompanyUserListBody` on another one such as `/companies/{companyId}/users`, and `UserStatusListBody` for `/users/status` when `/users/{id}/status` takes a single one.
- Two routes share a model when they return the same properties, or the same serialization groups and property names whatever their validation groups, which API Platform folds into the schema of each operation. They share a body when they take the same properties and require the same ones. A write route of its own gets none when it takes what the route of the resource takes, the same properties or the same serialization groups, unless it takes a list. The first route declares the type and each other one is an alias of it, `export type MeBlogPost = BlogPostList`, so that a name follows its route when the API changes. A route whose name another type has is listed in the comment of the type it shares.
- A collection route that has a type of its own, a model, the model of its items, a body, its filters or its sorting, gets a resource type of its own, `UserCompanyEmployeesResource`, which takes the rest from the resource, with the comment that declares its service; its `output` is the one of the writes of the route when it has some, and its `body` is what they take, such as `AdminUserBody` or an input class, the one of the `POST` when the `PATCH` takes another, else the one of the resource unless its items have a model of their own. A route that shares everything gets none, and is read with `from`. A collection route one segment under an item is listed in `children`, by that segment, for `companies.sub(1, "employees")`: in the type of the route the item is read on, `AdminUserResource` for `/admin/users/{userId}/tasks`. Where that route has no type of its own, or the collection is deeper, it is read with `from` or through a service built on its path.
- A name that is taken puts the name of the resource first, `UserCompany` when `CompanyUser` is a class of the API. When that one is taken too, the serialization groups name the type, `UserMade` for `user:made` and `UserFull` without group, and a number comes last: `TodoList2` when `TodoList` is a resource.

A service writes one item at a time: a list is sent with `fetchBuilder`, which takes a body as it is. A relation in it is an IRI or an object to create, never the resource as it was read. `UserBulkBody[number]` is the type of one element, whose arrays are `readonly`, as in `WriteBody`.

API Platform documents an operation of its own with a single resource. For a list, describe the body in the `openapi` of the operation, from a component that the OpenAPI document holds under `components.schemas`, and read it in the processor:

```php
use ApiPlatform\OpenApi\Model\Operation;
use ApiPlatform\OpenApi\Model\RequestBody;

// Before `new Patch()`, whose route `/users/{id}` would take the request
new Patch(
    uriTemplate: '/users/bulk',
    read: false,
    deserialize: false,
    validate: false,
    processor: UserBulkProcessor::class,
    openapi: new Operation(requestBody: new RequestBody(content: new \ArrayObject([
        'application/merge-patch+json' => ['schema' => [
            'type' => 'array',
            'items' => ['allOf' => [
                ['$ref' => '#/components/schemas/User-user.write.jsonMergePatch'],
                ['type' => 'object', 'required' => ['id'], 'properties' => ['id' => ['type' => 'integer']]],
            ]],
        ]],
    ]))),
),
```

In collection members and relations, API Platform writes the IRI of the item route the class declares first, and an item read on another of its routes carries the URL of that route: the IRI type of a class with several item routes accepts all of them, such as `Iri<"products"> | Iri<"admin/products">`. A model of another route is the model of a service of its own, `entityServiceBuilder<AdminPageResource>(api, "/admin/pages")`, whose writes are the ones of that route. A service on another route than the one of the IRIs, with a model of its own or not, reaches its route with an id, `get(member.id)` or `update(member.id, body)`: an IRI, or an item sent back with its `@id`, goes to the route of the IRI. That route ignores what only the other one takes, without an error: `admins.update(member["@id"], { plainPassword })` calls `/users/1`, and the password does not change.

A class without an item route is read on its collection, the one under the fewest other resources when it has several, or on a creation route when it has none. API Platform builds its IRIs on a route of its own, which it documents nowhere and which follows none of these paths: the IRI type of such a class accepts any path, `Iri<string, string | number>`.

The query parameters that the documentation lists on the collections of a resource give two more types: its filters by name, with the value each one takes, and the names its collections are sorted by. A service declared with them refuses any other name in `getAll` and `getAllPages`, where the API would answer with a collection that is not filtered or not sorted:

```ts
export type BookFilters = {
  isbn?: string | string[];
  publishedAt?: {
    before?: string;
    after?: string;
  };
  exists?: {
    subtitle?: boolean;
  };
  format?: "hardcover" | "paperback";
};
export type BookSort = "title" | "shelf.name";
// As a service: entityServiceBuilder<BookResource>(api, "/api/books")
export type BookResource = {
  iri: BookIri;
  model: Book;
  filters: BookFilters;
  sortBy: BookSort;
};

const books = entityServiceBuilder<BookResource>(api, "/api/books");

await books.getAll({
  filters: { publishedAt: { after: new Date("2020-01-01") }, exists: { subtitle: true } },
  sortBy: [{ id: "title", desc: false }],
});
await books.getAll({ filters: [{ id: "format", value: "paperback" }] }); // the same filters, as a list of entries
await books.getAll({ filters: { isbm: "9780000000000" } }); // compile error: not a filter
await books.getAll({ sortBy: [{ id: "isbn", desc: false }] }); // compile error: not sorted by it
```

- `isbn` and `isbn[]` are one filter that takes a value or a list of them, `publishedAt[after]` a filter that takes an object, and `order[title]` a name of the sorting. The parameters that `QueryOptions` sends itself, the pagination and `properties`, are left out, as is a name the client refuses to send. A name can start with `!` or `!!`, as a custom filter that excludes values may have it: `"!status"?: string`.
- A boolean, an enumeration, the keys of an object and the choice between a value and a list are checked. Where the documentation says a string or a number, the service takes either, since both are sent the same way, and a `Date` under a key.
- Every resource that has a collection gets both types, `{}` and `never` when its documentation lists no filter or no sorting: a service declared with them then takes none.
- Routes that document the same parameters share their types, whose comment names them when there are several: a route that takes the filters of the collection is typed by the resource type itself, in `children` when it is under an item, or read through the same service with `from`. A route that documents other parameters gets types of its own, named and commented after that route, such as `CompanyBookFilters` for `/companies/{companyId}/books`, which the resource type of that route holds.
- Where the API takes more than it documents, a list on a search that is not exact or a custom filter whose `getDescription()` returns nothing, add it where the service is declared, `BookResource & { filters: { title?: string | string[]; secretLabel?: string } }`; a name of the sorting replaces the key instead, `Omit<BookResource, "sortBy"> & { sortBy: BookSort | "isbn" }`, since two unions of names would intersect to nothing. The `types` of the file given with `--config` can also rewrite a filter that exists: `"BookFilters.title": "string | string[]"`. A variable typed `BookFilters` holds what the documentation says; `QueryFilters<BookFilters>` is what the service takes, a `Date` under a key included.

Both keys can be written by hand too, as a map of filters and a union of names. A service declared without them takes any filter name and sorts by the paths of its model, as before, and so does `fetchBuilder`.

On an API that keeps the `hydra:` prefix, the generated file declares it, as described under [`hydra:` prefix](#hydra-prefix).

The input can also be an OpenAPI file, exported with `bin/console api:openapi:export`. That document does not say which resource a relation points to, so a relation returned as an IRI is then typed `AnyIri`, unless the Hydra documentation (`/docs.jsonld`) is given too, as a file or as a URL:

```bash
npx apiplatform-fetch-builder generate openapi.json src --hydra docs.jsonld
```

Given with the URL of an API, `--hydra` replaces its Hydra documentation.

A few things depend on what the API documents:

- A resource whose item route is under another one is written with the path of its parent in its IRI, such as ``Iri<`companies/${string}/employees`>``, and its service line is the `sub` call on the service of that parent, `entityServiceBuilder<CompanyResource>(api, "/api/companies").sub(companyId, "employees")`, or a template that holds the placeholder when no resource type lists the route. A sub-resource whose resource also has a path of its own needs nothing more than the types of that resource: it is listed in the `children` of its parent, for `sub`, or read by the service of the resource with `from` when no type lists it.
- A model describes a resource as its own routes return it. Reached through a relation of another resource, it can be serialized differently: with `properties: ["assignee.company"]` on a task, `company` comes as an IRI even when the model of `User` declares it embedded.
- A route that answers plain JSON only, such as one declared with `outputFormats: ['json']`, has a model whose relations carry no `@id`, and its comment says so: read it with `.withHeaders({ Accept: "application/json" })`.
- A route that returns another class than its resource, declared with `output`, answers with an `@id` that API Platform makes up, such as `/.well-known/genid/…`: the IRI type of the resource describes its routes, not that `@id`, and a service reaches such an item by its `id`.
- A resource named like a type of this library, such as `Embedded`, keeps its name: the generated file then imports the type of the library as `ApiEmbedded`.
- A resource whose name is the one of another resource followed by a number, such as `Oauth2` next to `Oauth`, is taken for a second declaration of the same class, which API Platform 5 names that way: it gets a model, and its route joins the IRI type of the other.
- An array is typed `unknown[]` when the documentation does not give the type of its items. API Platform 4.4 and 5.0 only read it from the PHP doc comments (`@var string[]`) when the API has both `phpstan/phpdoc-parser` and `phpdocumentor/reflection-docblock` installed. API Platform 3.4 documents an untyped array as an array of strings. Without these packages, a getter that returns a Doctrine `Collection` is documented as an object of its methods, `{ empty; keys; values; iterator }`, and an associative array as a list: give them a PHPDoc type, such as `@return Collection<int, Project>` or `@var array<string, int>`. Installing these packages changes the responses as well as the documentation: a relation whose class only a doc comment gives is returned as an embedded object without them and as an IRI with them, unless the serialization groups embed it or it is declared with `#[ApiProperty(readableLink: true)]`.
- In PHP a map is an array, and an empty one is written `[]` instead of `{}`: a property documented as an object, such as a map or the content of a JSON column, then holds an empty list. `Object.keys` and `Object.entries` see no difference; `Array.isArray` does, and so does a read of a key that an array has, such as `length`.
- With Doctrine inheritance, the members of the collection of a parent class, and the relations to it, carry the IRI of their own class, such as `/cars/3` among `/vehicles`, which the IRI type of the parent does not accept: the documentation does not tell a class from its parent.

The command writes what the API documents, and each generation rewrites the file: exclude it from Prettier and ESLint, which would rewrite it too, and change it through the API or a config file rather than by hand. To correct a type, such as the content of a JSON column, declare it on the API with `#[ApiProperty(schema: […])]` and generate again. API Platform then documents the property with that schema and adds nothing to it, not even that it is nullable or read-only: write `'type' => ['object', 'null']` for a nullable property, and `'readOnly' => true` for one that is only read. In an object it describes, a `required` list makes the properties it leaves out optional, all of them when it is empty. When the API cannot change, or to rename or leave out what it documents, give the command a JSON file with `--config`:

```json
{
  "rename": { "UserList": "UserSummary" },
  "types": {
    "UserRegisterBody.locale": "'en' | 'fr'",
    "UserSummary.name?": "string"
  },
  "skip": ["Invoice", "UserBody", "User.email"]
}
```

```bash
npx apiplatform-fetch-builder generate https://api.example.com/api src --config api-types.json
```

- `rename` gives a generated type a new name, which the whole file then uses.
- `types` writes by hand the type of a generated type, or of a property: `UserRegisterBody.locale`, or `User.settings.locale` through nested objects, where an array or a map adds nothing to the path; a key of a resource type is one too, `UserResource.pagination`, or `CompanyResource.children.employees`, which also adds a child the command does not list. The type replaces everything after the colon, `null` included, and can use the generated types and `Iri`, `AnyIri`, `Embedded` and `WriteBody`, or any other type through an inline import, `import("./roles").Role`. The property stays optional or `readonly` when it was, and a `?` after it makes it optional. A property of a type that only stands for another one, `MeBlogPost.title`, changes in the type they share.
- `skip` leaves out of the file:
  - a whole resource, by the name of its model: `"Invoice"` removes its models on other routes, its bodies, its filters, its sorting, its resource types and its entries in the `children` of other resources. A relation to it is then its IRI, `Order.invoice: InvoiceIri`, and `InvoiceIri` stays as long as a kept type names it;
  - any other type, or a property, by its name: `"UserBody"`, `"User.email"`, `"UserResource.sortBy"`. A type that a kept type uses cannot be left out: the command names the properties that use it, such as `Task.assignee`, to leave them out too or to write them by hand. A resource type is the exception: it loses the key or the child whose type is left out, except its `collection`, and is left out itself with its model or its IRI type, as is `AdminUserBody` with the `AdminUser` it is made from.
- `types` and `skip` take the generated names or the new ones, and a name that is both is the generated one. A name or a property that the generated file does not have stops the command, so that a change never stops applying silently when the API changes; so does a change made twice, such as a property both written by hand and left out, or a change to a type that `skip` leaves out with its resource.

API Platform leaves the null values out of its responses, hence the optional properties. For an API that returns them, because some or all of its resources set `skip_null_values` to `false`, `--keep-null-values` writes every nullable property as `note?: string | null`:

```bash
npx apiplatform-fetch-builder generate https://api.example.com/api src --keep-null-values
```

The documentation does not say which resources have that setting, so every nullable property is then written as null or left out, and the first line of the file records the option.

A documentation behind authentication is read with `--header`, which can be repeated:

```bash
npx apiplatform-fetch-builder generate https://api.example.com/api src --header "Authorization: Bearer <token>"
```

A user and a password in the URL, `https://user:password@api.example.com/api`, are sent as a basic authentication.

A local API served with a certificate of a local authority, such as the one of the Symfony CLI, is refused by Node unless it trusts that authority: start the command with `NODE_OPTIONS=--use-system-ca` (Node 22.15 or later) when the authority is installed in the system, or give `NODE_EXTRA_CA_CERTS` its certificate. The file mode avoids the question, with the two documents downloaded first from `/docs` (`Accept: application/vnd.openapi+json` and `Accept: application/ld+json`).

[examples/generated](./examples/generated) shows a generated file and its use.

## API reference

### `fetchBuilder(entrypoint, config?)`

| Parameter | Type | Description |
|-----------|------|-------------|
| `entrypoint` | `string` | Base URL of the API. Its path is prepended to every path that does not already start with it, so `/users` and the IRI `/api/users/1` both work with `https://api.example.com/api`. In a browser, a relative URL such as `/api` is resolved against the page at the first request, once for the fetcher and its clones; elsewhere its requests reject |
| `config.originAliases` | `string[]` | Other origins the API uses in its IRIs. A request to one of them is sent to the entrypoint instead |
| `config.headers` | `HeadersInit \| (() => HeadersInit \| Promise<HeadersInit>)` | Headers sent with every request (authentication, language…). A function is called before each request, and again after a 401 when `refreshAuth` is set. `withHeaders` and `fetch({ headers })` override them |
| `config.refreshAuth` | `(fetcher) => void \| Promise<void>` | Called on 401 — the request is then retried with fresh `headers`. It receives a fetcher for the same API that has neither the `headers` nor these hooks: call the refresh endpoint with it, never with the main fetcher, whose request would wait for the refresh it is part of. Concurrent 401 responses share a single call when they come from the same fetcher, from its clones or from fetchers built with the same `config` object; when one fetcher serves several identities, the requests are grouped by their `Authorization` and `Cookie` headers. A 401 received after these credentials changed is retried without a new call. If it rejects, the request is not retried and the reason is the `cause` of the `ApiError` |
| `config.onUnauthorized` | `() => void \| Promise<void>` | Called on a 401 that remains after the retry, immediately if there is no `refreshAuth`, or once for the requests of a refresh that the API refuses: `refreshAuth` rejects with a 4xx `ApiError` other than 408 and 429, which a hook doing its own requests reports with `throw new ApiError(401, body)`. A refresh that fails for another reason, such as a network error, does not call it |
| `config.*` | `RequestInit` | Any other `fetch` option (`credentials`, `cache`, `mode`, `redirect`…) applies to every request; `fetch(options)` overrides it. |

Returns a `Fetcher`: `{ get, post, patch, put, delete, clone }`.

### `clone(overrides?)`

Returns a new fetcher with the same `entrypoint` and config merged with `overrides`. An overridden key replaces the original one, except `headers`: the ones of the clone are added to the ones of the original and win on the same name.

```ts
const tenantApi = api.clone({ headers: { "X-Tenant": "acme" } });
```

---

### `get(url)`

| Method | Description |
|--------|-------------|
| `.fetch(options?)` | Performs the GET request |
| `.fetchRaw(options?)` | Same request, resolves with the native `Response` (file downloads) |
| `.withQuery(query)` | Adds pagination, sorting, filtering, property selection |
| `.withHeaders(headers)` | Merges custom headers (chainable, also available after `.withQuery()`) |

### `post(url)`, `patch(url)`, `put(url)`

| Method | Description |
|--------|-------------|
| `.fetch(body, options?)` | Performs the request with body. An operation that takes none is called without it, `api.post<Out>(url).fetch()`, and its options still come second: `fetch(undefined, { signal })` |
| `.fetchRaw(body, options?)` | Same request, resolves with the native `Response` |
| `.withBody(body)` | Pre-configures the body — returns a builder where `.fetch()` takes no body argument |
| `.withHeaders(headers)` | Merges custom headers (chainable after `.withBody()`) |

The body is sent as JSON. A `FormData`, `Blob`, `URLSearchParams`, binary buffer or `ReadableStream` is sent as it is. A stream cannot be sent twice: after a 401, the authentication is refreshed but the request is not retried and rejects with the 401. In a browser, prefer a `Blob` or a `File`: Chromium only sends a stream over HTTP/2, and Firefox and Safari do not send one at all.

### `delete(url)`

| Method | Description |
|--------|-------------|
| `.fetch(options?)` | Performs the DELETE request, resolves with `null` |
| `.fetchRaw(options?)` | Same request, resolves with the native `Response` |
| `.withHeaders(headers)` | Merges custom headers |

### `AbortSignal`

All `.fetch()` methods accept a standard `RequestInit` `signal` option, and so do the methods of a service:

```ts
const controller = new AbortController();
const pending = api.get<User>("/users/1").fetch({ signal: controller.signal });
const listed = userService.getAll({ signal: controller.signal });
controller.abort(); // `pending` and `listed` reject with an AbortError
```

---

### `QueryOptions`

| Field | Type | Description |
|-------|------|-------------|
| `pagination` | `boolean` | Enables or disables pagination. Ignored unless the API allows it (`pagination_client_enabled`); a resource with `strictQueryParameterValidation` answers 400 instead |
| `pageIndex` | `number` | 0-based page index |
| `pageSize` | `number` | Items per page. Ignored unless the API allows it (`pagination_client_items_per_page`); a resource with `strictQueryParameterValidation` answers 400 instead |
| `sortBy` | `QuerySort[]`: `{ id: SortPath, desc: boolean }` | Sort fields (type-safe), sent as `order[name]=asc` or `desc` |
| `filters` | `QueryFilter[]`: `{ id: PropertyPath \| string, value: ... }`, or an object | Filters: property paths are suggested, any other filter name (`exists`, a custom one) is accepted, made of letters, digits, `_`, `.` and `-` after one or two `!` at most. An object holds one property per filter, `{ status: "active", exists: { email: true } }`, and its `null` and `undefined` properties are left out. On a service that checks its filters, an object typed with any name, such as a `Record<string, string>`, still passes: TypeScript takes it for any set of optional properties. An array is sent as one `name[]` parameter per value, so an empty array does not filter. A record is sent as one `name[key]` parameter per entry, and an entry can be an array or a record in turn: `{ team: ["/teams/1"] }` under `owner` is sent as `owner[team][]`. A date goes in a record, as the date filter of API Platform expects: `{ after: date }`, `{ before: date }`; it is sent as an ISO string, and an entry that is `null` or `undefined` is left out |
| `properties` | `SelectionPath[]` | Partial response selection. Ignored by a resource that does not declare the property filter; a resource with `strictQueryParameterValidation` answers 400 instead |

Only the options that are set are sent; the API defaults apply to the others.

`QueryFilters`, `QueryFilter`, `QuerySort` and `QueryFilterValue` name the object of `filters`, one of its entries, an entry of `sortBy` and the value of a filter, for the code that builds them apart from the call. `QueryFilters<UserFilters>`, `QueryFilter<UserFilters>[]` and `QuerySort<UserSort>[]` are what a service declared with the [generated](#generating-the-models) `UserFilters` and `UserSort` takes, and `QueryFilters` or `QueryFilter[]` hold any name, for a service or a request that takes any. An object suits filters written by hand, a list of entries the state of a table. A sort is always checked, against those names or against the paths of the model, `QuerySort<SortPath<Collection<User, UserIri>>>`: one built from a free string, the state of a table for instance, has to be narrowed to them first.

Type a collection with `Collection<T, I>`, or with `PartialCollection<T, I>` when the resource uses partial pagination, which has no `totalItems`. With `entityServiceBuilder`, the type argument describes the resource, its `iri` and its `model` first, then what it needs among `pagination`, `output`, `body`, `collection`, `filters`, `sortBy` and `children`: `pagination: "partial"` types `getAll()` as a `PartialCollection`, `output: false` types `create`, `update`, `replace` and `upsert` as resolving with `null`, for a resource whose writes return no content, and `collection: UserList` types the members of `getAll()` and `getAllPages()` with a model of their own, for a collection the API serializes with other groups than an item: `properties` then takes the paths of that model, while `sortBy` and `filters` take the ones of the item too. `filters: UserFilters` and `sortBy: UserSort` restrict `filters` and `sortBy` to the names of those two types, which the [`generate` command](#generating-the-models) writes: `{}` and `never` stand for a collection that takes no filter and no sorting. A key outside this list is ignored: a misspelt `filter` leaves the filters open. Without a type argument, a service takes any body, any filter and any segment in `sub`, and resolves with plain resources: its type is `EntityService<AnyResource>`.

```ts
const logs = entityServiceBuilder<{ iri: LogIri; model: Log; pagination: "partial" }>(api, "/logs");
const users = entityServiceBuilder<{ iri: UserIri; model: User; collection: UserList }>(api, "/users");
```

`properties` narrows the type of the response, whether it is typed as an `Item`, a `Collection`, a plain object or an array of them. A selected property stays optional or `readonly` as the model declares it, and the way a relation is declared tells how the API serializes it:

| Declaration | Meaning | Type a service reads without `properties` | Type once selected |
|-------------|---------|--------------------------------------------|--------------------|
| `company: CompanyIri` | Always an IRI | `CompanyIri` | `CompanyIri` |
| `company: Company` | Always embedded, by the serialization groups of the API | `Company` | `Company` with `company`, the selected properties with `company.name` |
| `company: Company \| CompanyIri` | An IRI, embedded only when one of its properties is selected | `CompanyIri` | `CompanyIri` with `company`, the embedded item with `company.name` |

`Item<T, I>` is a resource read on its own, with its `@context`; an embedded relation has none, and `Embedded<T, I>` declares it that way. Their `@type` is a string, or an array of them for a resource declared with several types. A relation that leads back to a resource already being read, such as `company.employees` when it contains the user that was requested, comes as its IRI: it is typed as the embedded item or the IRI, when the response is typed as an `Item` or a `Collection`. Two cases are not covered by the types: a resource that refers to itself, such as a user who is their own manager, also comes as its IRI, and relations that serialization groups embed in both directions come as IRIs even without `properties`.

A route that serializes a resource in another way is typed with its own model. Without `properties`, a service types a relation declared as `Company | CompanyIri` as the IRI the API returns, so `companies.get(user.company)` needs no check: this holds for everything a service resolves with, its writes included, at the first level of the model. `fetchBuilder` resolves with the type it was given: `Read<User>` is the model read that way, for `api.get<Item<Read<User>, UserIri>>("/users/1")`; with `properties`, give it the model itself. A property whose value is `null` is left out by default, see [Model of a resource](#model-of-a-resource); a nested object left with no property is written as an empty array.

`PropertyPath<T>` lists the paths of a model down to four segments, which `properties` and `sortBy` suggest and check. Both also take a longer path, such as `company.address.country.region.name`, when its first segment holds an object or a relation; `SelectionPath<T>` is the type of all the paths they take. A longer path narrows the response like any other, but its segments are not checked one by one. One that does not exist selects nothing: the object it was looked for in comes without the property, and a relation with its `@id` and `@type` only, as the API then sends it. A segment that is not a literal, such as a name put in a template string, is typed the same way outside a record, whatever the API sends for it.

---

### `entityServiceBuilder` methods

| Method | Description |
|--------|-------------|
| `create(body, options?)` | POST — creates a new resource. The body is sent without the JSON-LD keys and with its embedded resources as IRIs; an `id` is kept, for identifiers generated by the client, unless it is the one of the `@id` the body carries, as in a copied item |
| `get(idOrIri, query?)` | GET — fetches a single resource |
| `getAll(query?)` | GET — fetches the collection (one page). `from` reads it on another route |
| `getAllPages(onProgress?)` | GET — fetches all pages, concatenates members. Follows the `next` link of each page, so page, partial and cursor pagination all work. `onProgress` can return `false` to stop early, before any item is read when it does so on page 0. Pages of 100 items are requested unless `pageSize` is given; a resource that refuses the parameter is read with its own page size |
| `getAllPages(query, onProgress?)` | Same with filters/sorting/pageSize, and with `from` |
| `update(idOrIri, body, options?)` or `update(bodyWithId)` | PATCH — the body is sent without `id` and the JSON-LD keys (`@id`, `@type`, `@context`), and with its embedded resources as IRIs. The body follows the [model of the resource](#model-of-a-resource): every property is optional, a relation is its IRI, and naming a `readonly` property is a compile error |
| `replace(idOrIri, body, options?)` or `replace(bodyWithId)` | PUT — same rule for the body, except that every property that is not nullable is required, since a standard `PUT` resets what is left out. API Platform 4 and later do not expose `PUT` by default: the resource has to declare the operation |
| `upsert(body, options?)` | POST if there is no id (absent, `null` or empty, or an `@id` the API generated without an `id`), PATCH if `@id` or `id` is present |
| `delete(idOrIri, options?)` | DELETE |
| `sub(idOrIri, segment)` | Service of a resource read under an item of this one: `companies.sub(1, "users")` works on `/companies/1/users`. The resource type lists them under `children` |

An identifier is URL-encoded into the path of the resource; an IRI is requested as it is.

A resource is often read on more than one route. `sub` suits a collection under an item, which the generated file lists in `children`; `from` suits any other route that returns the resource with the same model and the same parameters, such as `/me/colleagues`; a route that has types of its own and is under no item, such as `/admin/users`, has a service built on its path.

`getAll` and `getAllPages` read the path of the service, unless `from` gives them another one. The response is typed like the collection of the service, with the same `properties`, `sortBy` and `filters`, so `from` suits a route that returns the same model and takes the same parameters.

```ts
const colleagues = await userService.getAll({ from: "/me/colleagues", properties: ["name"] });
const everyColleague = await userService.getAllPages({ from: "/me/colleagues" });
```

A resource that declares what is read under its items gives their services itself, typed by the resource type of each one, with its own model, filters and sorting. `sub` takes the identifier or the IRI of the item, and a segment that `children` lists:

```ts
type CompanyResource = { iri: CompanyIri; model: Company; children: { users: UserResource } };
const companies = entityServiceBuilder<CompanyResource>(api, "/companies");

const employees = await companies.sub(company["@id"], "users").getAll({ properties: ["name"] });
await companies.sub(1, "users").create({ name: "Alice", email: "alice@example.com" });
```

A service returned by `sub`, like one built on the path of a route such as `/admin/users`, lists and creates there. Its `get(id)`, `update(id, body)` and `delete(id)` build their path under it too: where the API has no such route, an item is reached by its IRI, or through the service of its resource, which also takes the body and returns the answer of the item routes. A child typed by the type of its resource, `users: UserResource` here, is a service of that resource like any other, so it also takes the segments that type lists, whether the API has those routes under it or not.

```ts
const admins = entityServiceBuilder<{ iri: UserIri; model: AdminUser }>(api, "/admin/users");
```

The methods take the options of `fetch()`, such as `signal` and `headers`. A read takes them next to its query, `getAll({ pageSize: 20, signal })`, and `getAllPages` sends them with every page; a write and `delete` take them as their last argument, `update(1, body, { signal })`. `update(bodyWithId)` and `replace(bodyWithId)` take none: `upsert(bodyWithId, options)` sends the same `PATCH` with options, and a `PUT` takes them with its id.

## Recipes

### Typing a custom search endpoint

`withQuery` narrows the response of a `GET`. For an endpoint that takes `properties` another way, such as a `POST /search` reading them from the body, `SelectionPath` and `PropertyValue` give the same narrowing:

```ts
import type { PropertyValue, SelectionPath } from "apiplatform-fetch-builder";

const search =
  <Out extends object>(url: string) =>
  <P extends SelectionPath<Out>[]>(body: { properties: P }) =>
    api.post<PropertyValue<Out, P[number]>, { properties: P }>(url).fetch(body);

const users = await search<Collection<User>>("/users/search")({
  properties: ["name"],
});

users.member[0].name; // string
users.member[0].email; // compile error: not selected
```

### Naming a selected resource

A component that receives a resource read with `properties` needs a name for its type. `Selected` gives the resource reduced to some of its properties, as a collection or a relation carries it, without `@context`: the same resource read on its own fits it too.

```ts
import type { Selected } from "apiplatform-fetch-builder";

type UserLabel = Selected<User, UserIri, "name" | "company.name">;

const labelOf = (user: UserLabel) => `${user.name} (${user.company.name})`;

const page = await userService.getAll({ properties: ["name", "company.name"] });
page.member.map(labelOf);
labelOf(await userService.get(1, { properties: ["name", "email", "company.name"] }));
```

### Wrapping a service in generic code

A function that takes any service is generic over its resource type. Inside it, the bodies deduced from the model are not resolved yet, so a `WriteBody<T>` cannot be passed to `update`, `replace` or `upsert`. Take the parameters from the type of the service instead:

```ts
import type { EntityResource, EntityService, IriId } from "apiplatform-fetch-builder";

const patch = <R extends EntityResource>(
  service: EntityService<R>,
  id: IriId<R["iri"]>,
  body: Parameters<EntityService<R>["update"]>[1],
): ReturnType<EntityService<R>["update"]> => service.update(id, body);

await patch(userService, 1, { name: "Bob" });
```

The same goes for a query: the filters and the sorting of the service are not known there, so a filter named inside the function does not compile. Take them from the type of the service, and each caller is checked against the names of the service it gives. A list hook or a table helper takes these two and builds the rest of the query itself:

```ts
const listPage = <R extends EntityResource>(
  service: EntityService<R>,
  { filters, sortBy }: Pick<NonNullable<Parameters<EntityService<R>["getAll"]>[0]>, "filters" | "sortBy">,
  pageIndex: number,
) => service.getAll({ filters, sortBy, pageIndex, pageSize: 20 });

await listPage(userService, { filters: { name: "Bob" }, sortBy: [{ id: "name", desc: false }] }, 0);
```

A selection is not passed that way: the response of such a function is typed without it. The function below is generic over the selection instead.

What a service reads is not `Item<T, I>` there either, since its relations are read as their IRIs. Leave the return type to be inferred, or name it with `Read<T>`, the model as it is read without a selection, in `Item<Read<T>, I>` and `Collection<Read<T>, I>`:

```ts
import type { Item, Read } from "apiplatform-fetch-builder";

const load = <R extends EntityResource>(
  service: EntityService<R>,
  id: IriId<R["iri"]>,
): Promise<Item<Read<R["model"]>, R["iri"]>> => service.get(id);
```

A function can be generic over the selection too, to add the properties of its caller to its own:

```ts
import type { Collection, SelectionPath } from "apiplatform-fetch-builder";

const listUsers = <P extends SelectionPath<Collection<User, UserIri>>[]>(
  ...properties: P
) => userService.getAll({ properties: ["name", ...properties] });

const users = await listUsers("company.name");
users.member[0].company.name; // string
users.member[0].email; // compile error: not selected
```

Return the response as it is: its type is settled where the function is called. Inside the function the selection is not known yet, and TypeScript reads the response there as the whole model or the selection. What is read from it at that point, its `member` for instance, keeps that wider type for the callers, who can then no longer read a selected relation. The narrowing also follows the paths as literals: an array typed `PropertyPath<Collection<User, UserIri>>[]`, built at runtime, is read as if every path was selected.

## Contributing

Bugs and ideas go to the [issue tracker](https://github.com/leo7418/apiplatform-fetch-builder/issues). To work on the library, use pnpm and Node.js 22.6 or later, since the tests run the TypeScript files directly:

```bash
pnpm install
pnpm lint   # type check, build, examples, ESLint
pnpm test
```

`pnpm test:compiled` runs the same tests compiled to JavaScript, which is what CI does on Node.js 18, 20, 22 and 24. `pnpm test:integration` runs the integration tests against the API Platform application of [integration/](./integration), which CI does for API Platform 3.4, 4.4 and 5.0. It needs PHP 8.4 or later and Composer. Given a version, it installs that version first, from its lock file:

```bash
pnpm test:integration 5.0   # or 3.4, 4.4; without a version, the one already installed
```

## License

[MIT](./LICENSE)
