// @ts-check
// Lectura del pseudocódigo de la asignatura:
//
//     const
//       TAX: real = 0.21;
//     end const
//     algorithm price
//       var
//         base: real;
//       end var
//       base := readReal();              { un comentario }
//       writeReal(base * (1.0 + TAX));
//     end algorithm
//
// Las funciones y las acciones van antes o después del algoritmo:
//
//     function double(x: integer): integer        action swap(inout a: integer, inout b: integer)
//       return 2 * x;                                …
//     end function                                end action
//
// Con el teclado valen también `<>` y `!=` por ≠, `<=` por ≤ y `>=` por ≥. Lo que se escribe como en C
// (`==`, `&&`, `++`…) da un error que dice cómo es aquí.

import { closest, ProgramError } from './errors.js';
import { Reader, readNumber, readQuoted, Tokens } from './lexer.js';
import { nullType, PSEUDO, UNKNOWN, VOID } from './types.js';

/** @typedef {import('./lexer.js').Token} Token */
/** @typedef {import('./ast.js').Expression} Expression */
/** @typedef {import('./ast.js').Statement} Statement */
/** @typedef {import('./ast.js').Block} Block */
/** @typedef {import('./types.js').Type} Type */

const KEYWORDS = [
	'algorithm', 'end', 'const', 'type', 'var', 'if', 'then', 'else', 'while', 'do', 'for', 'to', 'step',
	'and', 'or', 'not', 'div', 'mod', 'true', 'false',
	'record', 'vector', 'of', 'pointer', 'null', 'function', 'action', 'return', 'in', 'out', 'inout',
	'integer', 'real', 'char', 'boolean', 'string',
];
const RESERVED = new Set(KEYWORDS);

/** Lo que es de C y cómo se escribe aquí. @type {Record<string, string>} */
const FROM_C = { '==': '=', '&&': 'and', '||': 'or', '!': 'not', '%': 'mod' };

/** @type {Record<string, string>} */
const SIGNS = { '≠': '!=', '<>': '!=', '!=': '!=', '≤': '<=', '<=': '<=', '≥': '>=', '>=': '>=' };

/** Los operadores de dos lados, de menor a mayor prioridad. @type {Record<string, string>[]} */
const LEVELS = [{ or: '||' }, { and: '&&' }, { '=': '==', '<': '<', '>': '>', ...SIGNS }, { '+': '+', '-': '-' }, { '*': '*', '/': '/', div: 'div', mod: '%' }];

/** @param {string} source @returns {Tokens} */
function tokenize(source) {
	const reader = new Reader(source);
	/** @type {Token[]} */
	const tokens = [];
	for (;;) {
		reader.match(/\s+/y);
		if (reader.done) break;
		const { position } = reader;
		const char = reader.peek();
		const two = reader.peek(2);
		// `tDay = { MONDAY, TUESDAY }`: detrás de un igual dentro de `type`, las llaves son un enumerado.
		if (char === '{' && !opensEnum(tokens)) {
			if (reader.match(/\{[^}]*\}/y) === null) throw new ProgramError('comment-unclosed', position);
			continue;
		}
		if (two === '//' || two === '/*') throw new ProgramError('comment-from-c', position, { found: two });
		if (char === '"' || char === "'") {
			tokens.push(readQuoted(reader));
			continue;
		}
		if (/\d/.test(char)) {
			tokens.push(readNumber(reader, false));
			continue;
		}
		const word = reader.match(/[\p{L}_][\p{L}\p{N}_]*/uy);
		if (word !== null) {
			if (!/^\w+$/.test(word)) throw new ProgramError('name-letters', position, { text: word });
			if (!RESERVED.has(word) && RESERVED.has(word.toLowerCase())) {
				throw new ProgramError('keyword-case', position, { text: word, expected: word.toLowerCase() });
			}
			tokens.push({ kind: 'word', text: word, position, after: reader.position });
			continue;
		}
		if (two === '++' || two === '--') throw new ProgramError('increment-from-c', position, { found: two, sign: char });
		if (['+=', '-=', '*=', '/='].includes(two)) throw new ProgramError('compound-from-c', position, { found: two, sign: char });
		const foreign = two in FROM_C ? two : char in FROM_C && !(two in SIGNS) ? char : null;
		if (foreign) throw new ProgramError('from-c', position, { found: foreign, use: FROM_C[foreign] });
		const sign = reader.match(/:=|<>|!=|<=|>=|[≠≤≥=<>+\-*/()[\],;:.^{}]/uy);
		if (sign === null) {
			const text = String.fromCodePoint(/** @type {number} */ (reader.source.codePointAt(reader.index)));
			throw new ProgramError('bad-character', position, { text });
		}
		tokens.push({ kind: 'sign', text: sign, position, after: reader.position });
	}
	tokens.push({ kind: 'end', text: '', position: reader.position, after: reader.position });
	return new Tokens(tokens, reader.source);
}

