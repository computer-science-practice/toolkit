// @ts-check
// Partes de un programa de Java para colorearlo en los ejercicios: palabras del lenguaje, tipos,
// anotaciones, números, textos y comentarios. Usa las mismas clases que el código de toolkit
// (`codigo-keyword`, `codigo-type`…), así que se ve con sus colores. Lo usan las figuras de redes; Diseño y
// Programación Orientada a Objetos tiene aún su copia.

/** @typedef {{ kind: 'plain' | 'keyword' | 'type' | 'number' | 'string' | 'comment' | 'directive'; text: string }} Piece */

const KEYWORDS =
	'abstract|assert|break|case|catch|class|continue|default|do|else|enum|extends|final|finally|for|if|implements|import|instanceof|interface|new|package|private|protected|public|record|return|static|super|switch|this|throw|throws|try|var|while|yield|true|false|null';
// Los tipos primitivos y cualquier nombre que empiece por mayúscula (clases, interfaces, enumeraciones).
const TYPES = String.raw`\b(?:int|long|short|byte|double|float|char|boolean|void)\b|\b[A-Z][A-Za-z0-9_]*\b`;

const PATTERN = new RegExp(
	[
		String.raw`(?<comment>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))`,
		String.raw`(?<string>"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)`,
		String.raw`(?<directive>@[A-Za-z]\w*)`,
		`(?<keyword>\\b(?:${KEYWORDS})\\b)`,
		`(?<type>${TYPES})`,
		String.raw`(?<number>\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[lLfFdD]?\b)`,
	].join('|'),
	'g',
);

/** Las partes, en orden: juntas dan el programa tal cual. @param {string} source @returns {Piece[]} */
export function highlightJava(source) {
	/** @type {Piece[]} */
	const pieces = [];
	let at = 0;
	for (const match of source.matchAll(PATTERN)) {
		if (match.index > at) pieces.push({ kind: 'plain', text: source.slice(at, match.index) });
		const kind = /** @type {Piece['kind']} */ (Object.entries(match.groups ?? {}).find(([, text]) => text !== undefined)?.[0]);
		pieces.push({ kind, text: match[0] });
		at = match.index + match[0].length;
	}
	if (at < source.length) pieces.push({ kind: 'plain', text: source.slice(at) });
	return pieces;
}

const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** El programa coloreado, en HTML. @param {string} source */
export function javaHtml(source) {
	return highlightJava(source.trimEnd())
		.map(({ kind, text }) =>
			kind === 'plain'
				? escape(text)
				: text
						.split('\n')
						.map((part) => (part ? `<span class="codigo-${kind}">${escape(part)}</span>` : ''))
						.join('\n'),
		)
		.join('');
}
