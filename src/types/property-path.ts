import type { SafeGetCollectionItem } from "./collection.ts";
import type { IsAny, Leaf, SecureType, Simplify } from "./internal.ts";
import type { SafeGetItem } from "./item.ts";

type Prev = [never, 0, 1, 2, 3, 4, 5];

type Dotted<K, Path> = K extends string | number
	? Path extends string | number
		? `${K}.${Path}`
		: never
	: never;

type NestedPathOf<T, Depth extends number = 3> = [Depth] extends [never]
	? never
	: IsAny<T> extends true
		? never
		: T extends Leaf
			? never
			: T extends readonly (infer U)[]
				? NestedPathOf<U, Depth>
				: T extends object
					? {
							[K in keyof SafeGetItem<T>]-?:
								| K
								| Dotted<K, NestedPathOf<SafeGetItem<T>[K], Prev[Depth]>>;
						}[keyof SafeGetItem<T>]
					: never;

type SafeRoot<T> = T extends readonly (infer U)[]
	? U
	: SafeGetCollectionItem<T>;

export type PropertyPath<T> = SecureType<
	Simplify<NestedPathOf<SafeRoot<T>>>,
	string
>;

type IsNested<T> =
	IsAny<T> extends true
		? false
		: T extends Leaf
			? false
			: T extends readonly (infer U)[]
				? IsNested<U>
				: T extends object
					? true
					: false;

type LongerPathOf<T> = T extends object
	? {
			[K in keyof SafeGetItem<T> & string]-?: true extends IsNested<
				SafeGetItem<T>[K]
			>
				? `${K}.${string}.${string}.${string}.${string}` & Record<never, never>
				: never;
		}[keyof SafeGetItem<T> & string]
	: never;

/** A path that `properties` takes: one of `PropertyPath`, or a longer one under a property that holds an object. */
export type SelectionPath<T> = PropertyPath<T> | LongerPathOf<SafeRoot<T>>;

/** A name that `sortBy` takes when the sorting of the collection is not declared: a path of the resource, or any name for a type that is not one. */
export type SortPath<T> = [PropertyPath<T>] extends [never]
	? string
	: T extends { "@type": string | string[] }
		? SelectionPath<T>
		: PropertyPath<T> | (string & {});
