// @ts-check
// Lectura de C: solo lo que se explica en la asignatura. Lo demás da el error `outside`, que dice que no
// está disponible aquí: no es un fallo de quien programa.

import { closest, ProgramError } from './errors.js';
import { Reader, readNumber, readQuoted, Tokens } from './lexer.js';
import { arrayC, C, nullType, pointerC, VOID } from './types.js';

/** @typedef {import('./lexer.js').Token} Token */
/** @typedef {import('./ast.js').Expression} Expression */
/** @typedef {import('./ast.js').Statement} Statement */
/** @typedef {import('./ast.js').Block} Block */
/** @typedef {import('./types.js').Type} Type */
/** @typedef {import('./errors.js').Position} Position */

const HEADERS = ['stdio.h', 'stdbool.h', 'stdlib.h', 'string.h', 'ctype.h', 'assert.h'];
const OTHER_HEADERS = ['math.h', 'limits.h', 'float.h', 'time.h', 'stdint.h', 'stddef.h', 'errno.h', 'locale.h'];

/** Palabras de C que no entran, con el nombre de qué es. @type {Record<string, string>} */
const OUTSIDE = {
	long: 'other-types', short: 'other-types', unsigned: 'other-types', signed: 'other-types',
	union: 'other-c', goto: 'other-c', static: 'other-c', extern: 'other-c', register: 'other-c', auto: 'other-c',
	volatile: 'other-c', inline: 'other-c', restrict: 'other-c',
	_Bool: 'other-types', _Complex: 'other-types', _Imaginary: 'other-types',
};
const RESERVED = new Set([
	'int', 'float', 'double', 'char', 'const', 'typedef', 'enum', 'if', 'else', 'while', 'do', 'for', 'switch', 'case', 'default',
	'break', 'continue', 'return', 'struct', 'void', 'sizeof', 'NULL', ...Object.keys(OUTSIDE),
]);

/** Lo que es del pseudocódigo y cómo se escribe en C. @type {Record<string, string>} */
const FROM_PSEUDOCODE = { ':=': '=', '<>': '!=', '≠': '!=', '≤': '<=', '≥': '>=' };
/** @type {Record<string, string>} */
const WORDS_FROM_PSEUDOCODE = { and: '&&', or: '||', not: '!', div: '/', mod: '%' };

const BINARY = [
	['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%'],
];

/**
 * Uno de los archivos de un programa (`files.js`): cuál se lee, cuáles hay y cuántas veces se ha incluido cada uno.
 * @typedef {{ file: import('./files.js').File; files: import('./files.js').File[]; included: Map<string, number> }} Unit
 */
/**
 * Lo que se lleva leído. `open`: los archivos que se están leyendo, uno dentro de otro.
 * @typedef {{ tokens: Token[]; macros: Map<string, Token[]>; includes: Set<string>; unit?: Unit; open: string[] }} Scan
 */

/** @param {string} source @param {Unit} [unit] */
function tokenize(source, unit) {
	/** @type {Scan} */
	const scanned = { tokens: [], macros: new Map(), includes: new Set(), unit, open: [] };
	const reader = unit ? readerOf(source, unit.file) : new Reader(source);
	if (unit) scanned.open.push(unit.file.name);
	scan(reader, scanned);
	const { tokens, includes } = scanned;
	tokens.push({ kind: 'end', text: '', position: reader.position, after: reader.position });
	if (unit) tokens.forEach((token, order) => (token.position = { ...token.position, order }));
	return { tokens: new Tokens(tokens, reader.source), includes };
}

/** Uno de los archivos del texto, con las líneas del texto entero. @param {string} source @param {import('./files.js').File} file */
function readerOf(source, { start, end, line }) {
	const reader = new Reader(source);
	reader.source = reader.source.slice(0, end);
	[reader.index, reader.lineStart, reader.line] = [start, start, line + 1];
	return reader;
}

/** @param {Reader} reader @param {Scan} scanned */
function scan(reader, scanned) {
	const { tokens, macros } = scanned;
	/** Los `#ifndef` sin cerrar. @type {Position[]} */
	const conditions = [];
	for (;;) {
		reader.match(/\s+/y);
		if (reader.done) break;
		const lineStart = /^\s*$/.test(reader.source.slice(reader.lineStart, reader.index));
		if (reader.peek() === '#') {
			if (!lineStart) throw new ProgramError('bad-character', reader.position, { text: '#' });
			directive(reader, scanned, conditions);
			continue;
		}
		const found = readToken(reader);
		if (found) tokens.push(...expand(found, macros));
	}
	if (conditions.length > 0) throw new ProgramError('if-unclosed', /** @type {Position} */ (conditions.at(-1)));
}

