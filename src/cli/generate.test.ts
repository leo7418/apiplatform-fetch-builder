import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { generate } from "./generate.ts";
import { type OpenApiDocument } from "./openapi.ts";

const generateTypes = (...args: Parameters<typeof generate>) =>
	generate(...args).text;

const reference = (name: string) => ({ $ref: `#/components/schemas/${name}` });

const content = (name: string) => ({
	content: { "application/ld+json": { schema: reference(name) } },
});

const item = (name: string) => ({
	get: { responses: { "200": content(name) } },
});

const listed = (name: string) => ({
	get: {
		responses: {
			"200": {
				content: {
					"application/ld+json": {
						schema: {
							type: "object",
							properties: { member: { type: "array", items: reference(name) } },
						},
					},
				},
			},
		},
	},
});

const iri = { type: "string", format: "iri-reference" };

const listOf = (items: object) => ({ type: "array", items });

const taking = (schema: object, format = "application/ld+json") => ({
	requestBody: { content: { [format]: { schema } } },
});

const openApi: OpenApiDocument = {
	paths: {
		"/api/articles": {
			get: { parameters: [{ name: "page" }, { name: "properties[]" }] },
			post: { requestBody: content("Article-article.write") },
		},
		"/api/articles/{id}": item("Article.jsonld-article.read"),
		"/api/authors/{id}": item("Author.jsonld"),
		"/api/authors/{id}/articles/{article}": item("Article.jsonld-article.read"),
		"/api/authors/{id}/notes/{note}": item("Note.jsonld"),
		"/api/books": {
			get: { parameters: [{ name: "properties[]" }] },
			post: { requestBody: content("Book.jsonld") },
		},
		"/api/books/{isbn}": item("Book.jsonld"),
		"/api/health": { get: { responses: { "200": {} } } },
		"/api/logs": {
			get: {
				responses: {
					"200": {
						content: {
							"application/ld+json": {
								schema: {
									allOf: [
										reference("HydraCollectionBaseSchema"),
										{
											type: "object",
											properties: {
												member: {
													type: "array",
													items: reference("Log.jsonld"),
												},
											},
										},
									],
								},
							},
						},
					},
				},
			},
		},
	},
	components: {
		schemas: {
			HydraItemBaseSchema: {
				type: "object",
				properties: { "@id": { type: "string" }, "@type": { type: "string" } },
			},
			"Article.jsonld-article.read": {
				allOf: [
					reference("HydraItemBaseSchema"),
					{
						type: "object",
						properties: {
							id: { readOnly: true, type: "integer" },
							title: { type: "string" },
							status: { type: "string", enum: ["draft", "published"] },
							publishedAt: { type: ["string", "null"], format: "date-time" },
							subtitle: { type: "string", nullable: true },
							tags: { type: "array", items: { type: "string" } },
							seo: reference("Seo.jsonld-article.read"),
							author: {
								anyOf: [
									reference("Author.jsonld-article.read"),
									{ type: "null" },
								],
							},
							company: { ...iri, type: ["string", "null"] },
							reviewers: { type: "array", items: iri },
							slug: { type: "string" },
						},
					},
				],
			},
			"Article-article.write": {
				type: "object",
				properties: {
					title: { type: "string" },
					status: { type: "string" },
					publishedAt: { type: "string" },
					subtitle: { type: "string" },
					tags: { type: "array" },
					seo: reference("Seo.jsonld-article.read"),
					author: iri,
					company: iri,
					reviewers: { type: "array", items: iri },
					plainSecret: { type: ["string", "null"] },
				},
			},
			"Author.jsonld-article.read": {
				allOf: [
					reference("HydraItemBaseSchema"),
					{ type: "object", properties: { name: { type: "string" } } },
				],
			},
			"Author.jsonld": {
				type: "object",
				properties: {
					"@id": { type: "string" },
					id: { readOnly: true, type: "integer" },
					name: { type: "string" },
					biography: { type: "string" },
				},
			},
			"Seo.jsonld-article.read": {
				type: "object",
				properties: {
					description: { type: ["string", "null"] },
					keywords: { type: "array", items: {} },
				},
			},
			"Book.jsonld": {
				type: "object",
				properties: {
					isbn: { type: "string" },
					title: { type: "string" },
					author: iri,
				},
			},
			"Note.jsonld": {
				type: "object",
				properties: { text: { type: "string" }, author: iri },
			},
			"Log.jsonld": {
				type: "object",
				properties: {
					id: { readOnly: true, type: "integer" },
					message: { type: "string" },
					author: reference("Author.jsonld"),
					readers: {
						type: "array",
						items: reference("Author.jsonld-article.read"),
					},
				},
			},
		},
	},
};

const hydraDocument = {
	supportedClass: [
		{
			"@id": "#Article",
			title: "Article",
			supportedProperty: [
				{ title: "title", property: { range: "xsd:string" } },
				{ title: "company", property: { "@type": "Link", range: "#Company" } },
				{ title: "reviewers", property: { "@type": "Link", range: "#Author" } },
			],
		},
		{ "@id": "#Author", title: "Author", supportedProperty: [] },
		{
			"@id": "#Book",
			title: "Book",
			supportedProperty: [{ title: "author", property: { range: "#Author" } }],
		},
		{
			"@id": "#Note",
			title: "Note",
			supportedProperty: [{ title: "author", property: { range: "#Author" } }],
		},
		{ "@id": "#Company", title: "Company", supportedProperty: [] },
	],
};

const EXPECTED = `// Generated by apiplatform-fetch-builder. Do not edit.

import type { AnyIri, Embedded, Iri, WriteBody } from "apiplatform-fetch-builder";

export type ArticleIri =
	| Iri<"api/articles">
	| Iri<\`api/authors/\${string}/articles\`, string | number>;
export type Article = {
	readonly id: number;
	title: string;
	status: "draft" | "published";
	publishedAt?: string;
	subtitle?: string;
	tags: string[];
	seo: {
		description?: string;
		keywords: unknown[];
	};
	author?: Embedded<{ name: string }, AuthorIri>;
	company?: AnyIri;
	reviewers: AuthorIri[];
	readonly slug: string;
};
export type ArticleBody = WriteBody<Article> & {
	plainSecret?: string | null;
};
// As a service: entityServiceBuilder<ArticleResource>(api, "/api/articles")
export type ArticleResource = {
	iri: ArticleIri;
	model: Article;
	body: ArticleBody;
};

export type AuthorIri = Iri<"api/authors">;
export type Author = {
	readonly id: number;
	readonly name: string;
	readonly biography: string;
};
// As a service: entityServiceBuilder<AuthorResource>(api, "/api/authors")
export type AuthorResource = {
	iri: AuthorIri;
	model: Author;
};

export type BookIri = Iri<"api/books", string>;
export type Book = {
	isbn: string;
	title: string;
	author: Author | AuthorIri;
};
// As a service: entityServiceBuilder<BookResource>(api, "/api/books")
export type BookResource = {
	iri: BookIri;
	model: Book;
};

export type LogIri = Iri<string, string | number>;
export type Log = {
	readonly id: number;
	readonly message: string;
	readonly author: Embedded<
		{
			readonly id: number;
			name: string;
			biography: string;
		},
		AuthorIri
	>;
	readonly readers: (Embedded<{ name: string }, AuthorIri>)[];
};
export type LogFilters = {};
export type LogSort = never;
// As a service: entityServiceBuilder<LogResource>(api, "/api/logs")
export type LogResource = {
	iri: LogIri;
	model: Log;
	filters: LogFilters;
	sortBy: LogSort;
};

export type NoteIri = Iri<\`api/authors/\${string}/notes\`, string | number>;
export type Note = {
	readonly text: string;
	readonly author: AuthorIri;
};
// As a service: entityServiceBuilder<NoteResource>(api, \`/api/authors/\${id}/notes\`)
export type NoteResource = {
	iri: NoteIri;
	model: Note;
};
`;