/** ¿La llave que viene abre un enumerado? Solo detrás de `nombre =` y dentro de `type`. @param {Token[]} tokens */
function opensEnum(tokens) {
	if (tokens.at(-1)?.text !== '=' || tokens.at(-2)?.kind !== 'word') return false;
	for (let i = tokens.length - 1; i >= 0; i--) {
		if (tokens[i].kind !== 'word') continue;
		if (['const', 'var', 'algorithm'].includes(tokens[i].text)) return false;
		if (tokens[i].text === 'type') return tokens[i - 1]?.text !== 'end';
	}
	return false;
}

/** @param {string} source @returns {import('./ast.js').Program} */
export function parsePseudocode(source) {
	return new Parser(tokenize(source)).program();
}

class Parser {
	/** @param {Tokens} tokens */
	constructor(tokens) {
		this.tokens = tokens;
		/** @type {Map<string, Type>} */
		this.types = new Map(Object.entries(PSEUDO));
		/** @type {import('./ast.js').Declare[]} */
		this.constants = [];
		/** @type {Type[]} */
		this.enums = [];
		/** @type {import('./ast.js').Function[]} */
		this.functions = [];
		/** El valor de las constantes enteras, para el tamaño de los vectores. @type {Map<string, number>} */
		this.sizes = new Map();
		/** Punteros a un tipo que se define más abajo. @type {{ pointer: Type; name: string; position: import('./errors.js').Position }[]} */
		this.pending = [];
		/** Punteros recién leídos, que aún pueden recibir nombre. @type {Set<Type>} */
		this.fresh = new Set();
	}

	/** @returns {import('./ast.js').Program} */
	program() {
		const { tokens } = this;
		for (;;) {
			if (tokens.is('const') || tokens.is('type')) this.section();
			else if (tokens.is('function') || tokens.is('action')) this.function();
			else break;
		}
		if (tokens.is('var')) throw new ProgramError('var-outside', tokens.current.position);
		const start = tokens.expect('algorithm').position;
		const name = tokens.current.position.line === start.line ? this.name().text : '';
		tokens.accept(';');
		/** @type {Statement[]} */
		const body = [];
		while (tokens.is('const') || tokens.is('type') || tokens.is('var')) body.push(...this.section());
		body.push(...this.statements('algorithm', start));
		while (tokens.is('function') || tokens.is('action')) this.function();
		if (tokens.current.kind !== 'end') {
			throw new ProgramError('after-end', tokens.current.position, { found: tokens.current.text });
		}
		return {
			language: 'pseudocode', name, constants: this.constants, enums: this.enums, functions: this.functions,
			body: { kind: 'block', position: start, body }, includes: new Set(), warnings: [], slots: 0, compound: false,
		};
	}