/** Un token, o nada si es un comentario. @param {Reader} reader @returns {Token | null} */
function readToken(reader) {
	const { position } = reader;
	const char = reader.peek();
	const two = reader.peek(2);
	if (two === '//') return reader.match(/[^\n]*/y), null;
	if (two === '/*') {
		if (reader.match(/\/\*[\s\S]*?\*\//y) === null) throw new ProgramError('comment-unclosed', position);
		return null;
	}
	if (char === '"' || char === "'") {
		const token = readQuoted(reader);
		if (token.kind === 'char' && Number(token.value) > 127) throw new ProgramError('char-not-ascii', position, { text: token.text });
		return token;
	}
	if (/\d/.test(char) || /^\.\d/.test(two)) return readNumber(reader, true);
	const word = reader.match(/[\p{L}_][\p{L}\p{N}_]*/uy);
	if (word !== null) {
		if (!/^\w+$/.test(word)) throw new ProgramError('name-letters', position, { text: word });
		return { kind: 'word', text: word, position, after: reader.position };
	}
	const foreign = two in FROM_PSEUDOCODE ? two : char in FROM_PSEUDOCODE ? char : null;
	if (foreign) throw new ProgramError('from-pseudocode', position, { found: foreign, use: FROM_PSEUDOCODE[foreign] });
	const sign = reader.match(/<<=|>>=|\.\.\.|\+\+|--|->|[+\-*/%&|^=!<>]=|&&|\|\||<<|>>|[+\-*/%=<>!&|^~?:;,.()[\]{}]/y);
	if (sign === null) {
		const text = String.fromCodePoint(/** @type {number} */ (reader.source.codePointAt(reader.index)));
		throw new ProgramError(text === '“' || text === '”' || text === '‘' || text === '’' ? 'curly-quotes' : 'bad-character', position, { text });
	}
	return { kind: 'sign', text: sign, position, after: reader.position };
}

/** `#include`, `#define` o la protección de un `.h`. @param {Reader} reader @param {Scan} scanned @param {Position[]} conditions */
function directive(reader, scanned, conditions) {
	const { includes, macros, unit } = scanned;
	const { position, line } = reader;
	const name = /** @type {string} */ (reader.match(/#[ \t]*\w*/y)).replace(/[ \t]/g, '');
	reader.match(/[ \t]+/y);
	if (name === '#include') {
		const written = reader.match(/<[^>\n]*>|"[^"\n]*"/y);
		const header = written?.slice(1, -1);
		if (!written || !header) throw new ProgramError('include-form', position);
		if (unit && (unit.files.some(({ name }) => name === header) || (written[0] === '"' && !HEADERS.includes(header)))) {
			tail(reader);
			return own(reader, scanned, header, written, position);
		}
		if (!HEADERS.includes(header)) {
			if (OTHER_HEADERS.includes(header)) throw new ProgramError('outside-header', position, { header });
			const guess = closest(header, HEADERS);
			throw guess ? new ProgramError('unknown-header-guess', position, { header, guess }) : new ProgramError('unknown-header', position, { header });
		}
		includes.add(header);
	} else if (name === '#define') {
		const macro = reader.match(/[A-Za-z_]\w*/y);
		if (macro === null) throw new ProgramError('define-form', position);
		if (reader.peek() === '(') throw new ProgramError('outside', position, { feature: 'macros' });
		/** @type {Token[]} */
		const value = [];
		for (;;) {
			reader.match(/[ \t]+/y);
			if (reader.done || reader.peek() === '\n') break;
			if (reader.peek(2) === '/*' || reader.peek(2) === '//') {
				readToken(reader);
				if (reader.line !== line) break;
				continue;
			}
			const token = readToken(reader);
			if (token) value.push(...expand(token, macros));
		}
		if (value[0]?.text === '=') throw new ProgramError('define-equals', value[0].position, { name: macro });
		if (value.at(-1)?.text === ';') throw new ProgramError('define-semicolon', /** @type {Token} */ (value.at(-1)).position, { name: macro });
		if (value.length === 0 && !unit) throw new ProgramError('define-form', position);
		const before = unit && macros.get(macro);
		// En C se puede repetir si es igual: pasa al incluir dos veces un archivo.
		if (before && before.map(({ text }) => text).join(' ') === value.map(({ text }) => text).join(' ')) return;
		if (macros.has(macro)) throw new ProgramError('duplicate', position, { name: macro });
		macros.set(macro, value);
		return;
	} else if (unit && (name === '#ifndef' || name === '#ifdef')) {
		const macro = reader.match(/[A-Za-z_]\w*/y);
		if (macro === null) throw new ProgramError('ifndef-form', position);
		if (macros.has(macro) === (name === '#ifdef')) conditions.push(position);
		else skipCondition(reader, position);
	} else if (unit && name === '#endif') {
		if (!conditions.pop()) throw new ProgramError('endif-alone', position);
	} else {
		throw new ProgramError('outside', position, { feature: 'preprocessor' });
	}
	tail(reader);
}

/** Detrás de una orden con `#` no va nada más, salvo un comentario. @param {Reader} reader */
function tail(reader) {
	reader.match(/[ \t]*(\/\/[^\n]*|\/\*[^\n]*?\*\/[ \t]*)?/y);
	if (!reader.done && reader.peek() !== '\n') throw new ProgramError('include-tail', reader.position, { text: reader.peek() });
}

/** Incluye un archivo del programa: es como si su texto estuviera aquí. @param {Reader} reader @param {Scan} scanned @param {string} header @param {string} written @param {Position} position */
function own(reader, scanned, header, written, position) {
	const { files, included } = /** @type {Unit} */ (scanned.unit);
	const file = files.find(({ name }) => name === header);
	if (!file) throw new ProgramError('file-missing', position, { header });
	if (written[0] === '<') throw new ProgramError('include-own', position, { header });
	if (header.endsWith('.c')) throw new ProgramError('include-source', position, { file: header });
	if (scanned.open.filter((name) => name === header).length > 1) throw new ProgramError('include-loop', position, { header });
	included.set(header, (included.get(header) ?? 0) + 1);
	scanned.open.push(header);
	scan(readerOf(reader.whole, file), scanned);
	scanned.open.pop();
}

/** Salta hasta el `#endif` que cierra una condición que no se cumple. @param {Reader} reader @param {Position} position */
function skipCondition(reader, position) {
	for (let depth = 1; ; ) {
		reader.match(/[^\n]*\n?/y);
		if (reader.done) throw new ProgramError('if-unclosed', position);
		const name = reader.match(/[ \t]*#[ \t]*\w+/y)?.replace(/\s/g, '');
		if (name === '#ifndef' || name === '#ifdef') depth++;
		if (name === '#endif' && --depth === 0) return;
	}
}

/** Cambia una constante de `#define` por lo que vale, en el sitio donde se usa. @param {Token} token @param {Map<string, Token[]>} macros */
function expand(token, macros) {
	const value = token.kind === 'word' ? macros.get(token.text) : undefined;
	return value ? value.map((part) => ({ ...part, position: token.position, after: token.after, macro: token.text })) : [token];
}

/** Un programa, o uno de sus archivos. @param {string} source @param {Unit} [unit] @returns {import('./ast.js').Program} */
export function parseC(source, unit) {
	const { tokens, includes } = tokenize(source, unit);
	return new Parser(tokens, includes, unit !== undefined).program();
}

class Parser {
	/** @param {Tokens} tokens @param {Set<string>} includes @param {boolean} part Es uno de los archivos de un programa. */
	constructor(tokens, includes, part) {
		this.part = part;
		this.tokens = tokens;
		this.includes = includes;
		/** @type {Map<string, Type>} */
		this.types = new Map(Object.entries(C).filter(([name]) => name !== 'bool'));
		if (includes.has('stdbool.h')) this.types.set('bool', C.bool);
		/** Nombres de `enum día { … }`, que se usan como `enum día`. @type {Map<string, Type>} */
		this.tags = new Map();
		/** Lo mismo, de `struct punto { … }`. @type {Map<string, Type>} */
		this.records = new Map();
		/** @type {import('./ast.js').Function[]} */
		this.functions = [];
		/** @type {import('./ast.js').Declare[]} */
		this.constants = [];
		/** @type {Type[]} */
		this.enums = [];
		/** @type {ProgramError[]} */
		this.warnings = [];
	}

	/** @returns {import('./ast.js').Program} */
	program() {
		const { tokens } = this;
		/** @type {Block | null} */
		let body = null;
		while (tokens.current.kind !== 'end') {
			const { current } = tokens;
			if (body === null && current.text === 'main') throw new ProgramError('main-type', current.position);
			if (tokens.is('void') && tokens.ahead().text === 'main') throw new ProgramError('main-type', current.position);
			if (tokens.is('typedef')) {
				this.typedef();
			} else if (tokens.is('int') && tokens.ahead().text === 'main') {
				if (body) throw new ProgramError('duplicate', tokens.ahead().position, { name: 'main' });
				body = this.main();
			} else if (this.part && tokens.is('static')) {
				// Solo se ve desde su archivo.
				tokens.next();
				if (!this.startsType()) throw new ProgramError('expected-type', tokens.missing(''), { found: tokens.current.text });
				const [functions, constants] = [this.functions.length, this.constants.length];
				this.outer();
				for (const made of [...this.functions.slice(functions), ...this.constants.slice(constants)]) made.hidden = true;
			} else if (this.startsType()) {
				this.outer();
			} else {
				throw new ProgramError(body ? 'after-main' : 'outside-main', current.position, { found: current.text });
			}
		}
		if (!body && !this.part) throw new ProgramError('no-main', { line: 1, column: 1 });
		const main = body !== null;
		body ??= { kind: 'block', position: tokens.current.position, body: [] };
		return { language: 'c', name: 'main', main, constants: this.constants, enums: this.enums, functions: this.functions, body, includes: this.includes, warnings: this.warnings, slots: 0, compound: false };
	}

	/** Algo fuera de las funciones: un tipo, una constante o una función. */
	outer() {
		const { tokens } = this;
		const { position } = tokens.current;
		const { constant, type } = this.base();
		if (tokens.accept(';')) return;
		const first = this.declarator(type, constant);
		if (tokens.is('(')) return this.function(first);
		if (!first.constant) throw new ProgramError('outside', position, { feature: 'globals' });
		this.constants.push(...this.variables(type, constant, first));
	}

	/** Lo que sigue al tipo y al nombre de una función: los parámetros y, si no es un prototipo, el bloque. @param {Declarator} first */
	function({ name, type: returns, position }) {
		const { tokens } = this;
		const params = this.parameters();
		/** @type {import('./ast.js').Function} */
		const made = { name, position, params, returns, body: null, slots: 0 };
		this.functions.push(made);
		if (tokens.accept(';')) return;
		if (!tokens.is('{')) throw tokens.missing('{');
		const unnamed = params.find((param) => param.name === '');
		if (unnamed) throw new ProgramError('expected-name', unnamed.position);
		made.body = this.block();
		made.end = tokens.previous.position;
	}

	/** @returns {import('./ast.js').Parameter[]} */
	parameters() {
		const { tokens } = this;
		tokens.expect('(');
		if (tokens.accept(')')) return [];
		if (tokens.is('void') && tokens.is(')', tokens.ahead())) return tokens.next(), tokens.next(), [];
		/** @type {import('./ast.js').Parameter[]} */
		const params = [];
		do {
			const { current } = tokens;
			if (!this.startsType()) throw new ProgramError(params.length > 0 && current.kind === 'word' ? 'param-type' : 'expected-type', tokens.missing(''), { name: current.text, found: current.text });
			const { constant, type: base } = this.base();
			const { name, type, constant: fixed, position } = this.declarator(base, constant, true);
			// Un vector se recibe como la dirección de su primera posición.
			params.push({ name, position, ...(type.kind === 'array' ? { type: { ...pointerC(/** @type {Type} */ (type.of), constant), name: arrayC(/** @type {Type} */ (type.of), null).name }, constant: false } : { type, constant: fixed }) });
		} while (tokens.accept(','));
		tokens.expect(')');
		return params;
	}

	main() {
		const { tokens } = this;
		tokens.next();
		tokens.next();
		tokens.expect('(');
		const start = tokens.index;
		while (!tokens.is(')') && !tokens.is('{') && tokens.current.kind !== 'end') tokens.next();
		const args = tokens.tokens.slice(start, tokens.index).map(({ text }) => text).join(' ');
		if (!/^(void|int \w+ , (const )?char (\* \* ?\w+|\* \w+ \[ \]))?$/.test(args)) throw new ProgramError('main-args', tokens.tokens[start].position);
		tokens.expect(')');
		if (!tokens.is('{')) throw tokens.missing('{');
		return this.block();
	}

	/** ¿Empieza aquí un tipo? */
	startsType(token = this.tokens.current) {
		if (token.kind !== 'word') return false;
		return this.types.has(token.text) || ['const', 'enum', 'struct', 'void'].includes(token.text) || OUTSIDE[token.text] === 'other-types';
	}

	/** Un tipo con su `const`, delante o detrás. */
	base() {
		const { tokens } = this;
		const before = tokens.accept('const');
		const type = this.type();
		return { constant: tokens.accept('const') || before, type };
	}

	/**
	 * Un nombre con lo que lo rodea: `x`, `*p`, `v[5]`, `m[3][4]`.
	 * @typedef {{ name: string; type: Type; constant: boolean; position: Position }} Declarator
	 * @param {Type} base @param {boolean} constant @param {boolean} [optional] Puede no llevar nombre. @param {boolean} [naming] Es el nombre de un tipo. @returns {Declarator}
	 */
	declarator(base, constant, optional = false, naming = false) {
		const { tokens } = this;
		let type = base;
		while (tokens.accept('*')) {
			// `const char *s`: lo constante es aquello a lo que apunta, no `s`.
			type = pointerC(type, constant);
			constant = tokens.accept('const');
		}
		const { position } = tokens.current;
		const name = optional && tokens.current.kind !== 'word' ? '' : this.name().text;
		/** @type {(number | null)[]} */
		const sizes = [];
		while (tokens.is('[')) {
			const open = tokens.next().position;
			if (tokens.accept(']')) {
				if (sizes.length > 0) throw new ProgramError('vector-empty', open, { name });
				sizes.push(null);
				continue;
			}
			const at = tokens.current.position;
			const size = constantInt(this.binary(0));
			if (tokens.is(',')) throw new ProgramError('index-comma', tokens.current.position);
			if (size === null || size < 1) throw new ProgramError('vector-size', at);
			tokens.expect(']');
			sizes.push(size);
		}
		if (sizes.length > 0 && type.kind === 'void') throw new ProgramError('void-variable', position, { name });
		for (const size of sizes.reverse()) type = arrayC(type, size);
		// Solo se puede apuntar a algo sin tipo, o a una estructura que aún no se ha definido.
		if (type.kind === 'void' && !tokens.is('(')) throw new ProgramError('void-variable', position, { name });
		// `typedef struct pila tPila;`: los campos pueden estar más abajo, o en otro archivo.
		if (!naming || type.kind !== 'record') this.complete(type, position);
		return { name, type, constant, position };
	}

	/** Para guardar una estructura hay que saber qué campos tiene. @param {Type} type @param {Position} position */
	complete(type, position) {
		const inner = type.kind === 'array' ? /** @type {Type} */ (type.of) : type;
		if (inner.kind === 'record' && inner.fields?.length === 0) throw new ProgramError('record-unknown', position, { name: inner.name });
	}

	/** `struct punto { int x; int y; }`, o solo `struct punto`. */
	record() {
		const { tokens } = this;
		tokens.expect('struct');
		const { position } = tokens.current;
		const tag = tokens.is('{') ? null : this.name().text;
		let type = tag === null ? undefined : this.records.get(tag);
		if (!type) {
			type = { kind: 'record', name: tag === null ? 'struct' : `struct ${tag}`, fields: [] };
			if (tag !== null) this.records.set(tag, type);
		}
		if (!tokens.is('{')) return type;
		const fields = /** @type {NonNullable<Type['fields']>} */ (type.fields);
		if (fields.length > 0) throw new ProgramError('duplicate', position, { name: String(tag) });
		const opened = tokens.next().position;
		/** @type {typeof fields} */
		const found = [];
		while (!tokens.accept('}')) {
			if (tokens.current.kind === 'end') throw new ProgramError('unclosed-brace', opened);
			const { constant, type: base } = this.base();
			do {
				const field = this.declarator(base, constant);
				if (field.type.kind === 'array' && field.type.length === null) throw new ProgramError('vector-empty', field.position, { name: field.name });
				if (found.some(({ name }) => name === field.name)) throw new ProgramError('duplicate', field.position, { name: field.name });
				if (tokens.is('=')) throw new ProgramError('field-value', tokens.current.position, { name: field.name });
				found.push({ name: field.name, type: field.type });
			} while (tokens.accept(','));
			tokens.expect(';');
		}
		if (found.length === 0) throw new ProgramError('record-empty', opened);
		fields.push(...found);
		return type;
	}

	type() {
		const { tokens } = this;
		const { current } = tokens;
		if (tokens.is('struct')) return this.record();
		if (tokens.accept('void')) return VOID;
		if (tokens.is('enum') && (tokens.is('{', tokens.ahead()) || tokens.is('{', tokens.ahead(2)))) return this.enumeration();
		if (tokens.accept('enum')) {
			const { text: tag, position } = this.name();
			const type = this.tags.get(tag);
			if (!type) throw new ProgramError('unknown-type', position, { name: tag });
			return type;
		}
		this.rejectOutside();
		const type = this.types.get(current.text);
		if (!type) throw new ProgramError('expected-type', tokens.missing(''), { found: current.text });
		tokens.next();
		// `long int`, `int long`…
		if (tokens.current.kind === 'word' && OUTSIDE[tokens.current.text] === 'other-types') this.rejectOutside();
		return type;
	}

	rejectOutside() {
		const { current } = this.tokens;
		if (current.kind === 'word' && Object.hasOwn(OUTSIDE, current.text)) throw new ProgramError('outside', current.position, { feature: OUTSIDE[current.text] });
	}

	name() {
		const { current } = this.tokens;
		if (current.kind !== 'word') throw new ProgramError('expected-name', this.tokens.missing(''), { found: current.text });
		if (RESERVED.has(current.text)) throw new ProgramError('name-reserved', current.position, { text: current.text });
		return this.tokens.next();
	}

	/** `enum nombre { A, B }`, sin el `;`. */
	enumeration() {
		const { tokens } = this;
		const { position } = tokens.expect('enum');
		const tag = tokens.is('{') ? null : this.name().text;
		if (tag !== null && this.tags.has(tag)) throw new ProgramError('duplicate', position, { name: tag });
		tokens.expect('{');
		/** @type {string[]} */
		const values = [];
		do {
			if (tokens.is('}') && values.length > 0) break;
			values.push(this.name().text);
			if (tokens.is('=')) throw new ProgramError('outside', tokens.current.position, { feature: 'enum-values' });
		} while (tokens.accept(','));
		tokens.expect('}');
		/** @type {Type} */
		const type = { kind: 'enum', name: tag === null ? 'enum' : `enum ${tag}`, values };
		if (tag !== null) this.tags.set(tag, type);
		this.enums.push(type);
		return type;
	}

	typedef() {
		const { tokens } = this;
		tokens.next();
		const defines = tokens.is('enum') || tokens.is('struct');
		const base = this.type();
		const { name, type, position } = this.declarator(base, false, false, true);
		if (this.types.has(name)) throw new ProgramError('duplicate', position, { name });
		// `typedef struct { … } tPoint;`: el tipo pasa a llamarse `tPoint`.
		if (defines && type === base) type.name = name;
		this.types.set(name, type);
		tokens.expect(';');
	}

	/** `int a, b = 2;` dentro de una función. @returns {import('./ast.js').Declare[]} */
	declaration() {
		const { tokens } = this;
		const { constant, type } = this.base();
		// Un `struct` o un `enum`, sin variables.
		if (tokens.accept(';')) return [];
		return this.variables(type, constant, this.declarator(type, constant));
	}

	/** Las variables de un tipo, desde que se ha leído la primera. @param {Type} type @param {boolean} fixed @param {Declarator} first @returns {import('./ast.js').Declare[]} */
	variables(type, fixed, first) {
		const { tokens } = this;
		/** @type {import('./ast.js').Declare[]} */
		const variables = [];
		do {
			// `int a, int b;`
			if (variables.length > 0 && this.startsType()) throw new ProgramError('type-repeated', tokens.current.position, { type: tokens.current.text });
			const { name, type: declared, constant, position } = variables.length === 0 ? first : this.declarator(type, fixed);
			if (tokens.is('(')) throw new ProgramError('function-inside', position, { name });
			if (tokens.is('==')) throw new ProgramError('assign-double', tokens.current.position);
			const value = tokens.accept('=') ? this.initial() : null;
			variables.push({ kind: 'declare', position, name, declared, constant, value });
			const comma = tokens.decimalComma();
			if (comma) throw comma;
		} while (tokens.accept(','));
		tokens.expect(';');
		return variables;
	}

	/** El valor inicial: una expresión, o una lista entre llaves. @returns {Expression} */
	initial() {
		const { tokens } = this;
		if (!tokens.is('{')) return this.assignment();
		const { position } = tokens.next();
		/** @type {Expression[]} */
		const items = [];
		while (!tokens.is('}')) {
			items.push(this.initial());
			if (!tokens.accept(',')) break;
		}
		tokens.expect('}');
		return { kind: 'list', position, items };
	}

	/** @returns {Block} */
	block() {
		const { tokens } = this;
		const { position } = tokens.expect('{');
		/** @type {Statement[]} */
		const body = [];
		while (!tokens.is('}')) {
			if (tokens.current.kind === 'end') throw new ProgramError('unclosed-brace', position);
			body.push(...this.item());
		}
		tokens.next();
		return { kind: 'block', position, body };
	}

	/** Una declaración o una instrucción. @returns {Statement[]} */
	item() {
		const { tokens } = this;
		if (tokens.is('typedef')) return this.typedef(), [];
		if (this.startsType()) return this.declaration();
		return [this.statement()];
	}

	/** Lo que depende de un `if` o de un bucle, con llaves o sin ellas. @param {Position} header @returns {Block} */
	body(header) {
		const { tokens } = this;
		if (tokens.is('{')) return this.block();
		const { position } = tokens.current;
		if (this.startsType()) throw new ProgramError('declare-needs-braces', position);
		const statement = this.statement();
		const { current } = tokens;
		// Sin llaves solo entra una instrucción, aunque la siguiente esté sangrada igual.
		if (statement.kind !== 'empty' && position.line > header.line && current.position.line > position.line && current.position.column === position.column
			&& position.column > header.column && !tokens.is('}') && !tokens.is('else') && current.kind !== 'end') {
			this.warnings.push(new ProgramError('missing-braces', current.position, { header: header.line }));
		}
		return { kind: 'block', position, body: [statement] };
	}

	/** La condición, entre paréntesis. */
	condition() {
		const { tokens } = this;
		tokens.expect('(');
		const condition = this.assignment();
		tokens.expect(')');
		return condition;
	}

	/** @returns {Statement} */
	statement() {
		const { tokens } = this;
		const { current } = tokens;
		const { position } = current;
		if (tokens.is('{')) return this.block();
		if (tokens.accept(';')) return { kind: 'empty', position };
		if (current.kind === 'word') {
			switch (current.text) {
				case 'if': {
					tokens.next();
					const condition = this.condition();
					if (tokens.is('then')) throw new ProgramError('then-in-c', tokens.current.position);
					const then = this.body(position);
					if (!tokens.is('else')) return { kind: 'if', position, condition, then, otherwise: null };
					const start = tokens.next().position;
					if (!tokens.is('if')) return { kind: 'if', position, condition, then, otherwise: this.body(start) };
					return { kind: 'if', position, condition, then, otherwise: { kind: 'block', position: tokens.current.position, body: [this.statement()] } };
				}
				case 'while': {
					tokens.next();
					const condition = this.condition();
					return { kind: 'while', position, condition, body: this.body(position) };
				}
				case 'do': {
					tokens.next();
					const body = this.body(position);
					if (!tokens.is('while')) throw new ProgramError('do-without-while', position);
					const end = tokens.next().position;
					const condition = this.condition();
					tokens.expect(';');
					return { kind: 'do', position, condition, body, end };
				}
				case 'for':
					return this.loop();
				case 'switch':
					return this.choice();
				case 'break':
				case 'continue':
					tokens.next();
					tokens.expect(';');
					return { kind: current.text, position };
				case 'return': {
					tokens.next();
					const value = tokens.is(';') ? null : this.assignment();
					tokens.expect(';');
					return { kind: 'return', position, value };
				}
				case 'else':
					// Lo habitual es un `;` o una segunda instrucción sin llaves antes del `else`.
					throw new ProgramError('else-alone', position);
				case 'case':
				case 'default':
					throw new ProgramError('case-alone', position, { what: current.text });
			}
			this.rejectOutside();
			// `bool x;` sin su `#include`, o un tipo mal escrito: dos nombres seguidos.
			if (tokens.ahead().kind === 'word' && !RESERVED.has(current.text) && tokens.ahead().position.line === position.line) {
				if (current.text === 'bool') throw new ProgramError('needs-include', position, { name: 'bool', header: 'stdbool.h' });
				const guess = { integer: 'int', real: 'float', boolean: 'bool', Int: 'int' }[current.text] ?? closest(current.text, this.types.keys());
				if (guess) throw new ProgramError('unknown-type-guess', position, { name: current.text, guess });
				throw new ProgramError('unknown-type', position, { name: current.text });
			}
		}
		const value = this.assignment();
		if (tokens.is(',')) throw tokens.decimalComma() ?? new ProgramError('outside', tokens.current.position, { feature: 'comma' });
		tokens.expect(';');
		return { kind: 'expression', position, value };
	}

	/** @returns {import('./ast.js').For} */
	loop() {
		const { tokens } = this;
		const { position } = tokens.next();
		tokens.expect('(');
		/** @type {Statement[]} */
		let start = [];
		const part = (/** @type {string} */ close) => {
			if (tokens.is(close)) return tokens.next(), null;
			const value = this.assignment();
			if (tokens.is(',') && close === ';' && !tokens.decimalComma()) throw new ProgramError('for-commas', tokens.current.position);
			if (tokens.is(',')) throw new ProgramError('outside', tokens.current.position, { feature: 'comma' });
			tokens.expect(close);
			return value;
		};
		if (this.startsType()) {
			start = this.declaration();
		} else {
			const at = tokens.current.position;
			const value = part(';');
			if (value) start = [{ kind: 'expression', position: at, value }];
		}
		const condition = part(';');
		const update = part(')');
		return { kind: 'for', position, start, condition, update, body: this.body(position) };
	}

	/** @returns {import('./ast.js').Switch} */
	choice() {
		const { tokens } = this;
		const { position } = tokens.next();
		const value = this.condition();
		const opened = tokens.expect('{').position;
		/** @type {import('./ast.js').Switch['cases']} */
		const cases = [];
		while (!tokens.accept('}')) {
			if (tokens.current.kind === 'end') throw new ProgramError('unclosed-brace', opened);
			const at = tokens.current.position;
			if (tokens.accept('case')) {
				cases.push({ position: at, value: this.binary(0), body: [] });
				tokens.expect(':');
			} else if (tokens.accept('default')) {
				cases.push({ position: at, value: null, body: [] });
				tokens.expect(':');
			} else {
				const last = cases.at(-1);
				if (!last) throw new ProgramError('switch-start', at);
				if (this.startsType()) throw new ProgramError('declare-needs-braces', at);
				last.body.push(this.statement());
			}
		}
		return { kind: 'switch', position, value, cases };
	}

	// Expresiones.

	/** @returns {Expression} */
	assignment() {
		const { tokens } = this;
		const left = this.binary(0);
		const { current } = tokens;
		if (current.kind !== 'sign') {
			if (current.kind === 'word' && Object.hasOwn(WORDS_FROM_PSEUDOCODE, current.text)) {
				throw new ProgramError('from-pseudocode', current.position, { found: current.text, use: WORDS_FROM_PSEUDOCODE[current.text] });
			}
			return left;
		}
		if (current.text === '?') throw new ProgramError('outside', current.position, { feature: 'ternary' });
		if (['&', '|', '^', '<<', '>>', '~', '&=', '|=', '^=', '<<=', '>>='].includes(current.text)) {
			if (current.text === '&' || current.text === '|') throw new ProgramError('single-logic', current.position, { found: current.text, use: current.text.repeat(2) });
			throw new ProgramError('outside', current.position, { feature: 'bits' });
		}
		if (!['=', '+=', '-=', '*=', '/=', '%='].includes(current.text)) return left;
		tokens.next();
		// `=>` y `=<`, en vez de `>=` y `<=`.
		if ((tokens.is('>') || tokens.is('<')) && tokens.current.position.column === current.after.column && current.text === '=') {
			throw new ProgramError('reversed-comparison', current.position, { found: `=${tokens.current.text}`, use: `${tokens.current.text}=` });
		}
		return {
			kind: 'assign', op: current.text === '=' ? null : current.text[0], text: current.text, position: current.position,
			target: left, value: this.assignment(),
		};
	}

	/** @param {number} level @returns {Expression} */
	binary(level) {
		if (level === BINARY.length) return this.unary();
		const { tokens } = this;
		let left = this.binary(level + 1);
		while (tokens.current.kind === 'sign' && BINARY[level].includes(tokens.current.text)) {
			const { text, position } = tokens.next();
			left = { kind: 'binary', op: text, text, position, left, right: this.binary(level + 1) };
		}
		return left;
	}

	/** @returns {Expression} */
	unary() {
		const { tokens } = this;
		const { text, position, kind } = tokens.current;
		if (kind !== 'sign') return this.postfix();
		switch (text) {
			case '!':
			case '-':
			case '+':
				tokens.next();
				return { kind: 'unary', op: text, text, position, value: this.unary() };
			case '++':
			case '--':
				tokens.next();
				return { kind: 'step', by: text === '++' ? 1 : -1, prefix: true, position, target: this.unary() };
			case '&':
				tokens.next();
				return { kind: 'address', position, target: this.unary() };
			case '*':
				tokens.next();
				return { kind: 'deref', position, value: this.unary() };
			case '~':
				throw new ProgramError('outside', position, { feature: 'bits' });
			case '(':
				if (this.startsType(tokens.ahead())) {
					tokens.next();
					const to = this.abstract();
					tokens.expect(')');
					return { kind: 'cast', to, written: true, position, value: this.unary() };
				}
		}
		return this.postfix();
	}

	/** Un tipo sin nombre, como en un molde o en `sizeof`: `int`, `char *`. */
	abstract() {
		const { constant, type } = this.base();
		let made = type;
		for (let fixed = constant; this.tokens.accept('*'); fixed = this.tokens.accept('const')) made = pointerC(made, fixed);
		return made;
	}

	/** `sizeof(int)`, `sizeof x`. @returns {Expression} */
	size() {
		const { tokens } = this;
		const { position } = tokens.next();
		if (!tokens.is('(') || !this.startsType(tokens.ahead())) return { kind: 'sizeof', position, of: this.unary() };
		tokens.next();
		const of = this.abstract();
		tokens.expect(')');
		return { kind: 'sizeof', position, of };
	}

	/** @returns {Expression} */
	postfix() {
		const { tokens } = this;
		let value = this.primary();
		for (;;) {
			const { position } = tokens.current;
			if (tokens.accept('[')) {
				const index = this.assignment();
				if (tokens.is(',')) throw new ProgramError('index-comma', tokens.current.position);
				tokens.expect(']');
				value = { kind: 'index', position: value.position, object: value, index };
			} else if (tokens.is('.') || tokens.is('->')) {
				const arrow = tokens.next().text === '->';
				value = { kind: 'field', position, object: value, name: this.name().text, arrow };
			} else break;
		}
		if (tokens.is('++') || tokens.is('--')) {
			const { text, position } = tokens.next();
			return { kind: 'step', by: text === '++' ? 1 : -1, prefix: false, position, target: value };
		}
		return value;
	}

	/** @returns {Expression} */
	primary() {
		const { tokens } = this;
		const { current } = tokens;
		const { position } = current;
		switch (current.kind) {
			case 'int':
				tokens.next();
				return { kind: 'literal', position, type: C.int, value: Number(current.value) };
			case 'real':
				tokens.next();
				return { kind: 'literal', position, type: current.single ? C.float : C.double, value: current.single ? Math.fround(Number(current.value)) : Number(current.value) };
			case 'char':
				tokens.next();
				return { kind: 'literal', position, type: C.char, value: Number(current.value) };
			case 'string': {
				let value = '';
				// Dos cadenas seguidas son una sola.
				while (tokens.current.kind === 'string') value += tokens.next().value;
				return { kind: 'literal', position, type: { kind: 'string', name: 'char[]' }, value };
			}
			case 'word': {
				if (current.text === 'not') throw new ProgramError('from-pseudocode', position, { found: 'not', use: '!' });
				this.rejectOutside();
				if (current.text === 'sizeof') return this.size();
				if (current.text === 'NULL') {
					if (!['stdio.h', 'stdlib.h', 'string.h'].some((header) => this.includes.has(header))) throw new ProgramError('needs-include', position, { name: 'NULL', header: 'stdlib.h' });
					tokens.next();
					return { kind: 'literal', position, type: nullType('NULL'), value: 0 };
				}
				if (RESERVED.has(current.text) || this.types.has(current.text)) break;
				tokens.next();
				if (tokens.accept('(')) {
					const { after } = tokens.previous;
					const args = this.args();
					return { kind: 'call', name: current.text, position, args, ...(current.text === 'assert' ? { written: tokens.between(after, tokens.previous.position) } : {}) };
				}
				if ((current.text === 'true' || current.text === 'false') && this.includes.has('stdbool.h')) {
					return { kind: 'literal', position, type: C.bool, value: current.text === 'true' ? 1 : 0 };
				}
				return { kind: 'name', name: current.text, position };
			}
			case 'sign':
				if (tokens.accept('(')) {
					const inside = this.assignment();
					tokens.expect(')');
					return inside;
				}
		}
		const missing = current.kind === 'end' || current.position.line > tokens.previous.position.line;
		throw new ProgramError(missing ? 'missing-expression' : 'expected-expression', tokens.missing(''), { found: current.text });
	}

	args() {
		const { tokens } = this;
		/** @type {Expression[]} */
		const args = [];
		if (tokens.accept(')')) return args;
		do args.push(this.assignment());
		while (tokens.accept(','));
		tokens.expect(')');
		return args;
	}
}

/** El valor de una expresión hecha solo con enteros, como el tamaño de un vector; si no, `null`. @param {Expression} value @returns {number | null} */
function constantInt(value) {
	if (value.kind === 'literal' && value.type.kind === 'int') return Number(value.value);
	if (value.kind !== 'binary') return null;
	const [a, b] = [constantInt(value.left), constantInt(value.right)];
	if (a === null || b === null) return null;
	return { '+': a + b, '-': a - b, '*': a * b, '/': b === 0 ? null : Math.trunc(a / b) }[value.op] ?? null;
}
