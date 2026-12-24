import { type Edits } from "./edits.ts";
import { type Named } from "./names.ts";
import { comment } from "./typescript.ts";

/** Type of the file, written once the config is known. */
export type Declaration = {
	name: string;
	comment?: string | ((edits: Edits) => string);
	type: (edits: Edits) => string;
	isWritten?: (edits: Edits) => boolean;
	/** Type that an alias stands for */
	aliasOf?: string;
	/** Paths that the config cannot leave out */
	required?: string[];
};

/** Types written together: those of a resource, or an object alone. */
export type Block = {
	name: string;
	/** Name of the IRI type, for a resource */
	iri?: string;
	declarations: Declaration[];
};

/** Block of the file, with the text of the types that the config keeps. */
export type WrittenBlock = Omit<Block, "declarations"> & {
	declarations: (Declaration & { text: string })[];
};

/** Declares a type and its aliases, each with a comment that lists its routes. */
export const declareNamed = (
	{ name, names }: Named,
	heading: string,
	type: Declaration["type"],
): Declaration[] =>
	names.map((named, index) => ({
		name: named.name,
		comment: comment(`${heading} ${named.routes.join(", ")}.`),
		...(index ? { aliasOf: name, type: () => name } : { type }),
	}));