	/** Una función o una acción, entera. */
	function() {
		const { tokens } = this;
		const { text: what, position: opened } = tokens.next();
		const { text: name, position } = this.name();
		/** @type {import('./ast.js').Parameter[]} */
		const params = [];
		tokens.expect('(');
		if (!tokens.accept(')')) {
			do {
				const mode = /** @type {'in' | 'out' | 'inout' | null} */ (['in', 'out', 'inout'].find((word) => tokens.accept(word)) ?? null);
				if (what === 'function' && mode !== null && mode !== 'in') throw new ProgramError('param-mode', tokens.previous.position, { mode });
				const names = [this.name()];
				while (tokens.accept(',')) names.push(this.name());
				tokens.expect(':');
				const type = this.type();
				params.push(...names.map(({ text, position: at }) => ({ name: text, position: at, type, constant: false, mode: mode ?? /** @type {const} */ ('in') })));
			} while (tokens.accept(',') || tokens.accept(';'));
			tokens.expect(')');
		}
		let returns = VOID;
		if (what === 'function') {
			tokens.expect(':');
			returns = this.type();
		} else if (tokens.is(':')) throw new ProgramError('action-returns', tokens.current.position, { name });
		tokens.accept(';');
		/** @type {Statement[]} */
		const body = [];
		while (tokens.is('var')) body.push(...this.section());
		body.push(...this.statements(what, opened));
		this.functions.push({ name, position, params, returns, body: { kind: 'block', position: opened, body }, end: tokens.previous.position, slots: 0 });
	}

	/** Un nombre nuevo: de una variable, de un tipo… */
	name() {
		const { current } = this.tokens;
		if (current.kind !== 'word') {
			const missing = this.tokens.missing('');
			throw new ProgramError('expected-name', missing, { found: current.text });
		}
		if (RESERVED.has(current.text)) throw new ProgramError('name-reserved', current.position, { text: current.text });
		return this.tokens.next();
	}

	/** `end if`, `end while`…, con un `;` opcional. @param {string} what @param {import('./errors.js').Position} opened */
	close(what, opened) {
		const { tokens } = this;
		if (!tokens.is('end')) throw new ProgramError('unclosed', opened, { what });
		const closing = tokens.ahead();
		if (!tokens.is(what, closing)) {
			// `end while` sin haber cerrado el `if` de dentro: el problema está en el `if`.
			if (closing.kind === 'word' && RESERVED.has(closing.text)) throw new ProgramError('unclosed-by', opened, { what, found: closing.text, at: closing.position.line });
			throw new ProgramError('end-alone', tokens.current.position, { what });
		}
		tokens.next();
		tokens.next();
		tokens.accept(';');
	}

	/** `const`, `type` o `var`, hasta su `end`. @returns {import('./ast.js').Declare[]} */
	section() {
		const { tokens } = this;
		const { text: what, position: opened } = tokens.next();
		/** @type {import('./ast.js').Declare[]} */
		const variables = [];
		while (!tokens.is('end')) {
			if (tokens.current.kind === 'end' || tokens.is('algorithm')) throw new ProgramError('unclosed', opened, { what });
			if (what === 'type') this.typeDefinition();
			else if (what === 'const') this.constants.push(this.constant());
			else variables.push(...this.variables());
		}
		this.close(what, opened);
		for (const { pointer, name, position } of this.pending.splice(0)) {
			const to = this.types.get(name);
			if (!to) throw this.unknownType(name, position);
			pointer.to = to;
		}
		return variables;
	}

	constant() {
		const { tokens } = this;
		const { text: name, position } = this.name();
		tokens.expect(':');
		const declared = this.type();
		if (tokens.is(':=')) throw new ProgramError('const-sign', tokens.current.position);
		tokens.expect('=');
		const value = this.expression();
		tokens.expect(';');
		const size = this.integer(value);
		if (size !== null) this.sizes.set(name, size);
		return /** @type {const} */ ({ kind: 'declare', position, name, declared, constant: true, value });
	}

	/** El valor de una expresión hecha solo con enteros y constantes; si no, `null`. @param {Expression} value @returns {number | null} */
	integer(value) {
		if (value.kind === 'literal' && value.type.kind === 'int') return Number(value.value);
		if (value.kind === 'name') return this.sizes.get(value.name) ?? null;
		if (value.kind !== 'binary') return null;
		const [a, b] = [this.integer(value.left), this.integer(value.right)];
		if (a === null || b === null) return null;
		return { '+': a + b, '-': a - b, '*': a * b, div: b === 0 ? null : Math.trunc(a / b) }[value.op] ?? null;
	}

