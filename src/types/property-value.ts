import type { AnyIri, GetIri } from "./iri.ts";
import type { Embedded, Item } from "./item.ts";
import type { SelectionPath } from "./property-path.ts";
import type {
	Collection,
	PartialCollection,
	SafeGetCollectionItem,
	WithoutContext,
} from "./collection.ts";
import type {
	Head,
	IsAny,
	IsEmptyObject,
	Leaf,
	SecureType,
	Simplify,
	Tail,
	UnionToIntersection,
} from "./internal.ts";

type NonEmptyObject<T> = T extends Leaf
	? never
	: T extends object
		? IsEmptyObject<T> extends true
			? never
			: T
		: never;

type OwnIri<T> = T extends { "@id": infer I } ? I : never;

type BackReference<I, Ancestors> = I extends Ancestors ? I : never;

type ItemOrIri<T, Ancestors> =
	IsAny<T> extends true
		? T
		: [GetIri<T>] extends [never]
			? T | BackReference<OwnIri<T>, Ancestors>
			: [Exclude<Extract<T, object>, Leaf>] extends [never]
				? Exclude<T, object>
				:
						| Embedded<
								[NonEmptyObject<T>] extends [never]
									? object
									: NonEmptyObject<T>,
								GetIri<T>
						  >
						| Exclude<T, object | GetIri<T>>
						| BackReference<GetIri<T>, Ancestors>;

type WholeMember<T, HasIri> = T extends readonly (infer U)[]
	? number extends T["length"]
		? T extends
				| readonly [unknown, ...unknown[]]
				| readonly [...unknown[], unknown]
			? { [K in keyof T]: Whole<T[K]> }
			: T extends unknown[]
				? Whole<U>[]
				: readonly Whole<U>[]
		: { [K in keyof T]: Whole<T[K]> }
	: HasIri extends true
		? T extends object
			? never
			: T
		: T;

type Whole<T> =
	IsAny<T> extends true
		? T
		: WholeMember<T, [GetIri<T>] extends [never] ? false : true>;

type RelationIri<T> = GetIri<T extends readonly (infer U)[] ? U : T>;

type Heads<T, K extends string> =
	string extends Head<K>
		? string extends keyof T
			? Head<K>
			: K extends unknown
				? string extends Head<K>
					? never
					: Head<K>
				: never
		: Head<K>;

type PickedProperties<
	T,
	Names extends keyof T,
	K extends string,
	Ancestors,
	Parent,
	Self,
> = {
	[P in Names]: [Tail<Extract<K, `${P & string}.${string}`>>] extends [never]
		? Whole<T[P]>
		: DeepPick<
				T[P],
				Tail<Extract<K, `${P & string}.${string}`>>,
				Ancestors | Parent,
				T extends { "@id": infer I } ? I : Self,
				RelationIri<T[P]>
			>;
};

type DeepPick<
	T,
	K extends string,
	Ancestors = never,
	Parent = never,
	Self = never,
> = ItemOrIri<
	T extends Leaf
		? T
		: T extends readonly (infer DT)[]
			? DeepPick<DT, K, Ancestors, Parent, Self>[]
			: T extends object
				? Pick<T, Extract<keyof T, "@id" | "@type">> &
						PickedProperties<
							T,
							Heads<T, K> & Exclude<keyof T, "@id" | "@type" | "@context">,
							K,
							Ancestors,
							Parent,
							Self
						>
				: T,
	Ancestors
>;

type KeepHydra<In extends object, Out extends object> =
	In extends Item<unknown, infer I>
		? Item<Out, I>
		: In extends Collection<unknown, infer I>
			? Collection<Out, I>
			: In extends PartialCollection<unknown, infer I>
				? PartialCollection<Out, I>
				: In extends readonly unknown[]
					? Out[]
					: Out;

/** A model read without a selection: at its first level, a relation declared as its item or its IRI is the IRI. */
export type Read<T> = unknown extends T
	? T
	: { [K in keyof T]: Whole<T[K]> } & {};

type SafeRoot<T> = T extends readonly (infer U)[]
	? U
	: SafeGetCollectionItem<T>;

type Picked<Root, P extends string> = Root extends unknown
	? SecureType<UnionToIntersection<DeepPick<Root, P>>, object>
	: never;

export type PropertyValue<T extends object, P extends SelectionPath<T>> = [
	P,
] extends [never]
	? T
	: Simplify<KeepHydra<T, Picked<SafeRoot<T>, P>>>;

/** A resource with the selected properties only, as a collection or a relation carries it. */
export type Selected<
	T extends object,
	I extends AnyIri,
	P extends SelectionPath<Embedded<T, I>>,
> = WithoutContext<PropertyValue<Embedded<T, I>, P>>;
