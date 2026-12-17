// @ts-check
// Partes de un programa para colorearlo: palabras del lenguaje, números, textos y comentarios. Vale
// también con el programa a medio escribir, así que no usa las lecturas de verdad.

/** @typedef {{ kind: 'plain' | 'keyword' | 'type' | 'number' | 'string' | 'comment' | 'directive' | 'file'; text: string }} Piece */

const TYPES = {
	pseudocode: 'integer|real|char|boolean|string|record|vector|pointer',
	c: 'int|float|double|char|bool|void|enum|struct|const',
};
const KEYWORDS = {
	pseudocode: 'algorithm|end|const|type|var|if|then|else|while|do|for|to|step|and|or|not|div|mod|true|false|of|null|function|action|return|in|out|inout',
	c: 'typedef|if|else|while|do|for|switch|case|default|break|continue|return|true|false|sizeof|NULL',
};

/** @param {'pseudocode' | 'c'} language */
function pattern(language) {
	const comment = language === 'c' ? String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)` : String.raw`(?<!=\s*)\{[^}]*(?:\}|$)`;
	const directive = language === 'c' ? String.raw`(?<=^|\n)[ \t]*#[ \t]*\w+` : '(?!)';
	// El nombre de uno de los archivos de un programa (`files.js`).
	const file = language === 'c' ? String.raw`(?<=^|\n)\/\/\/\/ +[\w-]+\.[ch][ \t]*(?=\n|$)` : '(?!)';
	return new RegExp(
		[
			`(?<file>${file})`,
			`(?<comment>${comment})`,
			String.raw`(?<string>"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)`,
			`(?<directive>${directive})`,
			`(?<type>\\b(?:${TYPES[language]})\\b)`,
			`(?<keyword>\\b(?:${KEYWORDS[language]})\\b)`,
			String.raw`(?<number>\b\d+(?:\.\d*)?(?:[eE][+-]?\d+)?f?\b)`,
		].join('|'),
		'g',
	);
}

const PATTERNS = { pseudocode: pattern('pseudocode'), c: pattern('c') };

/** Las partes, en orden: juntas dan el programa tal cual. @param {string} source @param {'pseudocode' | 'c'} language @returns {Piece[]} */
export function highlight(source, language) {
	/** @type {Piece[]} */
	const pieces = [];
	let at = 0;
	for (const match of source.matchAll(PATTERNS[language])) {
		if (match.index > at) pieces.push({ kind: 'plain', text: source.slice(at, match.index) });
		const kind = /** @type {Piece['kind']} */ (Object.entries(match.groups ?? {}).find(([, text]) => text !== undefined)?.[0]);
		pieces.push({ kind, text: match[0] });
		at = match.index + match[0].length;
	}
	if (at < source.length) pieces.push({ kind: 'plain', text: source.slice(at) });
	return pieces;
}

const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** El programa coloreado en HTML, una línea por elemento. @param {string} source @param {'pseudocode' | 'c'} language */
export function highlightLines(source, language) {
	let lines = [''];
	for (const { kind, text } of highlight(source, language)) {
		// Un comentario puede ocupar varias líneas: se cierra y se vuelve a abrir en cada una.
		text.split('\n').forEach((part, index) => {
			if (index > 0) lines.push('');
			if (part) lines[lines.length - 1] += kind === 'plain' ? escape(part) : `<span class="codigo-${kind}">${escape(part)}</span>`;
		});
	}
	return lines;
}