	variables() {
		const { tokens } = this;
		const names = [this.name()];
		while (tokens.accept(',')) names.push(this.name());
		if (tokens.is(':=') || tokens.is('(') || tokens.is('[')) throw new ProgramError('statement-in-var', names[0].position);
		tokens.expect(':');
		const declared = this.type();
		if (tokens.is(':=') || tokens.is('=')) throw new ProgramError('var-value', tokens.current.position, { name: names[0].text });
		tokens.expect(';');
		return names.map(({ text: name, position }) => /** @type {const} */ ({ kind: 'declare', position, name, declared, constant: false, value: null }));
	}

	typeDefinition() {
		const { tokens } = this;
		const { text: name, position } = this.name();
		if (this.types.has(name)) throw new ProgramError('duplicate', position, { name });
		tokens.expect('=');
		if (tokens.is('record')) {
			this.types.set(name, this.record(name));
		} else if (!tokens.accept('{')) {
			const type = this.type();
			if (this.fresh.has(type)) type.name = name;
			this.types.set(name, type.kind === 'array' || type.kind === 'pointer' || type.kind === 'record' ? type : { ...type, name });
		} else {
			const values = [this.name().text];
			while (tokens.accept(',')) values.push(this.name().text);
			tokens.expect('}');
			/** @type {Type} */
			const type = { kind: 'enum', name, values };
			this.types.set(name, type);
			this.enums.push(type);
		}
		// Detrás de las llaves de un enumerado, el `;` es opcional.
		if (tokens.previous.text !== '}' && tokens.previous.text !== 'record' && !(tokens.previous.text === ';' && tokens.is('end'))) tokens.expect(';');
		else tokens.accept(';');
	}

	/** `record … end record`. @param {string} name @returns {Type} */
	record(name) {
		const { tokens } = this;
		const { position: opened } = tokens.next();
		/** @type {NonNullable<Type['fields']>} */
		const fields = [];
		while (!tokens.is('end')) {
			if (tokens.current.kind === 'end') throw new ProgramError('unclosed', opened, { what: 'record' });
			for (const field of this.variables()) {
				if (fields.some((other) => other.name === field.name)) throw new ProgramError('duplicate', field.position, { name: field.name });
				fields.push({ name: field.name, type: field.declared });
			}
		}
		if (fields.length === 0) throw new ProgramError('record-empty', opened);
		if (!tokens.is('record', tokens.ahead())) this.close('record', opened);
		tokens.next();
		tokens.next();
		return { kind: 'record', name, fields };
	}

	/** @returns {Type} */
	type() {
		const { tokens } = this;
		const { current } = tokens;
		if (tokens.accept('vector')) return this.vector();
		if (tokens.accept('pointer')) {
			tokens.expect('to');
			const inner = tokens.current;
			/** @type {Type} */
			const pointer = { kind: 'pointer', name: '', to: UNKNOWN };
			this.fresh.add(pointer);
			if (inner.kind === 'word' && !RESERVED.has(inner.text) && !this.types.has(inner.text)) {
				// Puede ser un tipo que se define más abajo: se mira al terminar el bloque.
				tokens.next();
				this.pending.push({ pointer, name: inner.text, position: inner.position });
				pointer.name = `pointer to ${inner.text}`;
			} else {
				pointer.to = this.type();
				pointer.name = `pointer to ${pointer.to.name}`;
			}
			return pointer;
		}
		if (tokens.is('record')) throw new ProgramError('record-place', current.position);
		const type = this.types.get(current.text);
		if (current.kind === 'word' && type) {
			tokens.next();
			return type;
		}
		if (current.kind !== 'word') throw new ProgramError('expected-type', tokens.missing(''), { found: current.text });
		throw this.unknownType(current.text, current.position);
	}