describe("generateTypes", () => {
	test("should write the IRI type and the model of every resource", () => {
		assert.equal(generateTypes(openApi, hydraDocument), EXPECTED);
	});

	test("should type a relation as any IRI without the Hydra documentation", () => {
		const generated = generateTypes(openApi);

		assert.match(generated, /\treviewers: AnyIri\[\];/);
		assert.doesNotMatch(generated, /AuthorIri\[\]/);
	});

	test("should find the target of a relation to a class the Hydra documentation lists twice", () => {
		const twice = {
			supportedClass: [
				...hydraDocument.supportedClass,
				{ "@id": "#Author", title: "Author", supportedProperty: [] },
			],
		};

		assert.match(generateTypes(openApi, twice), /\treviewers: AuthorIri\[\];/);
	});

	test("should type a relation as its resource too when a selection embeds it, through the resource that holds it when it has no collection", () => {
		const parameters = [{ name: "properties[]" }];
		const holding = (properties: Record<string, object>) => ({
			type: "object",
			properties: { name: { type: "string" }, ...properties },
		});
		const holds = (title: string, relations: Record<string, string>) => ({
			"@id": `#${title}`,
			title,
			supportedProperty: Object.entries(relations).map(([name, target]) => ({
				title: name,
				property: { range: `#${target}` },
			})),
		});
		const documented: OpenApiDocument = {
			paths: {
				"/orders": { get: { ...listed("Order.jsonld").get, parameters } },
				"/orders/{id}": item("Order.jsonld"),
				"/orders/{orderId}/parcels": {
					get: { ...listed("Parcel.jsonld").get, parameters },
				},
				"/parcels/{id}": item("Parcel.jsonld"),
				"/receipts/{id}": {
					get: { ...item("Receipt.jsonld").get, parameters },
				},
				"/payments/{id}": item("Payment.jsonld"),
				"/refunds/{id}": item("Refund.jsonld"),
				"/coupons/{id}": item("Coupon.jsonld-coupon.read"),
				"/drafts/{id}": item("Draft.jsonld"),
				"/customers": listed("Customer.jsonld"),
				"/customers/{id}": item("Customer.jsonld"),
			},
			components: {
				schemas: {
					"Order.jsonld": holding({
						payment: iri,
						coupon: iri,
						customer: iri,
					}),
					"Parcel.jsonld": holding({ order: iri }),
					"Receipt.jsonld": holding({ order: iri }),
					"Payment.jsonld": holding({ refunds: listOf(iri) }),
					"Refund.jsonld": holding({ customer: iri }),
					"Coupon.jsonld-coupon.read": holding({ customer: iri }),
					"Draft.jsonld": holding({ order: iri }),
					"Customer.jsonld": holding({ orders: listOf(iri) }),
				},
			},
		};
		const hydra = {
			supportedClass: [
				holds("Order", {
					payment: "Payment",
					coupon: "Coupon",
					customer: "Customer",
				}),
				holds("Parcel", { order: "Order" }),
				holds("Receipt", { order: "Order" }),
				holds("Payment", { refunds: "Refund" }),
				holds("Refund", { customer: "Customer" }),
				holds("Coupon", { customer: "Customer" }),
				holds("Draft", { order: "Order" }),
				holds("Customer", { orders: "Order" }),
			],
		};
		const generated = generateTypes(documented, hydra);
		const relationsOf = (name: string) =>
			[
				...(generated
					.split(`export type ${name} = {\n`)[1]
					?.split("\n};")[0]
					.matchAll(/readonly (?!name)(.+);/g) ?? []),
			].map(([, property]) => property);

		assert.deepEqual(relationsOf("Order"), [
			"payment: Payment | PaymentIri",
			"coupon: Coupon | CouponIri",
			"customer: Customer | CustomerIri",
		]);
		assert.deepEqual(relationsOf("Parcel"), ["order: Order | OrderIri"]);
		assert.deepEqual(relationsOf("Receipt"), ["order: Order | OrderIri"]);
		assert.deepEqual(relationsOf("Payment"), [
			"refunds: (Refund | RefundIri)[]",
		]);
		assert.deepEqual(relationsOf("Refund"), [
			"customer: Customer | CustomerIri",
		]);
		assert.deepEqual(relationsOf("Coupon"), ["customer: CustomerIri"]);
		assert.deepEqual(relationsOf("Draft"), ["order: OrderIri"]);
		assert.deepEqual(relationsOf("Customer"), ["orders: OrderIri[]"]);
	});

	test("should read the prefixed keys of an older Hydra documentation", () => {
		const prefixed = {
			"hydra:supportedClass": [
				{
					"@id": "#Article",
					"hydra:title": "Article",
					"hydra:supportedProperty": [
						{
							"hydra:title": "reviewers",
							"hydra:property": { "rdfs:range": "#Author" },
						},
					],
				},
				{ "@id": "#Author", "hydra:title": "Author" },
			],
		};

		assert.match(
			generateTypes(openApi, prefixed),
			/\treviewers: AuthorIri\[\];/,
		);
	});

	test("should find a resource that only has a collection in the older format", () => {
		const listed: OpenApiDocument = {
			paths: {
				"/events": {
					get: {
						responses: {
							"200": {
								content: {
									"application/ld+json": {
										schema: {
											type: "object",
											properties: {
												"hydra:member": {
													type: "array",
													items: reference("Event.jsonld"),
												},
											},
										},
									},
								},
							},
						},
					},
				},
			},
			components: {
				schemas: {
					"Event.jsonld": {
						type: "object",
						properties: { name: { type: "string" } },
					},
				},
			},
		};

		assert.match(
			generateTypes(listed),
			/export type EventIri = Iri<string, string \| number>;\nexport type Event = \{\n\treadonly name: string;\n\};/,
		);
	});

	test("should write a nullable property as null or left out on request", () => {
		const generated = generateTypes(openApi, hydraDocument, true);

		assert.match(generated, /^\/\/ Generated .+ with --keep-null-values\. /);
		assert.match(generated, /\tpublishedAt\?: string \| null;/);
		assert.match(generated, /\t\tdescription\?: string \| null;/);
		assert.match(
			generated,
			/\tauthor\?: Embedded<\{ name: string \}, AuthorIri> \| null;/,
		);
		assert.match(generated, /\tplainSecret\?: string \| null;/);
	});

	test("should keep its own types apart from the resources of the same name", () => {
		const secret = { writeOnly: true, type: "string" };
		const named: OpenApiDocument = {
			paths: {
				"/iris": { post: { requestBody: content("Iri.jsonld") } },
				"/iris/{id}": item("Iri.jsonld"),
				"/embeddeds/{id}": item("Embedded.jsonld"),
				"/messages": { post: { requestBody: content("Message.jsonld") } },
				"/messages/{id}": item("Message.jsonld"),
				"/message_bodies/{id}": item("MessageBody.jsonld"),
			},
			components: {
				schemas: {
					"Iri.jsonld": {
						type: "object",
						properties: { embedded: reference("Embedded.jsonld"), secret },
					},
					"Embedded.jsonld": {
						type: "object",
						properties: { name: { type: "string" } },
					},
					"Message.jsonld": {
						type: "object",
						properties: { text: { type: "string" }, secret },
					},
					"MessageBody.jsonld": {
						type: "object",
						properties: { text: { type: "string" } },
					},
				},
			},
		};
		const generated = generateTypes(named);

		assert.match(
			generated,
			/import type \{ Embedded as ApiEmbedded, Iri as ApiIri, WriteBody \} from/,
		);
		assert.match(generated, /export type IriIri = ApiIri<"iris", /);
		assert.match(
			generated,
			/\tembedded: ApiEmbedded<\{ name: string \}, EmbeddedIri>;/,
		);
		assert.match(generated, /export type IriBody = WriteBody<Iri> & \{/);
		assert.match(
			generated,
			/export type MessageWriteBody = WriteBody<Message> & \{/,
		);
		assert.match(generated, /export type MessageBody = \{/);
	});

	test("should write a model for each other serialization of a resource", () => {
		const id = { readOnly: true, type: "integer" };
		const title = { type: "string" };
		const serialized: OpenApiDocument = {
			paths: {
				"/blog_posts": {
					...listed("BlogPost.jsonld-blog_post.list"),
					post: {
						requestBody: content("BlogPost.jsonld-blog_post.write"),
						responses: {
							"201": content(
								"BlogPost.jsonld-blog_post.read_validation.Default",
							),
						},
					},
				},
				"/blog_posts/{id}": item("BlogPost.jsonld-blog_post.read"),
				"/me/blog_posts": listed("BlogPost.jsonld-blogPost.list_mine"),
				"/admin/blog_posts": listed("BlogPost.jsonld-admin.read"),
				"/drafts": listed("BlogPost.jsonld"),
			},
			components: {
				schemas: {
					"BlogPost.jsonld-blog_post.read": {
						type: "object",
						properties: { id, title, body: title },
					},
					"BlogPost.jsonld-blog_post.read_validation.Default": {
						type: "object",
						properties: { "@id": title, id, title, body: title },
					},
					"BlogPost.jsonld-blog_post.write": {
						type: "object",
						properties: { title, body: title },
					},
					"BlogPost.jsonld-blog_post.list": {
						type: "object",
						properties: { id, title },
					},
					"BlogPost.jsonld-blogPost.list_mine": {
						type: "object",
						properties: { id, title },
					},
					"BlogPost.jsonld-admin.read": {
						type: "object",
						properties: { id, title, views: { type: "integer" } },
					},
					"BlogPost.jsonld": {
						type: "object",
						properties: { id, title, secret: { type: ["string", "null"] } },
					},
				},
			},
		};

		assert.match(
			generateTypes(serialized, undefined, true),
			/export type BlogPostDrafts = \{\n\treadonly id: number;\n\treadonly title: string;\n\treadonly secret\?: string \| null;\n\};/,
		);
		assert.equal(
			generateTypes(serialized),
			`// Generated by apiplatform-fetch-builder. Do not edit.

import type { Iri } from "apiplatform-fetch-builder";

export type BlogPostIri = Iri<"blog_posts">;
export type BlogPost = {
	readonly id: number;
	title: string;
	body: string;
};
/** Returned by GET /admin/blog_posts. */
export type AdminBlogPost = {
	readonly id: number;
	readonly title: string;
	readonly views: number;
};
/** Returned by GET /drafts. */
export type BlogPostDrafts = {
	readonly id: number;
	readonly title: string;
	readonly secret?: string;
};
/** Returned by GET /blog_posts. */
export type BlogPostList = {
	readonly id: number;
	title: string;
};
/** Returned by GET /me/blog_posts. */
export type MeBlogPost = BlogPostList;
/** Filters of GET /blog_posts, GET /admin/blog_posts, GET /drafts, GET /me/blog_posts. */
export type BlogPostFilters = {};
/** Sorting of GET /blog_posts, GET /admin/blog_posts, GET /drafts, GET /me/blog_posts. */
export type BlogPostSort = never;
// As a service: entityServiceBuilder<BlogPostResource>(api, "/blog_posts")
export type BlogPostResource = {
	iri: BlogPostIri;
	model: BlogPost;
	collection: BlogPostList;
	filters: BlogPostFilters;
	sortBy: BlogPostSort;
};
// As a service: entityServiceBuilder<AdminBlogPostResource>(api, "/admin/blog_posts")
export type AdminBlogPostResource = {
	iri: BlogPostIri;
	model: BlogPost;
	collection: AdminBlogPost;
	filters: BlogPostFilters;
	sortBy: BlogPostSort;
};
// As a service: entityServiceBuilder<BlogPostDraftsResource>(api, "/drafts")
export type BlogPostDraftsResource = {
	iri: BlogPostIri;
	model: BlogPost;
	collection: BlogPostDrafts;
	filters: BlogPostFilters;
	sortBy: BlogPostSort;
};
// As a service: entityServiceBuilder<MeBlogPostResource>(api, "/me/blog_posts")
export type MeBlogPostResource = {
	iri: BlogPostIri;
	model: BlogPost;
	collection: MeBlogPost;
	filters: BlogPostFilters;
	sortBy: BlogPostSort;
};
`,
		);
	});

	test("should name another serialization of the own routes after what returns it, and after its groups when that name is taken", () => {
		const named = (resource: string, schema: string, route: object) =>
			generateTypes({
				paths: {
					"/things": route,
					"/things/{id}": item(`${resource}.jsonld`),
					"/user_createds/{id}": item("UserCreated.jsonld"),
				},
				components: {
					schemas: {
						[`${resource}.jsonld`]: {
							type: "object",
							properties: { name: { type: "string" } },
						},
						"UserCreated.jsonld": {
							type: "object",
							properties: { at: { type: "string" } },
						},
						[schema]: { type: "object", properties: {} },
					},
				},
			}).match(/export type (\w+) = \{\};/)?.[1];
		const posted = (schema: string) => ({
			post: { responses: { "201": content(schema) } },
		});
		const groups = [
			"User.jsonld-users.list",
			"User.jsonld-user.list_user.list.company",
			"User.jsonld-item.get_validation.Default_create",
			"User.jsonld-user",
		];

		assert.deepEqual(
			[
				named(
					"Product",
					"Product.jsonld-item.get",
					listed("Product.jsonld-item.get"),
				),
				named(
					"BlogPost",
					"BlogPost.jsonld-post.read_post.made",
					posted("BlogPost.jsonld-post.read_post.made"),
				),
				named("Thing", "Thing.jsonld-thing.saved", {
					put: { responses: { "200": content("Thing.jsonld-thing.saved") } },
				}),
				...groups.map((schema) => named("User", schema, posted(schema))),
			],
			[
				"ProductList",
				"BlogPostCreated",
				"ThingUpdated",
				"UserList",
				"UserListCompany",
				"UserItemGet",
				"UserUser",
			],
		);
	});

	test("should take the shortest item route of a resource as its model, all its item routes as its IRI, and the writes of each route for the model it returns", () => {
		const id = { readOnly: true, type: "integer" };
		const name = { type: "string" };
		const cost = { type: "number" };
		const routed: OpenApiDocument = {
			paths: {
				"/admin/products": listed("Product.jsonld-admin.read"),
				"/admin/products/{id}": {
					...item("Product.jsonld-admin.read"),
					patch: { requestBody: content("Product.jsonld-admin.write") },
				},
				"/products/{id}": item("Product.jsonld-product.read"),
			},
			components: {
				schemas: {
					"Product.jsonld-product.read": {
						type: "object",
						properties: { id, name },
					},
					"Product.jsonld-admin.read": {
						type: "object",
						properties: { id, name, cost },
					},
					"Product.jsonld-admin.write": {
						type: "object",
						properties: { name, cost },
					},
				},
			},
		};

		assert.equal(
			generateTypes(routed),
			`// Generated by apiplatform-fetch-builder. Do not edit.

import type { Iri } from "apiplatform-fetch-builder";

export type ProductIri = Iri<"products"> | Iri<"admin/products">;
export type Product = {
	readonly id: number;
	readonly name: string;
};
/** Returned by GET /admin/products, GET /admin/products/{id}. */
export type AdminProduct = {
	readonly id: number;
	name: string;
	cost: number;
};
/** Filters of GET /admin/products. */
export type ProductFilters = {};
/** Sorting of GET /admin/products. */
export type ProductSort = never;
// As a service: entityServiceBuilder<ProductResource>(api, "/products")
export type ProductResource = {
	iri: ProductIri;
	model: Product;
	filters: ProductFilters;
	sortBy: ProductSort;
};
// As a service: entityServiceBuilder<AdminProductResource>(api, "/admin/products")
export type AdminProductResource = {
	iri: ProductIri;
	model: AdminProduct;
	filters: ProductFilters;
	sortBy: ProductSort;
};
`,
		);
	});

	test("should name a serialization that embeds itself, and no model for a schema that has none", () => {
		const name = { type: "string" };
		const nested: OpenApiDocument = {
			paths: {
				"/categories/{id}": item("Category.jsonld"),
				"/employees": listed("Employee.jsonld-employee.list"),
				"/employees/{id}": item("Employee.jsonld-employee.read"),
			},
			components: {
				schemas: {
					"Category.jsonld": { type: "object", properties: { name } },
					"Category.jsonld-employee.read": {
						type: "object",
						properties: {
							parent: reference("Category.jsonld-employee.read"),
						},
					},
					"Employee.jsonld-employee.read": {
						type: "object",
						properties: {
							salary: { type: "number" },
							manager: reference("Employee.jsonld-employee.read"),
							category: reference("Category.jsonld-employee.read"),
						},
					},
					"Employee.jsonld-employee.list": {
						type: "object",
						properties: {
							manager: reference("Employee.jsonld-employee.list"),
						},
					},
				},
			},
		};
		const generated = generateTypes(nested);

		assert.match(
			generated,
			/\treadonly manager: Embedded<Employee, EmployeeIri>;\n\treadonly category: Embedded<\n\t\t\{\n\t\t\tparent: Embedded<\{ \[key: string\]: unknown \}, CategoryIri>;/,
		);
		assert.match(
			generated,
			/export type EmployeeList = \{\n\treadonly manager: Embedded<EmployeeList, EmployeeIri>;\n\};/,
		);
	});

	test("should tell apart the objects that are not resources and share a name", () => {
		const count = { type: "integer" };
		const shared: OpenApiDocument = {
			paths: {
				"/users/stats": item("User.Stats.jsonld"),
				"/users/statistics": item("User.Stats"),
				"/users/{id}": item("User.jsonld"),
				"/tasks/stats": item("Task2.Stats.jsonld"),
				"/tasks/{id}": item("Task.jsonld"),
				"/contact": { post: { requestBody: content("Contact.jsonld") } },
				"/support": { post: { requestBody: content("Contact") } },
				"/reports/short": item("Summary.Report.jsonld-short"),
				"/reports/long": item("Summary.Report.jsonld-long"),
				"/dashboard": item("Dashboard.jsonld"),
			},
			components: {
				schemas: {
					"User.Stats.jsonld": { type: "object", properties: { users: count } },
					"User.Stats": { type: "object", properties: { users: count } },
					"Task2.Stats.jsonld": {
						type: "object",
						properties: { tasks: count },
					},
					"User.jsonld": { type: "object", properties: {} },
					"Task.jsonld": { type: "object", properties: {} },
					"Contact.jsonld": {
						type: "object",
						properties: { phone: { type: ["string", "null"] } },
					},
					Contact: { type: "object", properties: { topic: count } },
					"Summary.Report.jsonld-short": {
						type: "object",
						properties: { total: count },
					},
					"Summary.Report.jsonld-long": {
						type: "object",
						properties: { total: count, lines: { type: "array" } },
					},
					"Dashboard.jsonld": { type: "object", properties: { open: count } },
				},
			},
		};

		const generated = generateTypes(shared);

		assert.deepEqual(
			[...generated.matchAll(/export type (\w+) = /g)].map(([, name]) => name),
			[
				"TaskIri",
				"Task",
				"TaskResource",
				"UserIri",
				"User",
				"UserResource",
				"Contact",
				"Contact2",
				"Dashboard",
				"SummaryReportLong",
				"SummaryReportShort",
				"TaskStats",
				"UserStats",
			],
		);
		assert.match(
			generated,
			/\/\*\* Taken by POST \/contact\. \*\/\nexport type Contact = \{\n\tphone\?: string \| null;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/users\/statistics, GET \/users\/stats\. \*\/\nexport type UserStats = /,
		);
		const paths = Object.fromEntries(
			Object.entries(shared.paths ?? {}).reverse(),
		);
		assert.equal(generateTypes({ ...shared, paths }), generated);
	});

	test("should keep the null of an array item or of a map value", () => {
		const nullable: OpenApiDocument = {
			paths: { "/games/{id}": item("Game.jsonld") },
			components: {
				schemas: {
					"Game.jsonld": {
						type: "object",
						properties: {
							scores: {
								type: "array",
								items: { type: ["integer", "null"] },
							},
							labels: {
								type: "object",
								additionalProperties: { type: ["string", "null"] },
							},
						},
					},
				},
			},
		};
		const generated = generateTypes(nullable);

		assert.match(generated, /\treadonly scores: \(number \| null\)\[\];/);
		assert.match(
			generated,
			/\treadonly labels: \{ \[key: string\]: string \| null \};/,
		);
	});

	test("should read the base path of the API, and leave out one it cannot read", () => {
		const under = (url: string) =>
			generateTypes({
				servers: [{ url }],
				paths: { "/users/{id}": item("User.jsonld") },
				components: {
					schemas: { "User.jsonld": { type: "object", properties: {} } },
				},
			}).match(/Iri<"([^"]+)"/)?.[1];

		assert.deepEqual(
			[
				under("/index.php"),
				under("https://example.com/v2/"),
				under("v2"),
				under("/"),
				under("http://"),
				under("{scheme}://example.com/{base}"),
			],
			["index.php/users", "v2/users", "v2/users", "users", "users", "users"],
		);
	});

	test("should write the body of a write route that has groups of its own", () => {
		const text = { type: "string" };
		const patched = (name: string) => ({
			patch: {
				requestBody: {
					content: {
						"application/merge-patch+json": { schema: reference(name) },
					},
				},
			},
		});
		const custom: OpenApiDocument = {
			paths: {
				"/accounts/{id}": {
					...item("Account.jsonld"),
					...patched("Account-account.write.jsonMergePatch"),
				},
				"/accounts/{id}/email": patched("Account-account.email.jsonMergePatch"),
				"/register": {
					post: {
						requestBody: content(
							"Account.jsonld-account.register_validation.Default",
						),
					},
				},
				"/reviews": listed("Review.jsonld"),
				"/reviews/{id}": patched("Review-review.write.jsonMergePatch"),
			},
			components: {
				schemas: {
					"Account.jsonld": {
						type: "object",
						properties: { email: text, name: text },
					},
					"Account-account.write.jsonMergePatch": {
						type: "object",
						properties: { name: text },
					},
					"Account-account.email.jsonMergePatch": {
						type: "object",
						properties: { email: text },
					},
					"Account.jsonld-account.register_validation.Default": {
						type: "object",
						required: ["email"],
						properties: {
							id: { readOnly: true, type: "integer" },
							email: text,
							plainPassword: { type: ["string", "null"] },
							sponsor: iri,
						},
					},
					"Review.jsonld": { type: "object", properties: { body: text } },
					"Review-review.write.jsonMergePatch": {
						type: "object",
						properties: { body: text },
					},
				},
			},
		};

		assert.equal(
			generateTypes(custom),
			`// Generated by apiplatform-fetch-builder. Do not edit.

import type { AnyIri, Iri } from "apiplatform-fetch-builder";

export type AccountIri = Iri<"accounts", string | number>;
export type Account = {
	readonly email: string;
	name: string;
};
/** Taken by PATCH /accounts/{id}/email. */
export type AccountEmailBody = {
	email?: string;
};
/** Taken by POST /register. */
export type AccountRegisterBody = {
	email: string;
	plainPassword?: string | null;
	sponsor?: AnyIri;
};
// As a service: entityServiceBuilder<AccountResource>(api, "/accounts")
export type AccountResource = {
	iri: AccountIri;
	model: Account;
};

export type ReviewIri = Iri<string, string | number>;
export type Review = {
	body: string;
};
export type ReviewFilters = {};
export type ReviewSort = never;
// As a service: entityServiceBuilder<ReviewResource>(api, "/reviews")
export type ReviewResource = {
	iri: ReviewIri;
	model: Review;
	filters: ReviewFilters;
	sortBy: ReviewSort;
};
`,
		);
	});

	test("should take the IRI type of a class from all its item routes", () => {
		const id = { readOnly: true, type: "integer" };
		const routed = (first: string, second: string) =>
			generateTypes({
				paths: {
					"/admin/coupons/{id}": item(first),
					"/coupons/{id}": item(second),
				},
				components: {
					schemas: {
						[first]: { type: "object", properties: { id } },
						[second]: { type: "object", properties: { id } },
					},
				},
			}).match(/export type CouponIri = (.+);/)?.[1];

		assert.deepEqual(
			[
				routed("Coupon.jsonld", "Coupon3.jsonld"),
				routed("Coupon3.jsonld", "Coupon.jsonld"),
				routed("Coupon.jsonld-admin", "Coupon.jsonld"),
			],
			Array(3).fill('Iri<"coupons"> | Iri<"admin/coupons">'),
		);
	});

	test("should take serializations that only differ by their validation groups for one", () => {
		const text = { type: "string" };
		const validated: OpenApiDocument = {
			paths: {
				"/products": {
					post: {
						requestBody: content(
							"Product-product.create_validation.product.create",
						),
						responses: {
							"201": content("Product.jsonld-validation.product.create"),
						},
					},
				},
				"/products/{id}": {
					...item("Product.jsonld"),
					put: { requestBody: content("Product") },
				},
				"/products/import": {
					post: {
						requestBody: content("Product-validation.product.import"),
						responses: {
							"201": content("Product.jsonld-validation.product.import"),
						},
					},
				},
				"/admin/products": {
					...listed("Product.jsonld-admin.read"),
					post: {
						responses: {
							"201": content("Product.jsonld-admin.read_validation.admin"),
						},
					},
				},
			},
			components: {
				schemas: {
					"Product.jsonld": {
						type: "object",
						properties: { kind: text, name: text },
					},
					"Product.jsonld-validation.product.create": {
						type: "object",
						required: ["kind"],
						properties: { kind: { ...text, enum: ["a", "b"] }, name: text },
					},
					"Product.jsonld-validation.product.import": {
						type: "object",
						properties: { kind: { ...text, enum: ["c"] }, name: text },
					},
					"Product-product.create_validation.product.create": {
						type: "object",
						properties: { kind: { ...text, enum: ["a", "b"] } },
					},
					Product: { type: "object", properties: { kind: text, name: text } },
					"Product-validation.product.import": {
						type: "object",
						properties: { kind: { ...text, enum: ["c"] }, name: text },
					},
					"Product.jsonld-admin.read": {
						type: "object",
						properties: { kind: text, secret: text },
					},
					"Product.jsonld-admin.read_validation.admin": {
						type: "object",
						properties: { kind: { ...text, enum: ["a"] }, secret: text },
					},
				},
			},
		};
		const generated = generateTypes(validated);

		assert.deepEqual(
			[...generated.matchAll(/export type (\w+) = /g)].map(([, name]) => name),
			[
				"ProductIri",
				"Product",
				"AdminProduct",
				"ProductFilters",
				"ProductSort",
				"ProductResource",
				"AdminProductResource",
			],
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/admin\/products, POST \/admin\/products\. \*\/\nexport type AdminProduct = /,
		);
	});

	test("should say what the service of a resource needs, and that its collections are prefixed", () => {
		const silent: OpenApiDocument = {
			paths: {
				"/letters": {
					get: {
						responses: {
							"200": {
								content: {
									"application/ld+json": {
										schema: {
											type: "object",
											properties: {
												"hydra:member": {
													type: "array",
													items: reference("Letter.jsonld"),
												},
											},
										},
									},
								},
							},
						},
					},
					post: {
						requestBody: content("Letter.jsonld"),
						responses: { "204": {} },
					},
				},
				"/letters/{id}": item("Letter.jsonld"),
			},
			components: {
				schemas: {
					"Letter.jsonld": {
						type: "object",
						properties: { subject: { type: "string" } },
					},
				},
			},
		};
		const generated = generateTypes(silent);

		assert.match(
			generated,
			/\/\/ As a service: entityServiceBuilder<LetterResource>\(api, "\/letters"\)\nexport type LetterResource = \{\n\tiri: LetterIri;\n\tmodel: Letter;\n\tfilters: LetterFilters;\n\tsortBy: LetterSort;\n\toutput: false;\n\};\n/,
		);
		assert.match(
			generated,
			/\ndeclare module "apiplatform-fetch-builder" \{\n\tinterface Register \{\n\t\thydraPrefix: true;\n\t\}\n\}\n/,
		);
	});

	test("should not write a body for a route that takes what the route of its resource takes", () => {
		const subject = { type: "string" };
		const imported: OpenApiDocument = {
			paths: {
				"/tickets": {
					post: {
						requestBody: content(
							"Ticket.jsonld-ticket.write_validation.Default",
						),
					},
				},
				"/tickets/{id}": {
					...item("Ticket.jsonld"),
					patch: taking({
						allOf: [
							reference("Ticket.jsonld-ticket.write"),
							{ required: ["subject"] },
						],
					}),
				},
				"/tickets/clone": {
					post: { requestBody: content("Ticket.jsonld-ticket.clone") },
				},
				"/tickets/import": {
					post: { requestBody: content("Ticket.jsonld-ticket.write") },
				},
				"/tickets/open": {
					post: taking(reference("Ticket-ticket.admin_validation.open")),
				},
				"/admin/tickets/{id}": {
					...item("Ticket.jsonld"),
					patch: taking(reference("Ticket-ticket.admin")),
				},
			},
			components: {
				schemas: {
					"Ticket.jsonld": { type: "object", properties: { subject } },
					"Ticket-ticket.admin": {
						type: "object",
						properties: { subject, note: subject },
					},
					"Ticket-ticket.admin_validation.open": {
						type: "object",
						required: ["note"],
						properties: { subject, note: subject },
					},
					"Ticket.jsonld-ticket.clone": {
						type: "object",
						properties: { subject },
					},
					"Ticket.jsonld-ticket.write": {
						type: "object",
						properties: { subject },
					},
					"Ticket.jsonld-ticket.write_validation.Default": {
						type: "object",
						properties: { subject },
					},
				},
			},
		};

		assert.deepEqual(generateTypes(imported).match(/Taken by .*(?=\.)/g), [
			"Taken by PATCH /admin/tickets/{id}",
			"Taken by POST /tickets/open",
		]);
	});

	test("should write what a route takes or returns when the route of its resource does not", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const generated = generateTypes({
			paths: {
				"/invitations": { post: taking(reference("User-invite")) },
				"/invitations/{id}": item("Invitation.jsonld"),
				"/users": {
					...listed("User.jsonld"),
					post: taking(reference("User.UserInput")),
				},
				"/users/{id}": item("User.jsonld"),
				"/admin/users/{id}": {
					...item("User.jsonld"),
					patch: taking(reference("User-admin")),
				},
				"/companies/{companyId}/users": {
					...listed("User.jsonld"),
					post: taking(reference("User-admin")),
				},
				"/register": { post: taking(reference("User-admin")) },
				"/rooms/{roomId}/users": {
					...listed("User.jsonld"),
					post: taking(reference("User.UserInput")),
				},
				"/support/users/{id}": {
					...item("User.SupportView.jsonld"),
					patch: taking(reference("User.SupportInput")),
				},
				"/teams/{teamId}/users": {
					...listed("User.jsonld"),
					post: taking(reference("User.SupportInput")),
				},
				"/users/invite": { post: taking(reference("User-invite")) },
			},
			components: {
				schemas: {
					"Invitation.jsonld": shape("email"),
					"User.jsonld": shape("name"),
					"User-admin": shape("name", "role"),
					"User-invite": shape("email"),
					"User.SupportInput": shape("note"),
					"User.SupportView.jsonld": shape("name"),
					"User.UserInput": shape("name", "password"),
				},
			},
		});

		assert.ok(
			generated.includes(`export type UserBody = WriteBody<User> & {
	password?: string;
};
/** Taken by PATCH /admin/users/{id}. */
export type AdminUserBody = WriteBody<User> & {
	role?: string;
};
/** Taken by POST /companies/{companyId}/users. */
export type CompanyUserBody = {
	name?: string;
	role?: string;
};
/** Taken by POST /register. */
export type UserRegisterBody = CompanyUserBody;
/** Taken by POST /users/invite. */
export type UserInviteBody = {
	email?: string;
};
`),
		);
		assert.ok(
			generated.endsWith(`
/** Taken by PATCH /support/users/{id}, POST /teams/{teamId}/users. */
export type SupportInput = {
	note: string;
};

/** Returned by GET /support/users/{id}. */
export type SupportView = {
	name: string;
};
`),
		);
		assert.deepEqual(
			[
				...generated.matchAll(
					/^export type (User\w*|\w+User)Resource = \{(?:\n\t.*)*?\n\tbody: (\w+);/gm,
				),
			].map(([, name, body]) => [name, body]),
			[
				["User", "UserBody"],
				["CompanyUser", "CompanyUserBody"],
				["TeamUser", "SupportInput"],
			],
		);
		assert.doesNotMatch(generated, /RoomUser|UserInput/);
	});

	test("should read the bodies and the classes of a resource whose item is an output class", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const generated = generateTypes({
			paths: {
				"/cards": { post: taking(reference("Card.CardInput")) },
				"/cards/{id}": {
					...item("Card.CardView.jsonld"),
					patch: taking(reference("Card-write")),
				},
				"/admin/cards/{id}": {
					...item("Card.jsonld"),
					patch: taking(reference("Card-admin")),
				},
				"/desk/cards/{id}": {
					...item("Card.CardView.jsonld"),
					patch: taking(reference("Card-desk")),
				},
				"/cards/print": { post: taking(reference("Card.CardView.jsonld")) },
				"/cards/template": item("Card.CardInput"),
			},
			components: {
				schemas: {
					"Card.CardInput": shape("title"),
					"Card.CardView.jsonld": shape("title"),
					"Card.jsonld": shape("title"),
					"Card-admin": shape("title", "status"),
					"Card-desk": shape("title", "note"),
					"Card-write": shape("title", "secret"),
				},
			},
		});

		assert.ok(
			generated.includes(`export type Card = {
	title: string;
};
export type CardBody = WriteBody<Card> & {
	secret?: string;
};
/** Taken by PATCH /admin/cards/{id}. */
export type AdminCardBody = WriteBody<Card> & {
	status?: string;
};
/** Taken by PATCH /desk/cards/{id}. */
export type DeskCardBody = WriteBody<Card> & {
	note?: string;
};
// As a service: `),
		);
		assert.ok(
			generated.endsWith(`
/** Returned by GET /cards/template. */
export type CardInput = {
	title: string;
};

/** Taken by POST /cards/print. */
export type CardView = {
	title: string;
};
`),
		);
	});

	test("should name a list apart from the body of the items of its route", () => {
		const text = { type: "string" };
		const generated = generateTypes({
			paths: {
				"/users/{id}": {
					...item("User.jsonld"),
					patch: taking(reference("User-write")),
				},
				"/staff": {
					...listed("User.jsonld"),
					post: taking(listOf(reference("User-write"))),
				},
				"/staff/{id}": {
					...item("User.jsonld"),
					patch: taking(reference("User-staff")),
				},
			},
			components: {
				schemas: {
					"User.jsonld": { type: "object", properties: { name: text } },
					"User-staff": { type: "object", properties: { desk: text } },
					"User-write": { type: "object", properties: { name: text } },
				},
			},
		});

		assert.deepEqual(
			[...generated.matchAll(/^\/\*\* (.*) \*\/\nexport type (\w+Body)/gm)].map(
				([, comment, name]) => [name, comment],
			),
			[
				["UserStaffBody", "Taken by PATCH /staff/{id}."],
				["UserStaffListBody", "List taken by POST /staff."],
			],
		);
	});

	test("should give a model the body of the routes that return it, when two item routes share a path", () => {
		const text = { type: "string" };
		const generated = generateTypes({
			paths: {
				"/books": listed("Book.jsonld"),
				"/books/{id}": {
					...item("Book.jsonld"),
					patch: taking(reference("Book-write")),
				},
				"/books/{slug}": {
					...item("Book.jsonld-full"),
					patch: taking(reference("Book-full.write")),
				},
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book.jsonld-full": {
						type: "object",
						properties: { title: text, summary: text },
					},
					"Book-write": { type: "object", properties: { title: text } },
					"Book-full.write": {
						type: "object",
						properties: { summary: text, secret: text },
					},
				},
			},
		});

		assert.ok(
			generated.includes(`export type BookFullBody = WriteBody<BookFull> & {
	secret?: string;
};
`),
		);
		assert.match(
			generated,
			/export type BookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tfilters: /,
		);
	});

	test("should type the body of a route that takes more than the resource it returns", () => {
		const text = { type: "string" };
		const token = {
			type: "object",
			properties: { token: text, coupon: text },
		};
		const books = listed("Book.jsonld");
		const library: OpenApiDocument = {
			paths: {
				"/books": {
					...books,
					post: taking({ allOf: [reference("Book-write"), token] }),
				},
				"/books/{id}": item("Book.jsonld"),
				"/books/{isbn}": item("Book.jsonld"),
				"/admin/books": { ...books, post: taking(reference("Book-admin")) },
				"/admin/books/{id}": item("Book.jsonld"),
				"/partner/books/{id}": {
					...item("Book.jsonld-partner"),
					patch: taking(reference("Book-partner")),
				},
				"/books/offer": { post: taking(reference("Book-offer")) },
				"/shop/books": { ...books, post: taking(reference("Book-shop")) },
				"/shop/books/{id}": item("Book.jsonld"),
				"/staff/books/{id}": {
					...item("Book.jsonld-validation.staff"),
					patch: taking(reference("Book-staff")),
				},
				"/users/{userId}/books": books,
				"/users/{user_id}/books/{id}": {
					...item("Book.jsonld"),
					patch: taking(reference("Book-user")),
				},
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book.jsonld-partner": {
						type: "object",
						properties: { title: text },
					},
					"Book.jsonld-validation.staff": {
						type: "object",
						properties: { title: { type: ["string", "null"] } },
					},
					"Book-write": { type: "object", properties: { title: text } },
					"Book-admin": {
						type: "object",
						properties: { title: text, secret: text },
					},
					"Book-offer": {
						type: "object",
						required: ["title"],
						properties: { title: text, secret: text },
					},
					"Book-partner": { type: "object", properties: { secret: text } },
					"Book-shop": {
						type: "object",
						properties: { title: text, coupon: text },
					},
					"Book-staff": {
						type: "object",
						properties: { secret: text, note: text },
					},
					"Book-user": {
						type: "object",
						properties: { token: { type: "integer" } },
					},
				},
			},
		};

		assert.ok(
			generateTypes(library).endsWith(`export type Book = {
	title: string;
};
/** Taken by POST /books, POST /shop/books. */
export type BookBody = WriteBody<Book> & {
	token?: string;
	coupon?: string;
};
/** Taken by POST /admin/books. */
export type AdminBookBody = WriteBody<Book> & {
	secret?: string;
};
/** Taken by PATCH /partner/books/{id}. */
export type PartnerBookBody = AdminBookBody;
/** Taken by PATCH /staff/books/{id}. */
export type StaffBookBody = WriteBody<Book> & {
	secret?: string;
	note?: string;
};
/** Taken by PATCH /users/{user_id}/books/{id}. */
export type UserBookBody = WriteBody<Book> & {
	token?: number;
};
/** Taken by POST /books/offer. */
export type BookOfferBody = {
	title: string;
	secret?: string;
};
/** Filters of GET /books, GET /admin/books, GET /shop/books, GET /users/{userId}/books. */
export type BookFilters = {};
/** Sorting of GET /books, GET /admin/books, GET /shop/books, GET /users/{userId}/books. */
export type BookSort = never;
// As a service: entityServiceBuilder<BookResource>(api, "/books")
export type BookResource = {
	iri: BookIri;
	model: Book;
	body: BookBody;
	filters: BookFilters;
	sortBy: BookSort;
};
// As a service: entityServiceBuilder<AdminBookResource>(api, "/admin/books")
export type AdminBookResource = {
	iri: BookIri;
	model: Book;
	body: AdminBookBody;
	filters: BookFilters;
	sortBy: BookSort;
};
// As a service: entityServiceBuilder<UserBookResource>(api, \`/users/\${userId}/books\`)
export type UserBookResource = {
	iri: BookIri;
	model: Book;
	body: UserBookBody;
	filters: BookFilters;
	sortBy: BookSort;
};
`),
		);
		assert.ok(
			generateTypes(library, undefined, false, {
				types: { "BookBody.token": '"none" | string' },
				skip: ["AdminBookBody.secret"],
			}).includes(`export type BookBody = WriteBody<Book> & {
	token?: "none" | string;
	coupon?: string;
};
/** Taken by POST /admin/books. */
export type AdminBookBody = WriteBody<Book>;
`),
		);
	});

	test("should require in a body that routes share what each of them requires", () => {
		const text = { type: "string" };
		const properties = { title: text, price: text };
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/books/sell": { post: taking(reference("Book-sale")) },
				"/books/move": {
					patch: taking({
						allOf: [reference("Book-draft"), { required: ["title"] }],
					}),
				},
				"/books/plan": { patch: taking(reference("Book-sale")) },
				"/books/draft": { post: taking(reference("Book-draft")) },
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { summary: text } },
					"Book-draft": { type: "object", properties },
					"Book-sale": { type: "object", required: ["title"], properties },
				},
			},
		});

		assert.ok(
			generated.includes(`/** Taken by POST /books/draft. */
export type BookDraftBody = {
	title?: string;
	price?: string;
};
/** Taken by PATCH /books/plan. */
export type BookPlanBody = BookDraftBody;
/** Taken by PATCH /books/move. */
export type BookMoveBody = {
	title: string;
	price?: string;
};
/** Taken by POST /books/sell. */
export type BookSellBody = BookMoveBody;
`),
		);
	});

	test("should write what a body holds as it is sent", () => {
		const text = { type: "string" };
		const sent: OpenApiDocument = {
			paths: {
				"/users/{id}": item("User.jsonld"),
				"/companies/{id}": item("Company.jsonld"),
				"/register": {
					post: { requestBody: content("User.jsonld-user.register") },
				},
				"/login": { post: { requestBody: content("Credentials") } },
			},
			components: {
				schemas: {
					"User.jsonld": { type: "object", properties: { email: text } },
					"Company.jsonld": { type: "object", properties: { name: text } },
					"User.jsonld-user.register": {
						type: "object",
						required: ["email", "company", "nickname"],
						properties: {
							email: text,
							company: reference("Company.jsonld-user.register"),
							prefs: {
								type: "object",
								required: ["theme"],
								properties: { theme: text, lang: { type: ["string", "null"] } },
							},
							nickname: { type: ["string", "null"] },
						},
					},
					"Company.jsonld-user.register": {
						type: "object",
						required: ["name"],
						properties: {
							"@id": text,
							name: text,
							vat: { type: ["string", "null"] },
							code: { ...text, readOnly: true },
						},
					},
					Credentials: {
						type: "object",
						properties: {
							email: text,
							password: { ...text, writeOnly: true },
							token: { ...text, readOnly: true },
						},
					},
				},
			},
		};
		const generated = generateTypes(sent);

		assert.match(
			generated,
			/export type UserRegisterBody = \{\n\temail: string;\n\tcompany: CompanyIri \| \{\n\t\tname: string;\n\t\tvat\?: string \| null;\n\t\};\n\tprefs\?: \{\n\t\ttheme: string;\n\t\tlang\?: string \| null;\n\t\};\n\tnickname: string;\n\};/,
		);
		assert.match(
			generated,
			/export type Credentials = \{\n\temail: string;\n\tpassword: string;\n\};/,
		);
	});

	test("should write each member of a union once", () => {
		const text = { type: "string" };
		const company = {
			anyOf: [reference("Company-user.register"), iri, { type: "null" }],
		};
		const generated = generateTypes(
			{
				paths: {
					"/companies/{id}": item("Company.jsonld"),
					"/users/{id}": item("User.jsonld"),
					"/register": {
						post: { requestBody: content("User-user.register") },
					},
				},
				components: {
					schemas: {
						"Company.jsonld": { type: "object", properties: { name: text } },
						"Company-user.register": {
							type: "object",
							properties: { name: text },
						},
						"User.jsonld": { type: "object", properties: { email: text } },
						"User-user.register": {
							type: "object",
							properties: {
								company,
								companies: { type: "array", items: company },
								size: {
									oneOf: [
										{ type: ["string", "integer"] },
										{ type: "number" },
										{ enum: ["small", "large"] },
										{ allOf: [{ enum: ["large"] }] },
									],
								},
							},
						},
					},
				},
			},
			{
				supportedClass: [
					{ "@id": "#Company", title: "Company" },
					{
						"@id": "#User",
						title: "User",
						supportedProperty: ["company", "companies"].map((title) => ({
							title,
							property: { range: "#Company" },
						})),
					},
				],
			},
		);

		assert.ok(
			generated.includes(`export type UserRegisterBody = {
	company?: CompanyIri | {
		name?: string;
	} | null;
	companies?: readonly (CompanyIri | {
		name?: string;
	} | null)[];
	size?: string | number | "small" | "large";
};
`),
		);
	});

	test("should not take for a union the alternatives that only constrain a value", () => {
		const text = { type: "string" };
		const either = {
			anyOf: [{ required: ["title"] }, { required: ["contact"] }],
		};
		const contact = {
			...text,
			oneOf: [{ ...text, format: "email" }, { format: "uri" }],
		};
		const code = { oneOf: [text, { type: "integer" }], anyOf: [{}, {}] };
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/books/bulk": {
					post: taking(listOf({ allOf: [reference("Book-write"), either] })),
					patch: taking(listOf({ ...reference("Book-write"), ...either })),
				},
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { contact, code } },
					"Book-write": {
						type: "object",
						required: ["title"],
						properties: { title: text, contact },
					},
				},
			},
		});

		assert.match(
			generated,
			/export type Book = \{\n\treadonly contact: string;\n\treadonly code: string \| number;/,
		);
		assert.match(
			generated,
			/export type BookBulkCreateBody = \{\n\ttitle: string;\n\tcontact\?: string;\n\}\[\];/,
		);
		assert.match(
			generated,
			/export type BookBulkUpdateBody = \{\n\ttitle\?: string;\n\tcontact\?: string;\n\}\[\];/,
		);
	});

	test("should write a body that is a list, with what the route adds to its elements", () => {
		const text = { type: "string" };
		const id = { type: "integer" };
		const identified = (name: string) =>
			listOf({
				allOf: [
					reference(name),
					{ type: "object", required: ["id"], properties: { id } },
				],
			});
		const patching = (schema: object) => ({
			patch: taking(schema, "application/merge-patch+json"),
		});
		const book = {
			type: "object",
			required: ["title"],
			properties: {
				id: { ...id, readOnly: true },
				title: text,
				tags: listOf(text),
				format: {
					type: "object",
					required: ["width"],
					properties: { width: id, height: id },
				},
				sequel: reference("Book-write"),
			},
		};
		const lists: OpenApiDocument = {
			paths: {
				"/authors": {
					...listed("Author.jsonld"),
					post: taking(listOf(reference("Author"))),
				},
				"/authors/{id}": item("Author.jsonld"),
				"/authors/{authorId}/books": {
					...listed("Book.jsonld"),
					post: taking(listOf(reference("Book-author.write"))),
				},
				"/books": {
					...listed("Book.jsonld"),
					post: taking(reference("Book-write")),
				},
				"/books/{id}": {
					...item("Book.jsonld"),
					...patching(reference("Book-write")),
				},
				"/books/bulk": {
					post: taking(listOf(reference("Book-write"))),
					...patching(identified("Book-write")),
				},
				"/books/import": { post: taking(reference("BookLines")) },
				"/tags": {
					...listed("Tag.jsonld"),
					post: taking(reference("Tag.TagInput")),
				},
				"/tags/{id}": item("Tag.jsonld"),
				"/tags/bulk": {
					post: taking(listOf(reference("Tag.TagInput"))),
					...patching(identified("Tag.TagInput")),
				},
			},
			components: {
				schemas: {
					"Author.jsonld": { type: "object", properties: { name: text } },
					Author: { type: "object", properties: { name: text } },
					"Book.jsonld": { type: "object", properties: book.properties },
					"Book-write": book,
					"Book-author.write": {
						type: "object",
						required: ["position"],
						properties: { position: id },
					},
					BookLines: listOf(reference("Book-write")),
					"Tag.jsonld": { type: "object", properties: { label: text } },
					"Tag.TagInput": { type: "object", properties: { label: text } },
				},
			},
		};
		const generated = generateTypes(lists);

		assert.ok(
			generated.includes(`/** List taken by POST /books/bulk. */
export type BookBulkCreateBody = {
	title: string;
	tags?: readonly string[];
	format?: {
		width: number;
		height?: number;
	};
	sequel?: BookIri;
}[];
/** List taken by POST /books/import. */
export type BookImportBody = BookBulkCreateBody;
/** List taken by PATCH /books/bulk. */
export type BookBulkUpdateBody = {
	id: number;
	title?: string;
	tags?: readonly string[];
	format?: {
		width?: number;
		height?: number;
	};
	sequel?: BookIri;
}[];
`),
		);
		assert.ok(
			generated.includes(`/** List taken by POST /tags/bulk. */
export type TagBulkCreateBody = {
	label: string;
}[];
/** List taken by PATCH /tags/bulk. */
export type TagBulkUpdateBody = {
	id: number;
	label?: string;
}[];
`),
		);
		assert.deepEqual(
			[...generated.matchAll(/^export type (\w+Body)\b/gm)].map(
				([, name]) => name,
			),
			[
				"AuthorListBody",
				"AuthorBookListBody",
				"BookBulkCreateBody",
				"BookImportBody",
				"BookBulkUpdateBody",
				"TagBulkCreateBody",
				"TagBulkUpdateBody",
			],
		);
		assert.doesNotMatch(generated, /body: |TagInput/);
	});

	test("should read the elements of a list however the documentation puts them together", () => {
		const id = { type: "integer" };
		const identity = { type: "object", required: ["id"], properties: { id } };
		const elements = {
			added: { allOf: [reference("Book-write"), identity] },
			based: {
				allOf: [
					reference("HydraItemBaseSchema"),
					reference("Identified"),
					reference("Book-write"),
				],
			},
			beside: { ...identity, ...reference("Book-write") },
			extended: reference("BookChange"),
			first: { allOf: [identity, reference("Book-write")] },
			required: { allOf: [reference("Book-write"), { required: ["id"] }] },
			union: { allOf: [{ oneOf: [reference("Book-write"), iri] }, identity] },
			variant: { ...identity, oneOf: [reference("Book-write"), iri] },
		};
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				...Object.fromEntries(
					Object.entries(elements).map(([name, element]) => [
						`/books/${name}`,
						{ patch: taking(listOf(element)) },
					]),
				),
			},
			components: {
				schemas: {
					HydraItemBaseSchema: {
						type: "object",
						required: ["@id"],
						properties: { "@id": { type: "string", readOnly: true } },
					},
					Identified: identity,
					BookChange: {
						allOf: [reference("Book-write"), reference("Identified")],
					},
					"Book.jsonld": { type: "object", properties: { id } },
					"Book-write": {
						type: "object",
						required: ["title"],
						properties: {
							id: { ...id, readOnly: true },
							title: { type: "string" },
							shelf: { type: ["string", "null"] },
						},
					},
				},
			},
		});

		assert.ok(
			generated.includes(`/** List taken by PATCH /books/added. */
export type BookAddedBody = {
	id: number;
	title?: string;
	shelf?: string | null;
}[];
/** List taken by PATCH /books/based. */
export type BookBasedBody = BookAddedBody;
/** List taken by PATCH /books/beside. */
export type BookBesideBody = BookAddedBody;
/** List taken by PATCH /books/extended. */
export type BookExtendedBody = BookAddedBody;
/** List taken by PATCH /books/first. */
export type BookFirstBody = BookAddedBody;
/** List taken by PATCH /books/required. */
export type BookRequiredBody = BookAddedBody;
/** List taken by PATCH /books/union. */
export type BookUnionBody = ((BookIri | {
	title?: string;
	shelf?: string | null;
} | AnyIri) & {
	id: number;
})[];
/** List taken by PATCH /books/variant. */
export type BookVariantBody = BookUnionBody;
`),
		);
	});

	test("should take what identifies the elements of a list, even when the component only returns it", () => {
		const text = { type: "string" };
		const id = { type: "integer", readOnly: true };
		const generated = generateTypes({
			paths: {
				"/books/{bookId}": item("Book.jsonld"),
				"/books/bulk": {
					post: taking(listOf(reference("Book"))),
					put: taking(listOf(reference("Book-write"))),
					patch: taking(listOf(reference("Book"))),
				},
				"/books/sync": {
					patch: taking(
						listOf({
							allOf: [
								reference("Book"),
								{
									required: ["@id", "shelf", "reason"],
									properties: {
										"@id": text,
										"@type": { ...text, readOnly: true },
										shelf: { type: ["string", "null"] },
										note: text,
									},
								},
							],
						}),
					),
				},
				"/shelves/{code}": item("Shelf.jsonld"),
				"/shelves/bulk": { patch: taking(listOf(reference("Shelf-write"))) },
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { id, title: text } },
					Book: {
						type: "object",
						required: ["title"],
						properties: { id, title: text },
					},
					"Book-write": {
						type: "object",
						required: ["title"],
						properties: { title: text },
					},
					"Shelf.jsonld": {
						type: "object",
						properties: { id, code: text, label: text },
					},
					"Shelf-write": { type: "object", properties: { label: text } },
				},
			},
		});

		assert.ok(
			generated.includes(`export type BookBulkCreateBody = {
	title: string;
}[];
/** List taken by PUT /books/bulk. */
export type BookBulkReplaceBody = {
	id?: number;
	title: string;
}[];
/** List taken by PATCH /books/bulk. */
export type BookBulkUpdateBody = {
	id?: number;
	title?: string;
}[];
/** List taken by PATCH /books/sync. */
export type BookSyncBody = {
	"@id": BookIri;
	shelf: string | null;
	note?: string;
	reason: unknown;
	id?: number;
	title?: string;
}[];
`),
		);
		assert.ok(
			generated.includes(
				"export type ShelfBulkBody = {\n\tcode?: string;\n\tlabel?: string;\n}[];",
			),
		);
	});

	test("should write a list whose elements are no component of a resource", () => {
		const text = { type: "string" };
		const id = { type: "integer" };
		const status = { type: "string", enum: ["draft", "sold"] };
		const inline = {
			type: "object",
			required: ["id", "shelf"],
			properties: {
				id,
				shelf: { type: ["string", "null"] },
				size: {
					type: "object",
					required: ["width"],
					properties: { width: id },
				},
				status,
				sequel: reference("Book.jsonld"),
				"@type": { ...text, readOnly: true },
			},
		};
		const written = `{ id: number; shelf: string | null; size?: { width: number; }; status?: "draft" | "sold"; sequel?: BookIri | { id?: number; title?: string; }; }`;
		const generated = generateTypes({
			paths: {
				"/books": listed("Book.jsonld"),
				"/books/{id}": item("Book.jsonld"),
				"/books/anything": { post: taking(listOf({})) },
				"/books/missing": { post: taking(listOf(reference("Book"))) },
				"/books/archive": { post: taking(listOf(iri)) },
				"/books/order": { put: taking(listOf(id)) },
				"/books/search": { post: taking(inline) },
				"/books/slots": {
					put: taking(listOf({ ...inline, nullable: true })),
				},
				"/books/status": { patch: taking(listOf(inline)) },
				"/books/steps": { post: taking(reference("Steps")) },
				"/books/{id}/authors": {
					put: taking(listOf({ oneOf: [inline, iri] })),
				},
				"/import": { post: taking(listOf(reference("ImportLine"))) },
				"/ping": { post: taking(listOf(id)) },
				"/scan": { post: taking(listOf(reference("Book.Scan"))) },
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { id, title: text } },
					"Book.Scan": { type: "object", properties: { barcode: text } },
					ImportLine: { type: "object", properties: { isbn: text } },
					Status: status,
					Steps: listOf(reference("Status")),
				},
			},
		});

		assert.deepEqual(
			[
				...generated.matchAll(
					/\/\*\* (.*aken.*) \*\/\nexport type (\w+) = ([^;]*(?:;\n\t[^;]*)*(?:;\n\}.*)?);/g,
				),
			].map(([, comment, name, type]) => [
				comment,
				`${name} = ${type.replace(/\s+/g, " ")}`,
			]),
			[
				["List taken by POST /books/archive.", "BookArchiveBody = AnyIri[]"],
				[
					"List taken by PUT /books/{id}/authors.",
					`BookAuthorsBody = (${written} | AnyIri)[]`,
				],
				["List taken by PUT /books/order.", "BookOrderBody = number[]"],
				["List taken by POST /scan.", "BookScanBody = { barcode: string; }[]"],
				[
					"List taken by PUT /books/slots.",
					`BookSlotsBody = (${written} | null)[]`,
				],
				["List taken by PATCH /books/status.", `BookStatusBody = ${written}[]`],
				[
					"List taken by POST /books/steps.",
					'BookStepsBody = ("draft" | "sold")[]',
				],
				["Taken as a list by POST /import.", "ImportLine = { isbn: string; }"],
			],
		);
	});

	test("should give a list to the resource of its elements, else to the last one in its path", () => {
		const text = { type: "string" };
		const ordering = { put: taking(listOf({ type: "integer" })) };
		const generated = generateTypes({
			paths: {
				"/authors/{id}": item("Author.jsonld"),
				"/authors/order": ordering,
				"/authors/{authorId}/books/order": ordering,
				"/books/{id}": item("Book.jsonld"),
				"/books/novels": { post: taking(listOf(reference("Novel-write"))) },
				"/library/books/{id}": item("LibraryBook.jsonld"),
				"/library/books/order": ordering,
				"/novels/{id}": item("Novel.jsonld"),
			},
			components: {
				schemas: {
					"Author.jsonld": { type: "object", properties: { name: text } },
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book-write": { type: "object", properties: { title: text } },
					"LibraryBook.jsonld": { type: "object", properties: { shelf: text } },
					"Novel.jsonld": { type: "object", properties: { genre: text } },
					"Novel-write": {
						allOf: [
							reference("Book-write"),
							{ type: "object", properties: { genre: text } },
						],
					},
				},
			},
		});

		assert.deepEqual(generated.match(/\w+(?:Body|Resource)(?= =)/g), [
			"AuthorOrderBody",
			"AuthorResource",
			"AuthorBookOrderBody",
			"BookResource",
			"LibraryBookOrderBody",
			"LibraryBookResource",
			"BookNovelListBody",
			"NovelResource",
		]);
	});

	test("should require what an input class declares without a default, and in a resource it holds what its writes require", () => {
		const text = { type: "string" };
		const nullable = { type: ["string", "null"] };
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/books/import": { post: taking(listOf(reference("ImportLine"))) },
				"/books/move": { patch: taking(listOf(reference("ImportLine"))) },
				"/books/sync": {
					post: taking(
						listOf({
							...reference("ImportLine"),
							properties: { row: { type: "integer" } },
						}),
					),
				},
				"/imports/preview": { post: taking(reference("ImportLine")) },
			},
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: { id: { type: "integer" }, title: text },
					},
					"Book-write": {
						type: "object",
						required: ["title"],
						properties: { title: text, subtitle: text },
					},
					ImportLine: {
						type: "object",
						required: ["reason"],
						properties: {
							row: { type: "integer", readOnly: true },
							isbn: text,
							copies: { type: "integer", default: 1 },
							comment: nullable,
							reason: nullable,
							book: reference("Book-write"),
						},
					},
				},
			},
		});
		const line = `
	isbn: string;
	copies?: number;
	comment?: string | null;
	reason: string;
	book: BookIri | {
		title: string;
		subtitle?: string;
	};
}`;

		assert.ok(generated.includes(`export type BookImportBody = {${line}[];`));
		assert.ok(
			generated.includes(
				`/** List taken by PATCH /books/move. */\nexport type BookMoveBody = BookImportBody;`,
			),
		);
		assert.ok(
			generated.includes(
				`/** Taken by POST /imports/preview. */\nexport type ImportLine = {${line};`,
			),
		);
		assert.ok(
			generated.includes(
				`export type BookSyncBody = {\n\trow?: number;${line}[];`,
			),
		);
	});

	test("should find on its resource the target of a relation that an input class holds", () => {
		const draft = { type: "object", properties: { author: iri } };
		const supportedProperty = [
			{ title: "author", property: { range: "#Author" } },
		];
		const generated = generateTypes(
			{
				paths: {
					"/authors/{id}": item("Author.jsonld"),
					"/books/{id}": item("Book.jsonld"),
					"/books/draft": { post: taking(reference("Book.BookDraft")) },
					"/books/import": {
						post: taking(listOf(reference("Book.BookDraft"))),
					},
					"/books/scan": { post: taking(listOf(reference("Scan"))) },
					"/visits": {
						post: taking({ ...reference("Visit"), required: ["author"] }),
					},
				},
				components: {
					schemas: {
						"Author.jsonld": { type: "object", properties: {} },
						"Book.jsonld": draft,
						"Book.BookDraft": draft,
						Scan: draft,
						Visit: draft,
					},
				},
			},
			{
				supportedClass: [
					{ "@id": "#Author", title: "Author" },
					{ "@id": "#Book", title: "Book", supportedProperty },
					{ "@id": "#Visit", title: "Visit", supportedProperty },
				],
			},
		);

		assert.deepEqual(
			[
				...generated.matchAll(/^export type (\w+) = \{\n\tauthor: (.*);$/gm),
			].map(([, name, type]) => [name, type]),
			[
				["BookImportBody", "AuthorIri"],
				["BookScanBody", "AnyIri"],
				["BookDraft", "AuthorIri"],
				["Visit", "AuthorIri"],
			],
		);
	});

	test("should tell apart the bodies that would have the same name", () => {
		const text = { type: "string" };
		const generated = generateTypes({
			paths: {
				"/authors/{id}": item("Author.jsonld"),
				"/authors/{authorId}/books": {
					...listed("Book.jsonld"),
					post: { requestBody: content("Book-author.write") },
					patch: taking(listOf(reference("Book-summary"))),
				},
				"/books": listed("Book.jsonld"),
				"/books/{id}": item("Book.jsonld"),
				"/books/cover": {
					post: taking(listOf(reference("Book-cover.create"))),
				},
				"/books/{id}/cover": {
					post: { requestBody: content("Book-cover.create") },
					put: { requestBody: content("Book-cover.replace") },
				},
				"/books/note": { post: { requestBody: content("Book-note.create") } },
				"/books/{id}/note": {
					patch: { requestBody: content("Book-note.update") },
				},
				"/book_ratings/{id}": item("BookRating.jsonld"),
				"/books/{id}/rating": {
					put: taking(listOf(reference("Book-summary"))),
				},
				"/books/search": {
					get: { requestBody: content("Book-search") },
					post: { requestBody: content("Book-search.advanced") },
				},
				"/books/stamp": {
					patch: { requestBody: content("Book-book.stamp.jsonMergePatch") },
				},
				"/books/{id}/stamp": {
					patch: taking({
						allOf: [
							reference("Book-book.stamp.replace.jsonMergePatch"),
							{ required: ["inks"] },
						],
					}),
				},
				"/books/{id}/summary": {
					post: { requestBody: content("Book-summary") },
					put: { requestBody: content("Book-summary") },
				},
				"/books/{id}/summary/draft": {
					patch: { requestBody: content("Book-summary") },
				},
				"/shop_books/{id}": item("ShopBook.jsonld"),
				"/shops/{shopId}/books": {
					post: { requestBody: content("Book-shop.write") },
					put: { requestBody: content("Book-shop.replace") },
				},
				"/stores/{storeId}/books": {
					...listed("Book.jsonld"),
					post: { requestBody: content("Book-store.write") },
					put: { requestBody: content("Book-store.replace") },
				},
			},
			components: {
				schemas: {
					"Author.jsonld": { type: "object", properties: { name: text } },
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book-author.write": { type: "object", properties: { role: text } },
					"Book-cover.create": { type: "object", properties: { file: text } },
					"Book-cover.replace": { type: "object", properties: { url: text } },
					"Book-note.create": { type: "object", properties: { quote: text } },
					"Book-note.update": { type: "object", properties: { page: text } },
					"BookRating.jsonld": { type: "object", properties: { stars: text } },
					"Book-search": { type: "object", properties: { query: text } },
					"Book-search.advanced": {
						type: "object",
						properties: { queries: text },
					},
					"Book-shop.write": { type: "object", properties: { price: text } },
					"Book-shop.replace": { type: "object", properties: { cost: text } },
					"Book-book.stamp.jsonMergePatch": {
						type: "object",
						properties: { ink: text },
					},
					"Book-book.stamp.replace.jsonMergePatch": {
						type: "object",
						properties: { inks: text },
					},
					"Book-store.write": { type: "object", properties: { row: text } },
					"Book-store.replace": { type: "object", properties: { rows: text } },
					"Book-summary": {
						type: "object",
						required: ["text"],
						properties: { text },
					},
					"ShopBook.jsonld": { type: "object", properties: { stock: text } },
				},
			},
		});

		assert.deepEqual(
			[
				...generated.matchAll(
					/\/\*\* (.*aken.*) \*\/\nexport type (\w+) = \{\n\t(.*)\n/g,
				),
			].map(([, comment, name, property]) => [name, comment, property]),
			[
				[
					"AuthorBookBody",
					"Taken by POST /authors/{authorId}/books.",
					"role?: string;",
				],
				[
					"AuthorBookListBody",
					"List taken by PATCH /authors/{authorId}/books.",
					"text?: string;",
				],
				[
					"BookCoverCreateBody",
					"Taken by POST /books/{id}/cover.",
					"file?: string;",
				],
				[
					"BookCoverListBody",
					"List taken by POST /books/cover.",
					"file?: string;",
				],
				[
					"BookCoverReplaceBody",
					"Taken by PUT /books/{id}/cover.",
					"url?: string;",
				],
				["BookNoteCreateBody", "Taken by POST /books/note.", "quote?: string;"],
				[
					"BookNoteUpdateBody",
					"Taken by PATCH /books/{id}/note.",
					"page?: string;",
				],
				[
					"BookRatingListBody",
					"List taken by PUT /books/{id}/rating.",
					"text: string;",
				],
				["BookSearchBody", "Taken by GET /books/search.", "query?: string;"],
				[
					"BookSearchCreateBody",
					"Taken by POST /books/search.",
					"queries?: string;",
				],
				[
					"BookShopCreateBody",
					"Taken by POST /shops/{shopId}/books.",
					"price?: string;",
				],
				[
					"BookShopReplaceBody",
					"Taken by PUT /shops/{shopId}/books.",
					"cost?: string;",
				],
				["BookStampBody", "Taken by PATCH /books/stamp.", "ink?: string;"],
				[
					"BookStampReplaceBody",
					"Taken by PATCH /books/{id}/stamp.",
					"inks: string;",
				],
				[
					"BookSummaryBody",
					"Taken by POST /books/{id}/summary, PUT /books/{id}/summary.",
					"text: string;",
				],
				[
					"BookSummaryDraftBody",
					"Taken by PATCH /books/{id}/summary/draft.",
					"text?: string;",
				],
				[
					"StoreBookCreateBody",
					"Taken by POST /stores/{storeId}/books.",
					"row?: string;",
				],
				[
					"StoreBookReplaceBody",
					"Taken by PUT /stores/{storeId}/books.",
					"rows?: string;",
				],
			],
		);
		assert.match(
			generated,
			/export type AuthorBookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tbody: AuthorBookBody;\n/,
		);
		assert.match(
			generated,
			/export type StoreBookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tbody: StoreBookCreateBody;\n/,
		);
	});

	test("should not name a route after a class that another route only creates, unless its segment does", () => {
		const text = { type: "string" };
		const creating = (name: string) => ({
			post: { responses: { "201": content(name) } },
		});
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/books/bulk": { post: taking(listOf(reference("Book.jsonld"))) },
				"/books/order": { put: taking(listOf({ type: "integer" })) },
				"/nations": listed("Country.jsonld"),
				"/nations/{code}/books/order": {
					put: taking(listOf({ type: "string" })),
				},
				"/tasks/bulk": creating("TaskBulk.jsonld"),
				"/tasks/order": creating("TaskOrder.jsonld"),
				"/entries": creating("Entry.jsonld"),
				"/events/{eventId}/entries": { put: taking(listOf(iri)) },
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Country.jsonld": { type: "object", properties: { name: text } },
					"Entry.jsonld": { type: "object", properties: { name: text } },
					"TaskBulk.jsonld": { type: "object", properties: { count: text } },
					"TaskOrder.jsonld": { type: "object", properties: { count: text } },
				},
			},
		});

		assert.deepEqual(generated.match(/\w+Body(?= =)/g), [
			"BookBulkBody",
			"BookOrderBody",
			"CountryBookOrderBody",
			"EventEntryListBody",
		]);
	});

	test("should write what a route adds to the body of a resource, and to a class that is none", () => {
		const text = { type: "string" };
		const token = {
			type: "object",
			required: ["token"],
			properties: { token: text },
		};
		const generated = generateTypes({
			paths: {
				"/books": { post: taking(reference("Book-write")) },
				"/books/{id}": item("Book.jsonld"),
				"/books/register": {
					post: taking({
						nullable: true,
						allOf: [reference("Book-write"), token],
					}),
				},
				"/books/{id}/publish": {
					patch: taking({ allOf: [reference("Book-write"), token] }),
				},
				"/books/submit": {
					post: taking({
						allOf: [reference("Book-write"), { required: ["subtitle"] }],
					}),
				},
				"/books/move": {
					patch: taking({
						allOf: [reference("Book-write"), { required: ["id"] }],
					}),
				},
				"/books/stats": {
					get: { responses: { "200": content("Stats") } },
					patch: taking({ allOf: [reference("Stats"), token] }),
				},
				"/reports/{id}": item("Report.jsonld"),
				"/scans": {
					post: taking({ ...reference("Scan"), required: ["code"] }),
				},
				"/scans/bulk": {
					post: taking(listOf({ allOf: [reference("Scan"), token] })),
				},
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book-write": {
						type: "object",
						required: ["title"],
						properties: {
							id: { type: "integer", readOnly: true },
							title: text,
							subtitle: text,
						},
					},
					Scan: {
						type: "object",
						properties: { barcode: text, code: { type: ["string", "null"] } },
					},
					Stats: { type: "object", properties: { total: text } },
					"Report.jsonld": {
						type: "object",
						properties: { stats: reference("Stats") },
					},
				},
			},
		});

		assert.ok(
			generated.includes(`/** Taken by PATCH /books/move. */
export type BookMoveBody = {
	id: number;
	title?: string;
	subtitle?: string;
};
/** Taken by PATCH /books/{id}/publish. */
export type BookPublishBody = {
	token: string;
	title?: string;
	subtitle?: string;
};
/** Taken by POST /books/register. */
export type BookRegisterBody = {
	token: string;
	title: string;
	subtitle?: string;
};
/** Taken by PATCH /books/stats. */
export type BookStatsBody = {
	token: string;
	total?: string;
};
/** Taken by POST /books/submit. */
export type BookSubmitBody = {
	subtitle: string;
	title: string;
};
`),
		);
		assert.ok(
			generated.includes(
				"/** Returned by GET /books/stats. */\nexport type Stats = {\n\ttotal: string;\n};",
			),
		);
		assert.ok(
			generated.includes(
				"/** Taken by POST /scans. */\nexport type Scan = {\n\tbarcode: string;\n\tcode?: string | null;\n};",
			),
		);
		assert.doesNotMatch(generated, /scans\/bulk/);
	});

	test("should keep the types of a route whose name another type of the route has", () => {
		const text = { type: "string" };
		const members = listed("Book.jsonld-book.list");
		const generated = generateTypes({
			paths: {
				"/books": members,
				"/books/{id}": item("Book.jsonld-book.read"),
				"/books/latest": item("Book.jsonld-book.card"),
				"/books/stats": item("Book.jsonld-book.card"),
				"/books/popular": item("Book.jsonld-book.count"),
				"/books/{id}/stats": item("Book.jsonld-book.count"),
				"/companies": listed("Company.jsonld"),
				"/companies/{id}": item("Company.jsonld"),
				"/companies/{companyId}/books": {
					...members,
					post: { responses: { "201": content("Book.jsonld-book.created") } },
				},
			},
			components: {
				schemas: {
					"Book.jsonld-book.card": {
						type: "object",
						properties: { cover: text },
					},
					"Book.jsonld-book.count": {
						type: "object",
						properties: { count: text },
					},
					"Book.jsonld-book.list": {
						type: "object",
						properties: { title: text },
					},
					"Book.jsonld-book.read": {
						type: "object",
						properties: { title: text, summary: text },
					},
					"Book.jsonld-book.created": {
						type: "object",
						properties: { reference: text },
					},
					"Company.jsonld": { type: "object", properties: { name: text } },
				},
			},
		});

		assert.match(
			generated,
			/\/\*\* Returned by GET \/books, GET \/companies\/\{companyId\}\/books\. \*\/\nexport type BookList = /,
		);
		assert.match(
			generated,
			/\/\*\* Returned by POST \/companies\/\{companyId\}\/books\. \*\/\nexport type CompanyBook = /,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/books\/latest\. \*\/\nexport type BookLatest = [^]*\nexport type BookStats = BookLatest;\n/,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/books\/popular, GET \/books\/\{id\}\/stats\. \*\/\nexport type BookPopular = /,
		);
		assert.match(
			generated,
			/export type CompanyBookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tcollection: BookList;\n/,
		);
	});

	test("should put the resource first in the name of a route that a class has", () => {
		const text = { type: "string" };
		const generated = generateTypes({
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/authors/{authorId}/books": listed("Book.jsonld-author.read"),
				"/ranking": item("AuthorBook"),
			},
			components: {
				schemas: {
					AuthorBook: { type: "object", properties: { rank: text } },
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book.jsonld-author.read": {
						type: "object",
						properties: { role: text },
					},
				},
			},
		});

		assert.match(
			generated,
			/\/\*\* Returned by GET \/authors\/\{authorId\}\/books\. \*\/\nexport type BookAuthor = /,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/ranking\. \*\/\nexport type AuthorBook = /,
		);
	});

	test("should write a component that holds itself through a list or a map", () => {
		const generated = generateTypes({
			paths: { "/books/{id}": item("Book.jsonld") },
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: {
							content: reference("Json"),
							price: reference("Price"),
						},
					},
					Json: {
						oneOf: [
							{ type: "string" },
							reference("JsonList"),
							{ type: "object", additionalProperties: reference("Json") },
						],
					},
					JsonList: listOf(reference("Json")),
					Price: { oneOf: [{ type: "number" }, reference("PriceRange")] },
					PriceRange: {
						type: "object",
						properties: { from: reference("Price") },
					},
				},
			},
		});

		assert.match(
			generated,
			/\treadonly content: string \| unknown\[\] \| \{ \[key: string\]: unknown \};/,
		);
		assert.match(
			generated,
			/\treadonly price: number \| \{\n\t\tfrom: number \| \{ \[key: string\]: unknown \};\n\t\};/,
		);
	});

	test("should keep apart the objects that only differ by what they take", () => {
		const text = { type: "string" };
		const secret = { ...text, writeOnly: true };
		const email = { type: ["string", "null"] };
		const objects: OpenApiDocument = {
			paths: {
				"/settings": {
					get: {
						responses: { "200": content("Settings.jsonld-settings.read") },
					},
					put: { requestBody: content("Settings-settings.write") },
				},
				"/drafts": { post: { requestBody: content("Letter-draft") } },
				"/letters": { post: { requestBody: content("Letter-send") } },
				"/login": { post: { requestBody: content("Credentials-login") } },
				"/reset": { post: { requestBody: content("Credentials-reset") } },
			},
			components: {
				schemas: {
					"Settings.jsonld-settings.read": {
						type: "object",
						properties: { email: text },
					},
					"Settings-settings.write": {
						type: "object",
						properties: { email: text, currentPassword: secret },
					},
					"Letter-draft": { type: "object", properties: { email } },
					"Letter-send": {
						type: "object",
						required: ["email"],
						properties: { email },
					},
					"Credentials-login": {
						type: "object",
						properties: { email: text, password: secret },
					},
					"Credentials-reset": {
						type: "object",
						properties: { email: text, token: secret },
					},
				},
			},
		};
		const generated = generateTypes(objects);

		assert.deepEqual(
			[...generated.matchAll(/export type (\w+) = /g)].map(([, name]) => name),
			[
				"CredentialsLogin",
				"CredentialsReset",
				"LetterDraft",
				"LetterSend",
				"SettingsRead",
				"SettingsWrite",
			],
		);
		assert.match(
			generated,
			/export type LetterDraft = \{\n\temail\?: string \| null;\n\};/,
		);
		assert.match(
			generated,
			/export type LetterSend = \{\n\temail: string;\n\};/,
		);
		assert.match(
			generated,
			/export type SettingsWrite = \{\n\temail: string;\n\tcurrentPassword: string;\n\};/,
		);
		assert.match(
			generated,
			/export type CredentialsReset = \{\n\temail: string;\n\ttoken: string;\n\};/,
		);
	});

	test("should keep the model of a class named like another one followed by a number", () => {
		const text = { type: "string" };
		const named: OpenApiDocument = {
			paths: {
				"/oauths/{id}": item("Oauth.jsonld"),
				"/oauth2s/{id}": item("Oauth2.jsonld"),
				"/ipv4s/{id}": item("Ipv4.jsonld"),
				"/admin/ipv4s/{id}": item("Ipv42.jsonld"),
			},
			components: {
				schemas: {
					"Oauth.jsonld": { type: "object", properties: { clientId: text } },
					"Oauth2.jsonld": {
						type: "object",
						properties: { clientId: text, scopes: text },
					},
					"Ipv4.jsonld": { type: "object", properties: { address: text } },
					"Ipv42.jsonld": { type: "object", properties: { address: text } },
				},
			},
		};
		const generated = generateTypes(named);

		assert.match(
			generated,
			/\/\*\* Returned by GET \/oauth2s\/\{id\}\. \*\/\nexport type OauthFull = \{\n\treadonly clientId: string;\n\treadonly scopes: string;\n\};/,
		);
		assert.match(
			generated,
			/export type Ipv4Iri =\n\t\| Iri<"ipv4s", string \| number>\n\t\| Iri<"admin\/ipv4s", string \| number>;/,
		);
		assert.doesNotMatch(generated, /Ipv42/);
	});

	test("should write a route that answers plain JSON without the keys of JSON-LD", () => {
		const text = { type: "string" };
		const plain: OpenApiDocument = {
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/public/books/{id}": {
					get: {
						responses: {
							"200": {
								content: {
									"application/json": { schema: reference("Book-public") },
								},
							},
						},
					},
				},
				"/users/{id}": item("User.jsonld"),
			},
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: { name: text, owner: reference("User.jsonld") },
					},
					"Book-public": {
						type: "object",
						properties: { name: text, owner: reference("User-public") },
					},
					"User.jsonld": { type: "object", properties: { name: text } },
					"User-public": { type: "object", properties: { name: text } },
				},
			},
		};

		assert.match(
			generateTypes(plain),
			/\/\*\* Returned in plain JSON by GET \/public\/books\/\{id\}\. \*\/\nexport type PublicBook = \{\n\treadonly name: string;\n\treadonly owner: \{\n\t\tname: string;\n\t\};\n\};/,
		);
	});

	test("should name a model that a later declaration refers to through the twin of its schema", () => {
		const text = { type: "string" };
		const twins: OpenApiDocument = {
			paths: {
				"/organizations/{id}": item("Organization.jsonld-org.read"),
				"/admin/organizations/{id}": item("Organization2.jsonld-org.admin"),
			},
			components: {
				schemas: {
					"Organization.jsonld-org.read": {
						type: "object",
						properties: { name: text },
					},
					"Organization2.jsonld-org.admin": {
						type: "object",
						properties: {
							name: text,
							parent: reference("Organization.jsonld-org.admin"),
						},
					},
					"Organization.jsonld-org.admin": {
						type: "object",
						properties: {
							name: text,
							parent: reference("Organization.jsonld-org.admin"),
						},
					},
				},
			},
		};

		assert.match(
			generateTypes(twins),
			/export type AdminOrganization = \{\n\treadonly name: string;\n\treadonly parent: Embedded<AdminOrganization, OrganizationIri>;\n\};/,
		);
	});

	test("should keep a route that holds the end of a comment inside the comment, and an enumeration of null only to its type", () => {
		const generated = generateTypes({
			paths: {
				"/stats*/x": item("Stats.jsonld"),
				"/things/{id}": item("Thing.jsonld"),
			},
			components: {
				schemas: {
					"Stats.jsonld": { type: "object", properties: {} },
					"Thing.jsonld": {
						type: "object",
						properties: { kind: { type: ["string", "null"], enum: [null] } },
					},
				},
			},
		});

		assert.match(generated, /\/\*\* Returned by GET \/stats\*\\\/x\. \*\//);
		assert.match(generated, /\treadonly kind\?: string;/);
	});

	test("should read a resource without an item route on its own collection, or else on a creation route, with an IRI of any path and a body for each other creation route", () => {
		const text = { type: "string" };
		const created = (body: string, returned = "Subscription.jsonld") => ({
			post: {
				requestBody: content(body),
				responses: { "201": content(returned) },
			},
		});
		const generated = generateTypes({
			paths: {
				"/authors/{id}/logs": listed("Log.jsonld"),
				"/imports/logs": created("Log-import", "Log.jsonld"),
				"/logs": listed("Log.jsonld"),
				"/logs/replay": created("Log-replay", "Log.jsonld"),
				"/subscriptions/open": created("Subscription-open"),
				"/subscriptions/renew": created("Subscription-renew"),
			},
			components: {
				schemas: {
					"Subscription.jsonld": {
						type: "object",
						properties: { email: text },
					},
					"Subscription-open": { type: "object", properties: { email: text } },
					"Subscription-renew": { type: "object", properties: { token: text } },
					"Log.jsonld": { type: "object", properties: { text } },
					"Log-import": { type: "object", properties: { file: text } },
					"Log-replay": { type: "object", properties: { since: text } },
				},
			},
		});

		assert.match(
			generated,
			/export type LogIri = Iri<string, string \| number>;\n[^]*\/\/ As a service: entityServiceBuilder<LogResource>\(api, "\/logs"\)\nexport type LogResource = \{\n\tiri: LogIri;\n\tmodel: Log;\n\tfilters: LogFilters;\n\tsortBy: LogSort;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Taken by POST \/imports\/logs\. \*\/\nexport type ImportsLogBody = \{\n\tfile\?: string;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Taken by POST \/logs\/replay\. \*\/\nexport type LogReplayBody = \{\n\tsince\?: string;\n\};/,
		);
		assert.match(
			generated,
			/export type SubscriptionIri = Iri<string, string \| number>;\n[^]*\/\/ As a service: entityServiceBuilder<SubscriptionResource>\(api, "\/subscriptions\/open"\)\nexport type SubscriptionResource = \{\n\tiri: SubscriptionIri;\n\tmodel: Subscription;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Taken by POST \/subscriptions\/renew\. \*\/\nexport type SubscriptionRenewBody = \{\n\ttoken\?: string;\n\};/,
		);
	});

	test("should not take for a class the component that only holds the keywords of an item", () => {
		const text = { type: "string" };
		const generated = generateTypes({
			paths: {
				"/members/{id}": item("Member.jsonld"),
				"/members/join": {
					post: {
						requestBody: content("Member-join"),
						responses: { "201": content("HydraItemBaseSchema") },
					},
				},
				"/waiting_list/join": {
					post: {
						requestBody: content("Candidate-join"),
						responses: { "201": content("HydraCollectionBaseSchema") },
					},
				},
			},
			components: {
				schemas: {
					HydraItemBaseSchema: {
						type: "object",
						properties: { "@context": text, "@id": text, "@type": text },
					},
					HydraCollectionBaseSchema: {
						type: "object",
						properties: { totalItems: { type: "integer" } },
					},
					"Member.jsonld": {
						allOf: [
							reference("HydraItemBaseSchema"),
							{ type: "object", properties: { name: text } },
						],
					},
					"Member-join": { type: "object", properties: { code: text } },
					"Candidate-join": { type: "object", properties: { email: text } },
				},
			},
		});

		assert.deepEqual(
			[...generated.matchAll(/^export type (\w+) /gm)].map(([, name]) => name),
			["MemberIri", "Member", "MemberJoinBody", "MemberResource", "Candidate"],
		);
	});

	test("should not take a route that returns another class for a resource of its own", () => {
		const text = { type: "string" };
		const action: OpenApiDocument = {
			paths: {
				"/users/{id}": item("User.jsonld"),
				"/visitors/register": {
					post: {
						requestBody: content("Visitor-visitor.register"),
						responses: { "201": content("Visitor.User.jsonld-user.read") },
					},
				},
			},
			components: {
				schemas: {
					"User.jsonld": {
						type: "object",
						properties: { email: text, name: text },
					},
					"Visitor-visitor.register": {
						type: "object",
						properties: { code: text, email: text },
					},
					"Visitor.User.jsonld-user.read": {
						type: "object",
						properties: { email: text },
					},
				},
			},
		};
		const generated = generateTypes(action);

		assert.doesNotMatch(generated, /VisitorIri/);
		assert.match(
			generated,
			/\/\*\* Returned by POST \/visitors\/register\. \*\/\nexport type UserVisitorsRegister = \{\n\treadonly email: string;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Taken by POST \/visitors\/register\. \*\/\nexport type Visitor = \{\n\tcode: string;\n\temail: string;\n\};/,
		);
	});

	test("should write a resource once when its own route returns another class", () => {
		const generated = generateTypes({
			paths: { "/books/{id}": item("Book.BookOutput.jsonld") },
			components: {
				schemas: {
					"Book.BookOutput.jsonld": {
						type: "object",
						properties: { title: { type: "string" } },
					},
				},
			},
		});

		assert.deepEqual(
			[...generated.matchAll(/^export type (\w+) /gm)].map(([, name]) => name),
			["BookIri", "Book", "BookResource"],
		);
	});

	test("should find the target of a relation that a second declaration of a class exposes", () => {
		const declared: OpenApiDocument = {
			paths: {
				"/companies/{id}": item("Company.jsonld"),
				"/admin/company2s/{id}": item("Company2.jsonld-admin"),
				"/users/{id}": item("User.jsonld"),
			},
			components: {
				schemas: {
					"Company.jsonld": { type: "object", properties: {} },
					"Company2.jsonld-admin": {
						type: "object",
						properties: { auditor: iri },
					},
					"User.jsonld": { type: "object", properties: {} },
				},
			},
		};
		const hydra = {
			supportedClass: [
				{ "@id": "#Company", title: "Company" },
				{
					"@id": "#Company2",
					title: "Company2",
					supportedProperty: [
						{ title: "auditor", property: { range: "#User" } },
					],
				},
				{ "@id": "#User", title: "User" },
			],
		};

		assert.match(
			generateTypes(declared, hydra),
			/export type AdminCompany = \{\n\treadonly auditor: UserIri;\n\};/,
		);
	});

	test("should name a model wherever a schema leads back to it", () => {
		const looped: OpenApiDocument = {
			paths: {
				"/employees": listed("Employee.jsonld-list"),
				"/employees/{id}": item("Employee.jsonld-read"),
				"/stats": item("Stats.jsonld"),
				"/dashboard": item("Dashboard.jsonld"),
			},
			components: {
				schemas: {
					"Dashboard.jsonld": {
						type: "object",
						properties: { stats: reference("Stats.jsonld") },
					},
					"Employee.jsonld-read": {
						type: "object",
						properties: { buddy: reference("Employee.jsonld-list") },
					},
					"Employee.jsonld-list": {
						type: "object",
						properties: { manager: reference("Employee.jsonld-list") },
					},
					"Stats.jsonld": {
						type: "object",
						properties: { child: reference("Stats.jsonld") },
					},
				},
			},
		};
		const generated = generateTypes(looped);

		assert.match(
			generated,
			/\treadonly buddy: Embedded<\n\t\t\{\n\t\t\tmanager: Embedded<EmployeeList, EmployeeIri>;/,
		);
		assert.match(generated, /export type Stats = \{\n\tchild: Stats;\n\};/);
		assert.match(
			generated,
			/export type Dashboard = \{\n\tstats: \{\n\t\tchild: Stats;\n\t\};\n\};/,
		);
	});

	test("should write a valid file from an unusual document", () => {
		const unusual: OpenApiDocument = {
			paths: {
				"/users": { post: { requestBody: content("User.jsonld") } },
				"/users/{id}": item("User.jsonld"),
				'/a"b/{id}': item("Quote.jsonld"),
				"/bodies": item("Other.UserBody.jsonld"),
				"/write-bodies": item("Other.UserWriteBody.jsonld"),
			},
			components: {
				schemas: {
					"User.jsonld": {
						type: "object",
						properties: { secret: { type: "string", writeOnly: true } },
					},
					"Quote.jsonld": { type: "object", properties: {} },
					"Other.UserBody.jsonld": { type: "object", properties: {} },
					"Other.UserWriteBody.jsonld": { type: "object", properties: {} },
				},
			},
		};
		const generated = generateTypes(unusual);

		assert.match(generated, /export type QuoteIri = Iri<"a\\"b", /);
		assert.match(
			generated,
			/export type UserWriteBody2 = WriteBody<User> & \{/,
		);
	});

	test("should number the model of a serialization whose name is taken", () => {
		const taken: OpenApiDocument = {
			paths: {
				"/users": listed("User.jsonld-list"),
				"/users/{id}": item("User.jsonld"),
				"/user_lists/{id}": item("UserList.jsonld"),
			},
			components: {
				schemas: {
					"User.jsonld": {
						type: "object",
						properties: { name: { type: "string" } },
					},
					"User.jsonld-list": { type: "object", properties: {} },
					"UserList.jsonld": { type: "object", properties: {} },
				},
			},
		};

		assert.match(
			generateTypes(taken),
			/\/\*\* Returned by GET \/users\. \*\/\nexport type UserList2 = \{\};/,
		);
	});

	test("should alias the type of the library that a body is named like", () => {
		const written: OpenApiDocument = {
			paths: {
				"/writes": { post: { requestBody: content("Write.jsonld") } },
				"/writes/{id}": item("Write.jsonld"),
			},
			components: {
				schemas: {
					"Write.jsonld": {
						type: "object",
						properties: { secret: { writeOnly: true, type: "string" } },
					},
				},
			},
		};

		assert.match(
			generateTypes(written),
			/export type WriteBody = ApiWriteBody<Write> & \{/,
		);
	});

	test("should refuse to write two types under one name", () => {
		const twice: OpenApiDocument = {
			paths: {
				"/users/{id}": item("User.jsonld"),
				"/user_iris/{id}": item("UserIri.jsonld"),
			},
			components: {
				schemas: {
					"User.jsonld": { type: "object", properties: {} },
					"UserIri.jsonld": { type: "object", properties: {} },
				},
			},
		};

		assert.throws(() => generateTypes(twice), {
			message: "Two generated types are named UserIri",
		});
	});

	test("should name the model of a resource that embeds itself", () => {
		const cyclic: OpenApiDocument = {
			paths: {
				"/users/{id}": item("User.jsonld-user.read"),
				"/teams/{id}": item("Team.jsonld-team.read"),
			},
			components: {
				schemas: {
					"User.jsonld-user.read": {
						type: "object",
						properties: {
							name: { type: "string" },
							manager: {
								anyOf: [reference("User.jsonld-user.read"), { type: "null" }],
							},
							team: reference("Team.jsonld-team.read"),
						},
					},
					"Team.jsonld-team.read": {
						type: "object",
						properties: { lead: reference("User.jsonld-user.read") },
					},
				},
			},
		};
		const generated = generateTypes(cyclic);

		assert.match(generated, /\treadonly manager\?: Embedded<User, UserIri>;/);
		assert.match(
			generated,
			/\treadonly team: Embedded<\{ lead: Embedded<User, UserIri> \}, TeamIri>;/,
		);
		assert.match(generated, /\t\t\tteam: Embedded<Team, TeamIri>;/);
	});

	test("should read what every write accepts, from its JSON body only", () => {
		const written: OpenApiDocument = {
			paths: {
				"/customers": {
					post: { requestBody: content("Customer.RegisterInput") },
				},
				"/customers/{id}": {
					...item("Customer.jsonld"),
					patch: {
						requestBody: {
							content: {
								"application/merge-patch+json": {
									schema: reference("Customer-customer.update"),
								},
							},
						},
					},
				},
				"/media": {
					post: {
						requestBody: {
							content: {
								"multipart/form-data": {
									schema: {
										type: "object",
										properties: { file: { type: "string" } },
									},
								},
							},
						},
					},
				},
				"/media/{id}": {
					get: {
						responses: {
							"200": {
								content: {
									"application/json": { schema: reference("Other") },
									"application/ld+json": { schema: reference("Media.jsonld") },
								},
							},
						},
					},
				},
			},
			components: {
				schemas: {
					"Customer.jsonld": {
						type: "object",
						properties: {
							email: { type: "string" },
							displayName: { type: "string" },
							level: {
								type: ["string", "null"],
								enum: ["gold", "silver", null],
							},
						},
					},
					"Customer.RegisterInput": {
						type: "object",
						properties: { email: { type: "string" } },
					},
					"Customer-customer.update": {
						type: "object",
						properties: { displayName: { type: "string" } },
					},
					"Media.jsonld": {
						type: "object",
						properties: { contentUrl: { type: "string" } },
					},
					Other: { type: "object", properties: { other: { type: "string" } } },
				},
			},
		};
		const generated = generateTypes(written);

		assert.match(generated, /\n\temail: string;\n\tdisplayName: string;\n/);
		assert.match(generated, /\treadonly level\?: "gold" \| "silver";/);
		assert.match(
			generated,
			/export type Media = \{\n\treadonly contentUrl: string;\n\};/,
		);
		assert.doesNotMatch(generated, /MediaBody|OtherIri/);
	});

	test("should follow what the document says beyond the plain cases", () => {
		const detailed: OpenApiDocument = {
			servers: [{ url: "https://example.com/v2/" }],
			paths: {
				"/members": {
					post: {
						requestBody: content("Member.jsonld"),
						responses: { "201": content("Member.jsonld") },
					},
				},
				"/members/{id}": item("Member.jsonld"),
				"/messages": {
					post: {
						requestBody: content("Message.jsonld"),
						responses: { "201": content("Message.jsonld") },
					},
				},
			},
			components: {
				schemas: {
					"Member.jsonld": {
						type: "object",
						properties: {
							id: { readOnly: true, type: "integer" },
							plainPassword: { writeOnly: true, type: ["string", "null"] },
							"first-name": { type: "string" },
							toString: { type: "string" },
							labels: {
								type: "object",
								additionalProperties: { type: "string" },
							},
							level: reference("Level"),
							book: { ...iri },
							code: { type: ["string", "integer", "null"] },
							extras: {
								type: ["object", "array"],
								additionalProperties: { type: "string" },
								items: { type: ["integer", "boolean"] },
							},
							reference: {
								oneOf: [
									{ type: ["string", "null"] },
									{ type: ["integer", "null"] },
								],
							},
							kind: { const: "member" },
							nothing: { anyOf: [{ type: "string" }, { type: ["null"] }] },
							cover: {
								type: "object",
								properties: {
									width: { type: "integer" },
									credit: { type: "string" },
								},
								required: ["width"],
							},
							stock: {
								type: "object",
								properties: {
									paper: { type: "integer" },
									digital: { type: "integer" },
								},
								required: [],
							},
							place: {
								allOf: [
									reference("Place"),
									{
										type: "object",
										properties: { floor: { type: "integer" } },
									},
								],
							},
							lone: { allOf: reference("Place") as never },
							spot: {
								allOf: [reference("Place"), { nullable: true }],
							},
							aliases: {
								anyOf: [
									{ type: "object", additionalProperties: { type: "string" } },
									{ type: "array", maxItems: 0 },
								],
							},
						},
					},
					"Message.jsonld": {
						type: "object",
						properties: { text: { type: "string" } },
					},
					Level: { type: "string", enum: ["gold", "silver"] },
					Place: { type: "object", properties: { street: { type: "string" } } },
				},
			},
		};
		const typed = {
			"hydra:supportedClass": [
				{
					"@id": "#Member",
					"hydra:title": "Member",
					"hydra:supportedProperty": [
						{
							"hydra:title": "book",
							"hydra:property": { "rdfs:range": "https://schema.org/Message" },
						},
					],
				},
				{ "@id": "https://schema.org/Message", "hydra:title": "Message" },
			],
		};

		assert.equal(
			generateTypes(detailed, typed),
			`// Generated by apiplatform-fetch-builder. Do not edit.

import type { Iri, WriteBody } from "apiplatform-fetch-builder";

export type MemberIri = Iri<"v2/members">;
export type Member = {
	readonly id: number;
	"first-name": string;
	toString: string;
	labels: { [key: string]: string };
	level: "gold" | "silver";
	book: MessageIri;
	code?: string | number;
	extras: { [key: string]: string } | (number | boolean)[];
	reference?: string | number;
	kind: "member";
	nothing?: string;
	cover: {
		width: number;
		credit?: string;
	};
	stock: {
		paper?: number;
		digital?: number;
	};
	place: {
		street: string;
	} & {
		floor: number;
	};
	lone: {
		street: string;
	};
	spot?: {
		street: string;
	};
	aliases: { [key: string]: string } | [];
};
export type MemberBody = WriteBody<Member> & {
	plainPassword?: string | null;
};
// As a service: entityServiceBuilder<MemberResource>(api, "/v2/members")
export type MemberResource = {
	iri: MemberIri;
	model: Member;
	body: MemberBody;
};

export type MessageIri = Iri<string, string | number>;
export type Message = {
	text: string;
};
// As a service: entityServiceBuilder<MessageResource>(api, "/v2/messages")
export type MessageResource = {
	iri: MessageIri;
	model: Message;
};
`,
		);
	});

	test("should write a plain type for what an operation takes or returns outside the resources", () => {
		const custom: OpenApiDocument = {
			paths: {
				"/users": {
					get: {
						responses: {
							"200": {
								content: {
									"application/ld+json": {
										schema: {
											type: "object",
											properties: {
												member: {
													type: "array",
													items: reference("User.jsonld-user.read"),
												},
											},
										},
									},
								},
							},
						},
					},
				},
				"/users/{id}": item("User.jsonld-user.read"),
				"/users/{id}/reset-password": {
					post: { requestBody: content("User.ResetPasswordInput-user.write") },
				},
				"/dashboard": item("Dashboard.jsonld"),
				"/preferences": {
					...item("Preferences.jsonld"),
					put: { requestBody: content("Preferences") },
				},
				"/tasks/stats": {
					get: {
						responses: {
							"200": {
								content: {
									"application/ld+json": {
										schema: {
											type: "object",
											properties: {
												member: {
													type: "array",
													items: reference("User.TaskStats.jsonld"),
												},
											},
										},
									},
								},
							},
						},
					},
				},
			},
			components: {
				schemas: {
					"User.jsonld-user.read": {
						type: "object",
						properties: { name: { type: "string" } },
					},
					"User.ResetPasswordInput-user.write": {
						type: "object",
						properties: { email: { type: "string" } },
					},
					"Dashboard.jsonld": {
						type: "object",
						properties: {
							"@id": { type: "string" },
							open: { type: "integer" },
						},
					},
					"Preferences.jsonld": {
						type: "object",
						properties: {
							pageSize: { type: "integer", default: 20 },
							theme: { type: ["string", "null"] },
						},
					},
					Preferences: {
						type: "object",
						properties: {
							pageSize: { type: "integer", default: 20 },
							theme: { type: ["string", "null"] },
						},
					},
					"User.TaskStats.jsonld": {
						type: "object",
						properties: { count: { type: "integer" } },
					},
				},
			},
		};

		assert.equal(
			generateTypes(custom),
			`// Generated by apiplatform-fetch-builder. Do not edit.

import type { Iri } from "apiplatform-fetch-builder";

export type UserIri = Iri<"users", string | number>;
export type User = {
	readonly name: string;
};
export type UserFilters = {};
export type UserSort = never;
// As a service: entityServiceBuilder<UserResource>(api, "/users")
export type UserResource = {
	iri: UserIri;
	model: User;
	filters: UserFilters;
	sortBy: UserSort;
};

/** Returned by GET /dashboard. */
export type Dashboard = {
	open: number;
};

/** Returned by GET /preferences. Taken by PUT /preferences. */
export type Preferences = {
	pageSize: number;
	theme?: string | null;
};

/** Taken by POST /users/{id}/reset-password. */
export type ResetPasswordInput = {
	email: string;
};

/** Returned by GET /tasks/stats. */
export type TaskStats = {
	count: number;
};
`,
		);
	});

	test("should keep one model for a class exposed as a second resource", () => {
		const twice: OpenApiDocument = {
			paths: {
				"/users/{id}": item("User.jsonld"),
				"/companies/{companyId}/employees/{id}": item("User2.jsonld"),
			},
			components: {
				schemas: {
					"User.jsonld": {
						type: "object",
						properties: { boss: reference("User2.jsonld") },
					},
					"User2.jsonld": { type: "object", properties: {} },
				},
			},
		};
		const generated = generateTypes(twice);

		assert.doesNotMatch(generated, /User2/);
		assert.match(generated, /\treadonly boss: Embedded<\{\}, UserIri>;/);
	});

	test("should accept both kinds of identifier when the API does not expose it, or gives it both types", () => {
		const hidden: OpenApiDocument = {
			paths: {
				"/logs/{id}": item("Log.jsonld"),
				"/entries/{id}": item("Entry.jsonld"),
			},
			components: {
				schemas: {
					"Log.jsonld": { type: "object" },
					"Entry.jsonld": {
						type: "object",
						properties: { id: { type: ["integer", "string"] } },
					},
				},
			},
		};
		const generated = generateTypes(hidden);

		assert.match(
			generated,
			/export type LogIri = Iri<"logs", string \| number>;\nexport type Log = \{\};/,
		);
		assert.match(
			generated,
			/export type EntryIri = Iri<"entries", string \| number>;/,
		);
	});

	test("should rename a type everywhere the file uses it", () => {
		const generated = generateTypes(openApi, hydraDocument, false, {
			rename: { Author: "Writer", AuthorIri: "WriterIri" },
		});

		assert.equal(
			generated,
			EXPECTED.replace(/\bAuthor\b/g, "Writer").replace(
				/\bAuthorIri\b/g,
				"WriterIri",
			),
		);
		assert.match(generated, /export type WriterIri = Iri<"api\/authors">;/);
	});

	test("should write the names that hold other letters than plain ones, or a dollar sign", () => {
		const generated = generateTypes(
			{
				paths: {
					"/cafés/{id}": item("Café.jsonld"),
					"/tables/{id}": item("Table.jsonld"),
				},
				components: {
					schemas: {
						"Café.jsonld": { type: "object", properties: { Café$ref: iri } },
						"Table.jsonld": { type: "object", properties: { café: iri } },
					},
				},
			},
			{
				supportedClass: [
					{
						"@id": "#Table",
						title: "Table",
						supportedProperty: [
							{ title: "café", property: { range: "#Café" } },
						],
					},
					{ "@id": "#Café", title: "Café" },
				],
			},
			false,
			{ rename: { Café: "Bistrot$" } },
		);

		assert.match(
			generated,
			/export type CaféIri = Iri<"cafés", string \| number>;\nexport type Bistrot\$ = \{\n\treadonly "Café\$ref": AnyIri;\n\};/,
		);
		assert.match(generated, /\treadonly "café": CaféIri;\n/);
	});

	test("should write the type given for a type or a property, the new names included", () => {
		const generated = generateTypes(openApi, hydraDocument, false, {
			rename: { Note: "Memo", NoteIri: "MemoIri" },
			types: {
				"Article.company": "string",
				"Article.status": "'Note' | 'draft'",
				"Article.seo.keywords?": "string[]",
				"Log.readers.name": "string | null",
				MemoIri: "Iri<'api/memos'>",
				"Memo.text": "string | null",
			},
		});

		assert.match(
			generated,
			/import type \{ Embedded, Iri, WriteBody \} from "apiplatform-fetch-builder";/,
		);
		assert.match(generated, /\tcompany\?: string;\n/);
		assert.match(generated, /\tstatus: 'Note' \| 'draft';\n/);
		assert.match(generated, /\t\tkeywords\?: string\[\];\n/);
		assert.match(
			generated,
			/\treadonly readers: \(Embedded<\{ name: string \| null \}, AuthorIri>\)\[\];/,
		);
		assert.match(
			generated,
			/export type MemoIri = Iri<'api\/memos'>;\nexport type Memo = \{\n\treadonly text: string \| null;\n/,
		);
	});

	test("should change the property of an alias in the type it stands for", () => {
		const text = { type: "string" };
		const list = { post: taking(listOf(reference("Book-write"))) };
		const aliased: OpenApiDocument = {
			paths: {
				"/books/{id}": item("Book.jsonld"),
				"/books/add": list,
				"/books/bulk": list,
			},
			components: {
				schemas: {
					"Book.jsonld": { type: "object", properties: { title: text } },
					"Book-write": {
						type: "object",
						properties: { title: text, note: text },
					},
				},
			},
		};

		assert.ok(
			generateTypes(aliased, undefined, false, {
				rename: { BookBulkBody: "BookRows" },
				types: { "BookRows.title": "'a' | 'b'" },
				skip: ["BookBulkBody.note"],
			}).includes(`export type BookAddBody = {
	title?: 'a' | 'b';
}[];
/** List taken by POST /books/bulk. */
export type BookRows = BookAddBody;
`),
		);
		assert.ok(
			generateTypes(aliased, undefined, false, {
				types: { BookBulkBody: "string[]", "BookAddBody.title": "'a'" },
				skip: ["BookAddBody.note"],
			}).includes(`export type BookAddBody = {
	title?: 'a';
}[];
/** List taken by POST /books/bulk. */
export type BookBulkBody = string[];
`),
		);
		assert.throws(
			() =>
				generateTypes(aliased, undefined, false, {
					types: { "BookAddBody.title": "'a'", "BookBulkBody.title": "'b'" },
				}),
			{ message: "The config changes BookAddBody.title more than once" },
		);
		assert.throws(
			() =>
				generateTypes(aliased, undefined, false, {
					types: { BookBulkBody: "string[]", "BookBulkBody.title": "'a'" },
				}),
			{
				message:
					"The generated file has no type or property named BookBulkBody.title",
			},
		);
		assert.throws(
			() =>
				generateTypes(aliased, undefined, false, {
					types: { "BookBulkBody.title": "'a'" },
					skip: ["BookBulkBody"],
				}),
			{
				message:
					'"skip" leaves out what the config changes: BookBulkBody.title with BookBulkBody',
			},
		);
	});

	test("should leave out the types and properties to skip, and the options of a service that names them", () => {
		const generated = generateTypes(openApi, hydraDocument, false, {
			skip: ["Note", "NoteIri", "ArticleBody", "Article.slug"],
		});

		assert.doesNotMatch(generated, /Note|ArticleBody|slug|WriteBody/);
		assert.equal(
			generateTypes(openApi, hydraDocument, false, {
				skip: ["Note", "NoteIri", "ArticleBody", "Article.slug", "Note.text"],
			}),
			generated,
		);
		assert.match(
			generated,
			/\/\/ As a service: entityServiceBuilder<ArticleResource>\(api, "\/api\/articles"\)\nexport type ArticleResource = \{\n\tiri: ArticleIri;\n\tmodel: Article;\n\};\n/,
		);
		assert.throws(
			() =>
				generateTypes(openApi, hydraDocument, false, { skip: ["AuthorIri"] }),
			{
				message:
					"Kept types use skipped ones: Article.author uses AuthorIri, Article.reviewers uses AuthorIri, Book.author uses AuthorIri, Log.author uses AuthorIri, Log.readers uses AuthorIri, Note.author uses AuthorIri",
			},
		);
	});

	test("should leave out every type of a skipped resource, and keep its IRI type for the kept types that name it", () => {
		const text = { type: "string" };
		const shape = (properties: Record<string, object>) => ({
			type: "object",
			properties,
		});
		const parameters = [
			{ name: "title", in: "query", schema: text },
			{ name: "order[title]", in: "query", schema: text },
		];
		const shop: OpenApiDocument = {
			paths: {
				"/books": {
					get: { ...listed("Book.jsonld").get, parameters },
					post: { responses: { "201": content("Book.jsonld-created") } },
				},
				"/books/{id}": item("Book.jsonld"),
				"/shops": listed("Shop.jsonld"),
				"/shops/{id}": item("Shop.jsonld"),
				"/shops/{shopId}/books": listed("Book.jsonld-shop"),
				"/tags/{id}": item("Tag.jsonld"),
			},
			components: {
				schemas: {
					"Tag.jsonld": shape({ label: text }),
					"Book.jsonld": shape({ title: text }),
					"Book.jsonld-created": shape({ title: text, token: text }),
					"Book.jsonld-shop": shape({ title: text, shelf: text }),
					"Shop.jsonld": shape({ name: text, bestseller: iri }),
				},
			},
		};
		const relations = {
			supportedClass: [
				{
					"@id": "#Shop",
					title: "Shop",
					supportedProperty: [
						{ title: "bestseller", property: { range: "#Book" } },
					],
				},
				{ "@id": "#Book", title: "Book", supportedProperty: [] },
			],
		};
		const skip = ["Book"];
		const related = generateTypes(shop, relations, false, { skip });

		assert.match(
			generateTypes(shop),
			/BookCreated[^]*ShopBook[^]*BookFilters[^]*BookSort[^]*BookResource[^]*ShopBookResource[^]*\tchildren: \{\n\t\tbooks: ShopBookResource;/,
		);
		assert.doesNotMatch(
			generateTypes(shop, undefined, false, { skip }),
			/Book|children/,
		);
		assert.doesNotMatch(related, /Book(?!Iri)|children/);
		assert.match(
			related,
			/export type BookIri = Iri<"books", string \| number>;\n\nexport type ShopIri = [^]*\treadonly bestseller: BookIri;\n/,
		);
		assert.match(
			generateTypes(shop, undefined, false, {
				types: { ShopIri: "BookIri | Iri<'shops'>", "Tag.label": "ShopIri" },
				skip: ["Book", "Shop"],
			}),
			/export type BookIri = Iri<"books", string \| number>;\n\nexport type ShopIri = BookIri \| Iri<'shops'>;\n\nexport type TagIri = /,
		);
		assert.match(
			generateTypes(openApi, hydraDocument, false, { skip: ["Author"] }),
			/\tauthor: AuthorIri;\n/,
		);
		assert.throws(
			() =>
				generateTypes(shop, relations, false, { skip: ["Book", "BookIri"] }),
			{ message: "Kept types use skipped ones: Shop.bestseller uses BookIri" },
		);
		assert.throws(
			() =>
				generateTypes(shop, undefined, false, {
					rename: { BookCreated: "NewBook" },
					skip,
				}),
			{
				message:
					'"skip" leaves out what the config changes: BookCreated with Book',
			},
		);
		assert.throws(
			() =>
				generateTypes(shop, undefined, false, {
					types: { "ShopBook.shelf": "number", "Book.title.length": "5" },
					skip: ["Book", "Book.title"],
				}),
			{
				message:
					'"skip" leaves out what the config changes: ShopBook.shelf with Book, Book.title.length with Book',
			},
		);
		assert.throws(
			() => generateTypes(shop, undefined, false, { skip: ["ShopBook"] }),
			{
				message:
					"Kept types use skipped ones: ShopBookResource.collection uses ShopBook",
			},
		);
	});

	test("should read a name that a generated type and a new name share as the generated one", () => {
		const generated = generateTypes(openApi, hydraDocument, false, {
			rename: {
				Note: "Book",
				NoteIri: "BookIri",
				NoteResource: "BookResource",
			},
			types: { "Note.text": "'memo'" },
			skip: ["Book", "BookIri"],
		});

		assert.doesNotMatch(generated, /isbn|Note/);
		assert.match(
			generated,
			/export type BookIri = Iri<`api\/authors\/\$\{string\}\/notes`, string \| number>;\nexport type Book = \{\n\treadonly text: 'memo';\n\treadonly author: AuthorIri;\n\};\n\/\/ As a service: entityServiceBuilder<BookResource>\(api, `\/api\/authors\/\$\{id\}\/notes`\)\nexport type BookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\};/,
		);
	});

	test("should read the names a hand-written type holds in a template, and none in a comment or after a dot", () => {
		const types = {
			"Article.slug": "`${NoteIri}/slug`",
			"Log.message": "string /* not NoteIri */",
			"Log.author.name": "string // not NoteIri, it doesn't count",
			"Book.title": 'import("./notes").NoteIri | [...Author[]]',
		};

		assert.match(
			generateTypes(openApi, hydraDocument, false, {
				rename: { NoteIri: "MemoIri" },
				types,
			}),
			/\treadonly slug: `\$\{MemoIri\}\/slug`;\n[^]*\treadonly message: string \/\* not NoteIri \*\/;\n/,
		);
		assert.match(
			generateTypes(openApi, hydraDocument, false, {
				rename: { NoteIri: "MemoIri", Author: "Writer" },
				types,
			}),
			/\ttitle: import\("\.\/notes"\)\.NoteIri \| \[\.\.\.Writer\[\]\];\n/,
		);
		assert.throws(
			() =>
				generateTypes(openApi, hydraDocument, false, {
					types,
					skip: ["Note", "NoteIri"],
				}),
			{ message: "Kept types use skipped ones: Article.slug uses NoteIri" },
		);
		assert.match(
			generateTypes(openApi, hydraDocument, false, {
				types: { Author: "{\n// not NoteIri\n\tname: string;\n}" },
				skip: ["Note", "NoteIri"],
			}),
			/export type Author = \{\n\/\/ not NoteIri\n\tname: string;\n\};/,
		);
	});

	test("should keep a value that ends like an object in a relation written on one line, and name the property of that relation that uses a skipped type", () => {
		const pets: OpenApiDocument = {
			paths: {
				"/pets/{id}": item("Pet.jsonld"),
				"/owners/{id}": item("Owner.jsonld"),
				"/towns/{id}": item("Town.jsonld"),
			},
			components: {
				schemas: {
					"Pet.jsonld": {
						type: "object",
						properties: {
							owner: reference("Owner.jsonld"),
							home: {
								anyOf: [
									{ properties: { town: reference("Town.jsonld") } },
									{ properties: { town: reference("Town.jsonld"), floor: {} } },
								],
							},
						},
					},
					"Owner.jsonld": {
						type: "object",
						properties: {
							mood: { type: "string", enum: ["a; }", "b"] },
							town: reference("Town.jsonld"),
							friend: iri,
						},
					},
					"Town.jsonld": { type: "object", properties: {} },
				},
			},
		};

		const friends = {
			supportedClass: [
				{
					"@id": "#Owner",
					title: "Owner",
					supportedProperty: [
						{ title: "friend", property: { range: "#Owner" } },
					],
				},
			],
		};

		assert.match(
			generateTypes(pets, friends, false, {
				skip: ["Pet.owner.town", "Pet.owner.friend"],
			}),
			/\treadonly owner: Embedded<\{ mood: "a; \}" \| "b" \}, OwnerIri>;\n/,
		);
		assert.throws(
			() => generateTypes(pets, friends, false, { skip: ["TownIri"] }),
			{
				message:
					"Kept types use skipped ones: Owner.town uses TownIri, Pet.owner.town uses TownIri, Pet.home.town uses TownIri",
			},
		);
		assert.throws(
			() =>
				generateTypes(pets, friends, false, { skip: ["Owner", "OwnerIri"] }),
			{ message: "Kept types use skipped ones: Pet.owner uses OwnerIri" },
		);
		assert.throws(
			() =>
				generateTypes(pets, friends, false, {
					skip: ["Owner", "OwnerIri", "Town", "TownIri"],
				}),
			{
				message:
					"Kept types use skipped ones: Pet.home.town uses TownIri, Pet.owner uses OwnerIri",
			},
		);
	});

	test("should read the required list of an object that is only taken, and leave out one that is not a list", () => {
		const size = { width: { type: "integer" }, credit: { type: "string" } };
		const generated = generateTypes({
			paths: {
				"/reports/{id}": item("Report.jsonld"),
				"/reports/run": { post: { requestBody: content("ReportInput") } },
			},
			components: {
				schemas: {
					"Report.jsonld": {
						type: "object",
						properties: {
							cover: {
								type: "object",
								properties: size,
								required: true as unknown as string[],
							},
						},
					},
					ReportInput: {
						type: "object",
						properties: {
							cover: { type: "object", properties: size, required: ["width"] },
						},
					},
				},
			},
		});

		assert.match(
			generated,
			/export type ReportInput = \{\n\tcover: \{\n\t\twidth: number;\n\t\tcredit\?: string;\n\t\};\n\};/,
		);
		assert.match(
			generated,
			/export type Report = \{\n\treadonly cover: \{\n\t\twidth: number;\n\t\tcredit: string;\n\t\};\n\};/,
		);
	});

	test("should write the filters and the sorting of a collection from its query parameters", () => {
		const query = (name: string, schema: object, place = "query") => ({
			name,
			in: place,
			schema,
		});
		const text = { type: "string" };
		const direction = { type: "string", enum: ["asc", "desc"] };
		const formats = { type: "string", enum: ["hardcover", "paperback"] };
		const dates = { anyOf: [{ format: "date" }, { format: "date-time" }] };
		const filtered: OpenApiDocument = {
			paths: {
				"/books": {
					get: {
						...listed("Book.jsonld").get,
						parameters: [
							query("page", { type: "integer", default: 1 }),
							query("itemsPerPage", { type: "integer" }),
							query("pagination", { type: "boolean" }),
							query("properties[]", { type: "array", items: text }),
							query("properties[shelf][]", { type: "array", items: text }),
							query("shelfId", { type: "integer" }, "path"),
							query("X-Tenant", text, "header"),
							query("isbn", text),
							query("isbn[]", { type: "array", items: text }),
							query("title", text),
							query("publishedAt[before]", text),
							query("publishedAt[after]", text),
							query("available", { type: "boolean" }),
							query("pages", { type: "integer" }),
							query("pages[]", { type: "array", items: { type: "integer" } }),
							query("pages[between]", text),
							query("pages[gt]", text),
							query("exists[subtitle]", { type: "boolean" }),
							query("format", formats),
							query("format[]", { type: "array", items: formats }),
							query("shelf.name", text),
							query("owner[team][]", {
								type: "array",
								items: { type: "integer" },
							}),
							query("order[title]", direction),
							query("order[shelf.name]", direction),
							query("order[order[title]]", direction),
							query("order", text),
							query("tags[][name]", text),
							query("!status", text),
							query("!status[]", { type: "array", items: text }),
							query("!!shelf.name", text),
							query("!!!label", text),
							query("price[!gt]", text),
							query("published", dates),
							query("published[]", dates),
						],
					},
				},
				"/books/{id}": item("Book.jsonld"),
				"/shelves/{shelfId}/books": {
					get: {
						...listed("Book.jsonld").get,
						parameters: [
							query("isbn", text),
							query("keyword", text),
							query("order[position]", direction),
						],
					},
				},
				"/shelves": listed("Shelf.jsonld"),
				"/shelves/{id}": item("Shelf.jsonld"),
				"/libraries/{libraryId}/shelves": listed("Shelf.jsonld"),
			},
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: { title: { type: "string" } },
					},
					"Shelf.jsonld": {
						type: "object",
						properties: { label: { type: "string" } },
					},
				},
			},
		};
		const generated = generateTypes(filtered);

		assert.match(
			generated,
			/\/\/ As a service: entityServiceBuilder<BookResource>\(api, "\/books"\)\nexport type BookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tfilters: BookFilters;\n\tsortBy: BookSort;\n\};\n/,
		);
		assert.ok(
			generated.includes(`export type BookFilters = {
	isbn?: string | string[];
	title?: string;
	publishedAt?: {
		before?: string;
		after?: string;
	};
	available?: boolean;
	pages?: number | number[] | {
		between?: string;
		gt?: string;
	};
	exists?: {
		subtitle?: boolean;
	};
	format?: "hardcover" | "paperback" | ("hardcover" | "paperback")[];
	"shelf.name"?: string;
	owner?: {
		team?: number[];
	};
	order?: string;
	"!status"?: string | string[];
	"!!shelf.name"?: string;
	published?: string | string[];
};
/** Filters of GET /shelves/{shelfId}/books. */
export type ShelfBookFilters = {
	isbn?: string;
	keyword?: string;
};
export type BookSort = "title" | "shelf.name";
/** Sorting of GET /shelves/{shelfId}/books. */
export type ShelfBookSort = "position";
`),
		);
		const books = filtered.paths?.["/books"]?.get;
		const reordered = generateTypes({
			...filtered,
			paths: {
				...filtered.paths,
				"/archive/books": {
					get: {
						...books,
						parameters: [...(books?.parameters ?? [])].reverse(),
					},
				},
			},
		});
		assert.match(
			reordered,
			/\/\*\* Filters of GET \/books, GET \/archive\/books\. \*\/\nexport type BookFilters = \{\n\tisbn\?: string \| string\[\];\n/,
		);
		assert.match(
			reordered,
			/\/\*\* Sorting of GET \/books, GET \/archive\/books\. \*\/\nexport type BookSort = "title" \| "shelf\.name";\n/,
		);
		assert.doesNotMatch(reordered, /BookArchive/);
		assert.ok(
			generated.includes(`export type ShelfIri = Iri<"shelves", string | number>;
export type Shelf = {
	readonly label: string;
};
/** Filters of GET /shelves, GET /libraries/{libraryId}/shelves. */
export type ShelfFilters = {};
/** Sorting of GET /shelves, GET /libraries/{libraryId}/shelves. */
export type ShelfSort = never;
// As a service: entityServiceBuilder<ShelfResource>(api, "/shelves")
export type ShelfResource = {
	iri: ShelfIri;
	model: Shelf;
	filters: ShelfFilters;
	sortBy: ShelfSort;
	children: {
		books: ShelfBookResource;
	};
};
`),
		);
		assert.doesNotMatch(generated, /tags|label"|price/);
	});

	test("should give a collection that returns another class to its resource, and leave out what a filter cannot hold", () => {
		const text = { type: "string" };
		const parameters = [
			{ name: "title", in: "query", schema: text },
			{ name: "range[constructor]", in: "query", schema: text },
			{ name: "__proto__", in: "query", schema: text },
			{ name: "page[size]", in: "query", schema: text },
			{ name: "properties[type]", in: "query", schema: text },
			{ name: "tags[]", in: "query", schema: reference("Tags") },
			{ name: "price[gt]", in: "query", schema: text },
			{ name: "order[title]", in: "query", schema: text },
		];
		const output: OpenApiDocument = {
			paths: {
				"/books": {
					get: { ...listed("Book.BookOutput.jsonld").get, parameters },
				},
				"/books/{id}": item("Book.jsonld"),
				"/books/stats": {
					get: {
						...listed("Book.BookStats.jsonld").get,
						parameters: [{ name: "year", in: "query", schema: text }],
					},
				},
			},
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: { title: { type: "string" } },
					},
					"Book.BookOutput.jsonld": {
						type: "object",
						properties: { label: { type: "string" } },
					},
					"Book.BookStats.jsonld": {
						type: "object",
						properties: { count: { type: "integer" } },
					},
					Tags: { type: "array", items: { type: "string" } },
				},
			},
		};
		const generated = generateTypes(output, undefined, false, {
			skip: ["BookFilters.price.gt"],
		});

		assert.match(
			generated,
			/export type BookResource = \{\n\tiri: BookIri;\n\tmodel: Book;\n\tfilters: BookFilters;\n\tsortBy: BookSort;\n\};/,
		);
		assert.ok(
			generated.includes(`export type BookFilters = {
	title?: string;
	page?: {
		size?: string;
	};
	properties?: {
		type?: string;
	};
	tags?: string[];
};
export type BookSort = "title";
`),
		);
		assert.doesNotMatch(generated, /year|constructor|__proto__|price/);
	});

	test("should name the types of a route under another path after that route", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const nested: OpenApiDocument = {
			paths: {
				"/companies": listed("Company.jsonld"),
				"/companies/{id}": item("Company.jsonld"),
				"/users": listed("User.jsonld"),
				"/users/{id}": item("User.jsonld"),
				"/companies/{companyId}/users": {
					get: {
						...listed("User.jsonld-company.user.read").get,
						parameters: [{ name: "role", in: "query" }],
					},
				},
				"/companies/{companyId}/users/{id}": item(
					"User.jsonld-company.user.read",
				),
				"/admin/users": listed("User.jsonld-admin"),
				"/teams/{teamId}/users": listed("User.jsonld-user.card"),
				"/offices/{officeId}/users": listed("User.jsonld-user.card"),
				"/invitations/users": {
					post: {
						requestBody: content("User-user.invite"),
						responses: { "201": content("User.jsonld") },
					},
				},
				"/admin/invitations": {
					post: {
						requestBody: content("User-user.invite"),
						responses: { "201": content("User.jsonld") },
					},
				},
			},
			components: {
				schemas: {
					"Company.jsonld": shape("name"),
					"User.jsonld": shape("name", "email"),
					"User.jsonld-company.user.read": shape("name", "role"),
					"User.jsonld-admin": shape("name", "email", "lastLogin"),
					"User.jsonld-user.card": shape("name"),
					"User-user.invite": shape("email", "message"),
				},
			},
		};
		const declared = generateTypes(nested)
			.split("\n")
			.filter((line) =>
				/^(\/\*\*|export type (?!Company(Resource|Iri|Filters|Sort)? ))/.test(
					line,
				),
			)
			.map((line) => line.replace(/ =.*$/, ""));

		assert.deepEqual(declared, [
			"export type UserIri",
			"export type User",
			"/** Returned by GET /admin/users. */",
			"export type AdminUser",
			"/** Returned by GET /companies/{companyId}/users, GET /companies/{companyId}/users/{id}. */",
			"export type CompanyUser",
			"/** Returned by GET /offices/{officeId}/users. */",
			"export type OfficeUser",
			"/** Returned by GET /teams/{teamId}/users. */",
			"export type TeamUser",
			"/** Taken by POST /admin/invitations. */",
			"export type UserAdminInvitationsBody",
			"/** Taken by POST /invitations/users. */",
			"export type InvitationsUserBody",
			"/** Filters of GET /users, GET /admin/users, GET /offices/{officeId}/users, GET /teams/{teamId}/users. */",
			"export type UserFilters",
			"/** Filters of GET /companies/{companyId}/users. */",
			"export type CompanyUserFilters",
			"/** Sorting of GET /users, GET /admin/users, GET /companies/{companyId}/users, GET /offices/{officeId}/users, GET /teams/{teamId}/users. */",
			"export type UserSort",
			"export type UserResource",
			"export type AdminUserResource",
			"export type OfficeUserResource",
			"export type TeamUserResource",
			"export type CompanyUserResource",
		]);
		assert.ok(
			generateTypes(nested)
				.includes(`// As a service: entityServiceBuilder<CompanyResource>(api, "/companies").sub(companyId, "users")
export type CompanyUserResource = {
	iri: UserIri;
	model: CompanyUser;
	filters: CompanyUserFilters;
	sortBy: UserSort;
};
`),
		);
		assert.match(
			generateTypes(nested),
			/export type CompanyUserFilters = \{\n\trole\?: string;\n\};/,
		);
		assert.match(
			generateTypes(nested),
			/export type TeamUser = OfficeUser;\n[^]*export type InvitationsUserBody = UserAdminInvitationsBody;\n/,
		);
	});

	test("should give the resource type of a route the body and the empty answer of its writes", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const role = [{ name: "role", in: "query", schema: text }];
		const written = (body: string) => ({
			requestBody: content(body),
			responses: { "204": {} },
		});
		const team: OpenApiDocument = {
			paths: {
				"/companies": listed("Company.jsonld"),
				"/companies/{id}": item("Company.jsonld"),
				"/users": { ...listed("User.jsonld"), post: written("User-write") },
				"/users/{id}": item("User.jsonld"),
				"/companies/{companyId}/users": {
					get: { ...listed("User.jsonld").get, parameters: role },
					post: written("User-write"),
				},
				"/offices/{officeId}/users": {
					get: {
						...listed("User.jsonld").get,
						parameters: [{ name: "floor", in: "query", schema: text }],
					},
				},
				"/archive/users": {
					...listed("User.jsonld"),
					post: {
						...taking(listOf(reference("User-write"))),
						responses: { "201": content("User.jsonld") },
					},
				},
				"/archive/users/{id}": { patch: written("User-archive") },
				"/imports/users": {
					...listed("User.jsonld"),
					post: taking({ type: "object" }, "multipart/form-data"),
				},
				"/imports/users/{id}": { patch: taking(reference("User-room")) },
				"/rooms/{roomId}/users": {
					...listed("User.jsonld"),
					post: written("User-write"),
				},
				"/rooms/{roomId}/users/{id}": {
					patch: {
						requestBody: content("User-room"),
						responses: { "200": content("User.jsonld") },
					},
				},
				"/teams/{teamId}/users": {
					...listed("User.jsonld"),
					post: {
						requestBody: content("User-invite"),
						responses: { "201": content("User.jsonld") },
					},
				},
				"/admin/users": listed("User.jsonld-admin"),
				"/admin/users/{id}": {
					...item("User.jsonld-admin"),
					patch: written("User-admin"),
				},
				"/support/users": listed("User.jsonld-support"),
				"/support/users/{id}": {
					...item("User.jsonld-support"),
					patch: written("User-support"),
				},
			},
			components: {
				schemas: {
					"Company.jsonld": shape("name"),
					"User.jsonld": shape("name"),
					"User-write": shape("name", "plainPassword"),
					"User-invite": shape("email"),
					"User-archive": shape("archivedAt"),
					"User-room": shape("seat"),
					"User.jsonld-admin": shape("name", "disabled"),
					"User-admin": shape("disabled", "resetToken"),
					"User.jsonld-support": shape("name", "locked"),
					"User-support": shape("locked"),
				},
			},
		};
		const generated = generateTypes(team);

		assert.doesNotMatch(
			generateTypes(team, undefined, false, { skip: ["AdminUser"] }),
			/AdminUser/,
		);
		assert.match(
			generated,
			/export type UserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: UserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/export type CompanyUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: UserBody;\n\tfilters: CompanyUserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/export type OfficeUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: UserBody;\n\tfilters: OfficeUserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/export type ArchiveUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: ArchiveUserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/export type ImportsUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: ImportsUserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\};/,
		);
		assert.match(
			generated,
			/export type RoomUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: UserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\};/,
		);
		assert.match(
			generated,
			/export type TeamUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tbody: TeamUserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\};/,
		);
		assert.match(
			generated,
			/export type AdminUserBody = WriteBody<AdminUser> & \{\n\tresetToken\?: string;\n\};\n/,
		);
		assert.match(
			generated,
			/export type AdminUserResource = \{\n\tiri: UserIri;\n\tmodel: AdminUser;\n\tbody: AdminUserBody;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/export type SupportUser = \{\n\treadonly name: string;\n\tlocked: string;\n\};/,
		);
		assert.match(
			generated,
			/export type SupportUserResource = \{\n\tiri: UserIri;\n\tmodel: SupportUser;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\toutput: false;\n\};/,
		);
	});

	test("should give a route a resource type when it cannot share the one of its resource", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const created = (status: string) => ({
			requestBody: content("Task.jsonld"),
			responses: { [status]: status === "204" ? {} : content("Task.jsonld") },
		});
		const generated = generateTypes({
			paths: {
				"/users": listed("User.jsonld-list"),
				"/users/{id}": item("User.jsonld"),
				"/companies": listed("Company.jsonld"),
				"/companies/{id}": item("Company.jsonld"),
				"/companies/{companyId}/users": listed("User.jsonld"),
				"/tasks": { ...listed("Task.jsonld"), post: created("201") },
				"/tasks/{id}": item("Task.jsonld"),
				"/companies/{companyId}/tasks": {
					...listed("Task.jsonld"),
					post: created("204"),
				},
				"/notes/{id}": item("Note.jsonld"),
				"/notes/{noteId}/comments": listed("Comment.jsonld-note"),
				"/comments/{id}": item("Comment.jsonld"),
			},
			components: {
				schemas: {
					"User.jsonld-list": shape("name"),
					"User.jsonld": shape("name", "email"),
					"Company.jsonld": shape("name"),
					"Task.jsonld": shape("title"),
					"Note.jsonld": shape("text"),
					"Comment.jsonld": shape("text", "author"),
					"Comment.jsonld-note": shape("text"),
				},
			},
		});

		assert.match(
			generated,
			/export type UserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tcollection: UserList;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\};\n\/\/ As a service: entityServiceBuilder<CompanyResource>\(api, "\/companies"\)\.sub\(companyId, "users"\)\nexport type CompanyUserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\};/,
		);
		assert.match(
			generated,
			/export type CompanyTaskResource = \{\n\tiri: TaskIri;\n\tmodel: Task;\n\tfilters: TaskFilters;\n\tsortBy: TaskSort;\n\toutput: false;\n\};/,
		);
		assert.match(
			generated,
			/\tchildren: \{\n\t\ttasks: CompanyTaskResource;\n\t\tusers: CompanyUserResource;\n\t\};/,
		);
		assert.match(
			generated,
			/\/\/ As a service: entityServiceBuilder<NoteResource>\(api, "\/notes"\)\.sub\(noteId, "comments"\)\nexport type NoteCommentResource = /,
		);
	});

	test("should list a collection under an item in the type of the route that item is read on", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const nested: OpenApiDocument = {
			paths: {
				"/boxes": listed("Box.jsonld"),
				"/boxes/{boxId}/tasks": listed("Task.jsonld"),
				"/users": listed("User.jsonld"),
				"/users/{id}": item("User.jsonld"),
				"/admin/users": listed("User.jsonld"),
				"/admin/users/{id}": item("User.jsonld-admin"),
				"/tasks": listed("Task.jsonld"),
				"/tasks/{id}": item("Task.jsonld"),
				"/users/{userId}/tasks": listed("Task.jsonld"),
				"/admin/users/{userId}/tasks": listed("Task.jsonld-admin"),
				"/admin/users/{userId}/user-notes": listed("Note.jsonld"),
				"/notes/{id}": item("Note.jsonld"),
				"/users/{userId}/tasks/{taskId}/notes": listed("Note.jsonld"),
			},
			components: {
				schemas: {
					"Box.jsonld": shape("size"),
					"User.jsonld": shape("name"),
					"User.jsonld-admin": shape("name", "lastLogin"),
					"Task.jsonld": shape("title"),
					"Task.jsonld-admin": shape("title", "cost"),
					"Note.jsonld": shape("text"),
				},
			},
		};
		const generated = generateTypes(nested);

		assert.ok(
			generated.includes(`// As a service: entityServiceBuilder<UserResource>(api, "/users")
export type UserResource = {
	iri: UserIri;
	model: User;
	filters: UserFilters;
	sortBy: UserSort;
	children: {
		tasks: TaskResource;
	};
};
`),
		);
		assert.ok(
			generated.includes(`// As a service: entityServiceBuilder<AdminUserResource>(api, "/admin/users")
export type AdminUserResource = {
	iri: UserIri;
	model: AdminUser;
	collection: User;
	filters: UserFilters;
	sortBy: UserSort;
	children: {
		tasks: AdminUserTaskResource;
		"user-notes": NoteResource;
	};
};
`),
		);
		assert.match(
			generated,
			/\/\/ As a service: entityServiceBuilder<AdminUserResource>\(api, "\/admin\/users"\)\.sub\(userId, "tasks"\)\nexport type AdminUserTaskResource = /,
		);
		assert.doesNotMatch(generated, /\tnotes: /);
		assert.doesNotMatch(
			generated,
			/export type BoxResource = \{(?:\n\t.*)*children/,
		);

		const shared = generateTypes({
			...nested,
			paths: {
				...nested.paths,
				"/tasks/{taskId}/users": listed("User.jsonld"),
			},
		});

		assert.match(
			shared,
			/export type TaskResource = \{\n\tiri: TaskIri;\n\tmodel: Task;\n\tfilters: TaskFilters;\n\tsortBy: TaskSort;\n\tchildren: \{\n\t\tusers: UserResource;\n\t\};\n\};/,
		);

		const named = generateTypes({
			...nested,
			paths: {
				...nested.paths,
				"/tasks/{new}/users": listed("User.jsonld"),
				"/boxes/{2nd}/{Task}/users": listed("User.jsonld-admin"),
			},
		});

		assert.match(named, /api, `\/boxes\/\$\{_2nd\}\/\$\{taskId\}\/users`\)/);
		assert.throws(
			() =>
				generateTypes(nested, undefined, false, {
					types: {
						"AdminUserResource.children": "{}",
						"AdminUserResource.children.tasks": "TaskResource",
					},
				}),
			/no type or property named AdminUserResource\.children\.tasks/,
		);

		const rewritten = generateTypes(nested, undefined, false, {
			types: {
				"AdminUserResource.children": "{ tasks: AdminUserTaskResource }",
				"UserResource.children.archives": "TaskResource",
			},
		});

		assert.match(
			rewritten,
			/\/\/ As a service: entityServiceBuilder<AdminUserTaskResource>\(api, `\/admin\/users\/\$\{userId\}\/tasks`\)\nexport type AdminUserTaskResource = /,
		);
		assert.match(
			rewritten,
			/\tchildren: \{\n\t\ttasks: TaskResource;\n\t\tarchives: TaskResource;\n\t\};/,
		);

		["AdminUserResource", "AdminUserResource.children"].forEach((skipped) =>
			assert.doesNotMatch(
				generateTypes(nested, undefined, false, { skip: [skipped] }),
				/children: \{\n\t\ttasks: AdminUserTaskResource|\.sub\(userId, "tasks"\)/,
			),
		);
		assert.throws(
			() =>
				generateTypes(nested, undefined, false, {
					types: { "UserResource.children.tasks.model": "Task" },
				}),
			/no type or property named UserResource\.children\.tasks\.model/,
		);

		const changed = generateTypes(nested, undefined, false, {
			types: {
				"AdminUserResource.children.tasks?": "{ iri: TaskIri; model: object }",
			},
			skip: [
				"AdminUserResource.children.user-notes",
				"UserResource.sortBy",
				"Task",
			],
		});

		assert.match(
			changed,
			/export type AdminUserResource = \{\n\tiri: UserIri;\n\tmodel: AdminUser;\n\tcollection: User;\n\tfilters: UserFilters;\n\tsortBy: UserSort;\n\tchildren: \{\n\t\ttasks\?: \{ iri: TaskIri; model: object \};\n\t\};\n\};/,
		);
		assert.match(changed, /export type TaskIri = /);
		assert.doesNotMatch(changed, /Task(?!Iri)/);
		assert.match(
			changed,
			/export type UserResource = \{\n\tiri: UserIri;\n\tmodel: User;\n\tfilters: UserFilters;\n\};/,
		);
		assert.throws(
			() =>
				generateTypes(nested, undefined, false, { skip: ["UserResource.iri"] }),
			/A resource type cannot lose its iri or its model: UserResource\.iri/,
		);
	});

	test("should keep the name of a route for a type that can bear it, whatever the order of the paths", () => {
		const text = { type: "string" };
		const shape = (...names: string[]) => ({
			type: "object",
			properties: Object.fromEntries(names.map((name) => [name, text])),
		});
		const role = [{ name: "role", in: "query", schema: text }];
		const paths = Object.entries({
			"/companies": listed("Company.jsonld"),
			"/companies/{id}": item("Company.jsonld"),
			"/users": listed("User.jsonld"),
			"/users/{id}": item("User.jsonld"),
			"/companies/{companyId}/users": {
				get: { ...listed("User.jsonld-user.list").get, parameters: role },
			},
			"/user_search": listed("User.jsonld-users.list"),
			"/users/companies": {
				get: {
					...listed("User.jsonld").get,
					parameters: [{ name: "company", in: "query", schema: text }],
				},
			},
			"/company_users": listed("CompanyUser.jsonld"),
			"/company_users/{id}": item("CompanyUser.jsonld"),
			"/2024/users": {
				get: { ...listed("User.jsonld-archive").get, parameters: role },
			},
		});
		const schemas = {
			"Company.jsonld": shape("name"),
			"User.jsonld": shape("name", "email"),
			"User.jsonld-user.list": shape("name"),
			"User.jsonld-users.list": shape("email"),
			"CompanyUser.jsonld": shape("since"),
			"User.jsonld-archive": shape("name", "year"),
		};
		const outputs = new Set(
			paths.map((_, shift) => {
				const rotated = [...paths.slice(shift), ...paths.slice(0, shift)];
				return generateTypes({
					paths: Object.fromEntries(shift % 2 ? rotated.reverse() : rotated),
					components: { schemas },
				});
			}),
		);
		const [generated] = outputs;

		assert.equal(outputs.size, 1);
		assert.match(
			generated,
			/export type CompanyUserResource = \{\n\tiri: CompanyUserIri;\n\tmodel: CompanyUser;\n\tfilters: CompanyUserFilters;\n\tsortBy: CompanyUserSort;\n\};/,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/2024\/users\. \*\/\nexport type User2024 = /,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/companies\/\{companyId\}\/users\. \*\/\nexport type UserCompany = /,
		);
		assert.match(
			generated,
			/\/\*\* Returned by GET \/user_search\. \*\/\nexport type UserSearch = /,
		);
		assert.match(
			generated,
			/\/\*\* Filters of GET \/2024\/users\. \*\/\nexport type User2024Filters = \{\n\trole\?: string;\n\};\n\/\*\* Filters of GET \/companies\/\{companyId\}\/users\. \*\/\nexport type UserCompanyFilters = User2024Filters;/,
		);
		assert.match(
			generated,
			/export type UserCompaniesFilters = \{\n\tcompany\?: string;\n\};/,
		);
	});

	test("should apply the config to the filters and the sorting, and keep a name that is taken", () => {
		const parameters = [
			{ name: "isbn", in: "query", schema: { type: "string" } },
			{ name: "price[gt]", in: "query", schema: { type: "string" } },
			{ name: "price[lt]", in: "query", schema: { type: "string" } },
			{ name: "order[title]", in: "query", schema: { type: "string" } },
		];
		const filtered: OpenApiDocument = {
			paths: {
				"/books": {
					get: { ...listed("Book.jsonld").get, parameters },
					post: { responses: { "201": content("BookFilters") } },
				},
				"/books/{id}": item("Book.jsonld"),
			},
			components: {
				schemas: {
					"Book.jsonld": {
						type: "object",
						properties: { title: { type: "string" } },
					},
					BookFilters: {
						type: "object",
						properties: { saved: { type: "boolean" } },
					},
				},
			},
		};
		const plain = generateTypes(filtered);
		const changed = generateTypes(filtered, undefined, false, {
			rename: { BookFilters2: "BookQuery" },
			types: {
				"BookQuery.price.gt": "number",
				"BookResource.pagination": '"partial"',
			},
			skip: ["BookFilters2.price.lt", "BookSort"],
		});

		assert.match(
			plain,
			/model: Book;\n\tfilters: BookFilters2;\n\tsortBy: BookSort;\n\};/,
		);
		assert.match(plain, /export type BookFilters = \{\n\tsaved: boolean;\n\};/);
		assert.match(plain, /export type BookSort = "title";\n/);
		assert.match(
			changed,
			/model: Book;\n\tfilters: BookQuery;\n\tpagination: "partial";\n\};/,
		);
		assert.ok(
			changed.includes(`export type BookQuery = {
	isbn?: string;
	price?: {
		gt?: number;
	};
};
`),
		);
		assert.doesNotMatch(changed, /BookSort|BookFilters2/);
	});

	test("should refuse a change that matches nothing in the generated file, is empty or is made twice", () => {
		const refused = (config: Parameters<typeof generateTypes>[3]) => {
			try {
				generateTypes(openApi, hydraDocument, false, config);
			} catch (error) {
				return error instanceof Error ? error.message : String(error);
			}
		};

		assert.deepEqual(
			[
				refused({ rename: { Autor: "Writer" } }),
				refused({ rename: { Note: "Memo" }, skip: ["Note", "NoteIri"] }),
				refused({
					types: { "Article.titel": "string" },
					skip: ["Article.seo.keyword"],
				}),
				refused({ types: { Note: "{}", "Note.text": "string" } }),
				refused({ skip: ["Article.seo.keyword"] }),
				refused({ rename: { Note: "my note" } }),
				refused({ rename: { Note: "Book" } }),
				refused({ types: { "Note.text": " " } }),
				refused({ types: { "Note.text": "string", "Note.text?": "string" } }),
				refused({ types: { "Note.text": "string" }, skip: ["Note.text"] }),
			],
			[
				"The generated file has no type or property named Autor",
				"The config changes Note more than once",
				"The generated file has no type or property named Article.titel, Article.seo.keyword",
				"The generated file has no type or property named Note.text",
				"The generated file has no type or property named Article.seo.keyword",
				'"my note" is not a valid type name',
				"Two generated types are named Book",
				"The type of Note.text is empty",
				"The config changes Note.text more than once",
				"The config changes Note.text more than once",
			],
		);
	});
});
