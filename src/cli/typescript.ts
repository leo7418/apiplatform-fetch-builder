const NAMES =
	/\/\*[\s\S]*?\*\/|\/\/(?! As a service: )[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|(?<![\p{ID_Continue}$]|(?<!\.)\.)[\p{ID_Start}_$][\p{ID_Continue}$]*(?![\p{ID_Continue}$]|\??:)/gu;

const SUBSTITUTIONS = /\$\{((?:[^{}]|\{[^{}]*\})*)\}/g;

/** Changes the names of types in a text, but not its comments, its literals and its property names. */
export const mapNames = (
	text: string,
	change: (name: string) => string,
): string =>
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

export const namesIn = (text: string) => {
	const names: string[] = [];
	mapNames(text, (name) => {
		names.push(name);
		return name;
	});
	return names;
};

export const isTypeName = (name: string) =>
	/^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u.test(name);

export const propertyKey = (name: string) =>
	/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);

export const indent = (text: string) => text.replaceAll("\n", "\n\t");

export const objectOf = (lines: string[]) =>
	lines.length ? `{\n\t${indent(lines.join("\n"))}\n}` : "{}";

export const listOf = (type: string) =>
	`${type.includes(" ") ? `(${type})` : type}[]`;

export const unionOf = (types: string[]) => [...new Set(types)].join(" | ");

/** Union that a type is declared as, with one member per line when it is too long. */
export const declaredUnion = (name: string, members: string[]) => {
	const union = members.join(" | ");
	return members.length < 2 || `export type ${name} = ${union};`.length <= 80
		? union
		: `\n\t| ${members.join("\n\t| ")}`;
};

/** Path as a literal, a template when it has placeholders. */
export const pathLiteral = (
	path: string,
	valueOf: (placeholder: string) => string,
) =>
	path.includes("{")
		? `\`${path
				.replace(/[`\\]/g, "\\$&")
				.replace(
					/\{([^}]+)\}/g,
					(_, placeholder: string) => `\${${valueOf(placeholder)}}`,
				)}\``
		: JSON.stringify(path);

export const comment = (text: string) =>
	`/** ${text.replaceAll("*/", "*\\/")} */`;