	/** `vector [5] of integer`, `vector [3, 4] of real`; en un parámetro, también `vector of integer`. @returns {Type} */
	vector() {
		const { tokens } = this;
		/** @type {(number | null)[]} */
		const sizes = [];
		if (tokens.accept('[')) {
			do {
				const at = tokens.current.position;
				const size = this.integer(this.expression());
				if (size === null || size < 1) throw new ProgramError('vector-size', at);
				sizes.push(size);
			} while (tokens.accept(','));
			tokens.expect(']');
		} else sizes.push(null);
		tokens.expect('of');
		const of = this.type();
		const name = `vector${sizes[0] === null ? '' : ` [${sizes.join(', ')}]`} of ${of.name}`;
		let type = of;
		for (const size of sizes.reverse()) type = { kind: 'array', name, of: type, length: size };
		this.fresh.add(type);
		return type;
	}

	/** @param {string} name @param {import('./errors.js').Position} position */
	unknownType(name, position) {
		const guess = { int: 'integer', float: 'real', double: 'real', bool: 'boolean' }[name] ?? closest(name, this.types.keys());
		return guess ? new ProgramError('unknown-type-guess', position, { name, guess }) : new ProgramError('unknown-type', position, { name });
	}

	/** Instrucciones hasta `end <what>`. @param {string} what @param {import('./errors.js').Position} opened */
	statements(what, opened) {
		const { tokens } = this;
		/** @type {Statement[]} */
		const body = [];
		while (!tokens.is('end') && tokens.current.kind !== 'end') body.push(this.statement());
		this.close(what, opened);
		return body;
	}

	/** @returns {Statement} */
	statement() {
		const { tokens } = this;
		const { current } = tokens;
		const { position } = current;
		if (current.kind === 'word') {
			switch (current.text) {
				case 'if':
					return this.conditional();
				case 'while': {
					tokens.next();
					const condition = this.expression();
					tokens.expect('do');
					return { kind: 'while', position, condition, body: { kind: 'block', position, body: this.statements('while', position) } };
				}
				case 'for':
					return this.count();
				case 'return': {
					tokens.next();
					const value = tokens.is(';') ? null : this.expression();
					tokens.expect(';');
					return { kind: 'return', position, value };
				}
				case 'else':
					throw new ProgramError('else-alone', position);
				case 'var':
				case 'const':
				case 'type':
					throw new ProgramError('section-late', position, { what: current.text });
				case 'function':
				case 'action':
					throw new ProgramError('function-inside', tokens.ahead().position, { name: tokens.ahead().text });
				case 'algorithm':
					throw new ProgramError('name-reserved', position, { text: current.text });
			}
			if (RESERVED.has(current.text)) throw new ProgramError('statement-start', position, { found: current.text });
			if (tokens.is('(', tokens.ahead())) {
				const value = this.primary();
				tokens.expect(';');
				return { kind: 'expression', position, value };
			}
			const target = this.postfix();
			const sign = tokens.current;
			if (tokens.is('=')) throw new ProgramError('assign-sign', sign.position);
			if (tokens.is(':')) throw new ProgramError('declare-in-body', position, { name: current.text });
			tokens.expect(':=');
			const value = this.expression();
			tokens.expect(';');
			return {
				kind: 'expression', position,
				value: { kind: 'assign', op: null, text: ':=', position: sign.position, target, value },
			};
		}
		throw new ProgramError('statement-start', position, { found: current.text });
	}

	/** @returns {import('./ast.js').If} */
	conditional() {
		const { tokens } = this;
		const { position } = tokens.next();
		const condition = this.expression();
		tokens.expect('then');
		/** @type {Statement[]} */
		const then = [];
		/** @type {Block | null} */
		let otherwise = null;
		while (!tokens.is('end') && !tokens.is('else') && tokens.current.kind !== 'end') then.push(this.statement());
		if (tokens.is('else')) {
			const start = tokens.next().position;
			/** @type {Statement[]} */
			const body = [];
			while (!tokens.is('end') && tokens.current.kind !== 'end') body.push(this.statement());
			otherwise = { kind: 'block', position: start, body };
		}
		this.close('if', position);
		return { kind: 'if', position, condition, then: { kind: 'block', position, body: then }, otherwise };
	}

	/** @returns {import('./ast.js').Count} */
	count() {
		const { tokens } = this;
		const { position } = tokens.next();
		const { text: name, position: at } = this.name();
		if (tokens.is('=')) throw new ProgramError('assign-sign', tokens.current.position);
		tokens.expect(':=');
		const from = this.expression();
		tokens.expect('to');
		const to = this.expression();
		const by = tokens.accept('step') ? this.expression() : null;
		tokens.expect('do');
		const body = this.statements('for', position);
		return { kind: 'count', position, variable: { kind: 'name', name, position: at }, from, to, by, body: { kind: 'block', position, body } };
	}

	// Expresiones, de menor a mayor prioridad: or, and, comparaciones, + -, * / div mod, y not y el signo.

	/** @returns {Expression} */
	expression() {
		return this.binary(0);
	}

	/** @param {number} level @returns {Expression} */
	binary(level) {
		if (level === LEVELS.length) return this.unary();
		const operators = LEVELS[level];
		const { tokens } = this;
		let left = this.binary(level + 1);
		while (tokens.current.kind !== 'string' && tokens.current.kind !== 'char' && Object.hasOwn(operators, tokens.current.text)) {
			const { text, position } = tokens.next();
			left = { kind: 'binary', op: operators[text], text, position, left, right: this.binary(level + 1) };
		}
		return left;
	}

	/** @returns {Expression} */
	unary() {
		const { tokens } = this;
		if (tokens.is('not') || tokens.is('-') || tokens.is('+')) {
			const { text, position } = tokens.next();
			return { kind: 'unary', op: text === 'not' ? '!' : /** @type {'-' | '+'} */ (text), text, position, value: this.unary() };
		}
		return this.postfix();
	}

	/** Un valor y lo que lleva detrás: `v[i]`, `a.b`, `p^`. @returns {Expression} */
	postfix() {
		const { tokens } = this;
		let value = this.primary();
		for (;;) {
			const { position } = tokens.current;
			if (tokens.accept('[')) {
				do value = { kind: 'index', position: value.position, object: value, index: this.expression() };
				while (tokens.accept(','));
				tokens.expect(']');
			} else if (tokens.accept('.')) {
				value = { kind: 'field', position, object: value, name: this.name().text, arrow: false };
			} else if (tokens.accept('^')) {
				value = { kind: 'deref', position: value.position, value };
			} else return value;
		}
	}

	/** @returns {Expression} */
	primary() {
		const { tokens } = this;
		const { current } = tokens;
		const { position } = current;
		switch (current.kind) {
			case 'int':
			case 'real':
			case 'char':
			case 'string': {
				tokens.next();
				const type = { int: PSEUDO.integer, real: PSEUDO.real, char: PSEUDO.char, string: PSEUDO.string }[current.kind];
				return { kind: 'literal', position, type, value: /** @type {number | string} */ (current.value) };
			}
			case 'word':
				if (current.text === 'true' || current.text === 'false') {
					tokens.next();
					return { kind: 'literal', position, type: PSEUDO.boolean, value: current.text === 'true' ? 1 : 0 };
				}
				if (tokens.accept('null')) return { kind: 'literal', position, type: nullType('null'), value: 0 };
				if (RESERVED.has(current.text)) break;
				tokens.next();
				if (tokens.accept('(')) {
					const { after } = tokens.previous;
					const args = this.args();
					return { kind: 'call', name: current.text, position, args, ...(current.text === 'assert' ? { written: tokens.between(after, tokens.previous.position) } : {}) };
				}
				return { kind: 'name', name: current.text, position };
			case 'sign':
				if (tokens.accept('(')) {
					const inside = this.expression();
					tokens.expect(')');
					return inside;
				}
		}
		throw new ProgramError(current.kind === 'end' || current.position.line > tokens.previous.position.line ? 'missing-expression' : 'expected-expression', tokens.missing(''), { found: current.text });
	}

	args() {
		const { tokens } = this;
		/** @type {Expression[]} */
		const args = [];
		if (tokens.accept(')')) return args;
		do args.push(this.expression());
		while (tokens.accept(','));
		tokens.expect(')');
		return args;
	}
}
