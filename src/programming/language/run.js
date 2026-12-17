// @ts-check
// Ejecución de un programa ya comprobado. Los datos de entrada se dan al empezar, así que el resultado es
// siempre el mismo. Si se pide, guarda cada paso con el valor de las variables: con esa lista se hace la
// tabla de seguimiento y se avanza y se retrocede en el paso a paso.
//
// Es más estricto que un compilador: lo que en C da un resultado cualquiera (usar una variable sin valor,
// pasarse del rango de un entero) o para el programa sin explicación (dividir por cero) es aquí un error.

import { ProgramError } from './errors.js';
import { formatValue, joinBytes } from './format.js';
import { CHARACTERS } from './library.js';
import { decode, encode, Pointer, same, show, view } from './memory.js';
import { bytes, cells, findField, INT_MAX, INT_MIN, isReal, plainReal } from './types.js';
import { written } from './written.js';

/** @typedef {import('./ast.js').Expression} Expression */
/** @typedef {import('./ast.js').Statement} Statement */
/** @typedef {import('./ast.js').Variable} Variable */
/** @typedef {import('./types.js').Type} Type */
/** @typedef {import('./errors.js').Position} Position */
/** @typedef {import('./ast.js').Function} Function */
/** @typedef {import('./memory.js').Cell} Cell */
/** @typedef {import('./memory.js').Value} Value */
/** @typedef {import('./memory.js').Block} Block */
/** @typedef {import('./memory.js').Place} Place */

/**
 * Cómo está el programa justo antes de ejecutar una línea (el último paso, al terminar).
 * @typedef {object} Step
 * @property {number} line
 * @property {'statement' | 'test' | 'end'} kind `test`: se comprueba una condición.
 * @property {boolean} [result] Lo que ha dado la condición.
 * @property {{ name: string; type: string; value: string | null }[]} variables Las de la función en marcha.
 *   `null`: sin valor todavía.
 * @property {string} where El nombre de esa función.
 * @property {number} depth Cuántas llamadas hay sin terminar, con el programa principal.
 * @property {import('./memory.js').Picture} [memory] La memoria entera, si el programa tiene algo que dibujar.
 * @property {number} output Cuánto se ha escrito ya, en caracteres.
 */
/**
 * @typedef {object} Result
 * @property {string} output
 * @property {ProgramError | null} error
 * @property {Step[]} steps Vacío si no se han pedido.
 * @property {boolean} cut Había más pasos de los que se guardan.
 * @property {ProgramError[]} warnings Memoria que se ha quedado sin liberar.
 * @property {Map<number, number>} counts Cuántos pasos se han dado en cada línea mientras la función pedida estaba en marcha.
 *   Un paso es una instrucción que se ejecuta o una condición que se comprueba.
 * @property {Made[]} calls Las llamadas a funciones del programa desde el principal, con las que hace cada una. Vacío si no se han pedido.
 */
/**
 * Una llamada a una función del programa.
 * @typedef {object} Made
 * @property {string} name
 * @property {string[]} args Lo que recibe: el valor, o el nombre del parámetro si es un vector, una estructura,
 *   un puntero o un parámetro de salida.
 * @property {string | null} result Lo que devuelve, si es un valor suelto.
 * @property {Made[]} calls Las llamadas que hace, en orden.
 */

const MAX_STEPS = 1_000_000;
const MAX_OUTPUT = 100_000;
const MAX_DEPTH = 1000;
const MAX_CELLS = 1_000_000;

/**
 * @param {import('./ast.js').Program} program Comprobado y sin errores.
 * @param {{ input?: string; maxSteps?: number; record?: number; calls?: boolean; count?: string }} [options] `record`: cuántos pasos se
 *   guardan como mucho; 0, ninguno. `calls`: guardar las llamadas. `count`: la
 *   función de la que se cuentan los pasos, con los de las funciones a las que llama.
 * @returns {Result}
 */
export function execute(program, { input = '', maxSteps = MAX_STEPS, record = 0, calls = false, count } = {}) {
	const machine = new Machine(program, input, maxSteps, record, calls, count);
	/** @type {ProgramError | null} */
	let error = null;
	try {
		machine.run();
	} catch (thrown) {
		// La recursividad del programa gasta también la pila del navegador.
		if (thrown instanceof RangeError && machine.frames.length > 50) error = machine.tooDeep();
		else if (thrown instanceof ProgramError) error = thrown;
		else throw thrown;
	}
	return { output: machine.output, error, steps: machine.steps, cut: machine.cut, warnings: error ? [] : machine.leaks(), counts: machine.counts, calls: machine.calls ?? [] };
}

class Machine {
	/** @param {import('./ast.js').Program} program @param {string} input @param {number} maxSteps @param {number} record @param {boolean} calls @param {string} [counted] */
	constructor(program, input, maxSteps, record, calls, counted) {
		this.program = program;
		this.input = input.replace(/\r\n?/g, '\n');
		this.at = 0;
		this.output = '';
		this.maxSteps = maxSteps;
		this.record = record;
		/** Las llamadas de la función en marcha, si se guardan. @type {Made[] | null} */
		this.calls = calls ? [] : null;
		this.counted = counted;
		/** Cuántas llamadas hay en marcha a la función de la que se cuentan los pasos. */
		this.within = 0;
		/** @type {Map<number, number>} */
		this.counts = new Map();
		this.count = 0;
		/** @type {Step[]} */
		this.steps = [];
		this.cut = false;
		this.isC = program.language === 'c';
		/** Las constantes del programa. @type {Place[]} */
		this.globals = [];
		/** Las llamadas sin terminar, desde el programa principal. @type {{ name: string; position: Position; slots: Place[]; live: { name: string; place: Place }[] }[]} */
		this.frames = [];
		/** Lo que se ha reservado, esté liberado o no. @type {Block[]} */
		this.heap = [];
		/** Los textos escritos en el programa. @type {Map<Expression, Pointer>} */
		this.texts = new Map();
		this.blocks = 0;
		this.used = 0;
		/** Los bucles en marcha. @type {Position[]} */
		this.loops = [];
	}

	run() {
		const { program } = this;
		this.frames.push({ name: program.name, position: program.body.position, slots: [], live: [] });
		for (const constant of program.constants) {
			const variable = /** @type {Variable} */ (constant.variable);
			const place = this.reserve(variable.name, variable.type, variable.position);
			if (constant.value) this.fill(place, constant.value);
			this.globals[variable.slot] = place;
			if (this.record) this.frame.live.push({ name: variable.name, place });
		}
		let last = program.body.position.line;
		for (const statement of program.body.body) {
			last = statement.position.line;
			if (this.statement(statement) === 'return') break;
		}
		if (this.record) this.snapshot(this.steps.at(-1)?.line ?? last, 'end');
	}

	get frame() {
		return this.frames[this.frames.length - 1];
	}

	tooDeep() {
		const { name, position } = this.frame;
		return new ProgramError('too-deep', position, { name, depth: this.frames.length - 1 });
	}

	leaks() {
		/** @type {Map<number, ProgramError>} */
		const lines = new Map();
		for (const { alive, position } of this.heap) {
			if (alive && !lines.has(position.line)) lines.set(position.line, new ProgramError('leak', position));
		}
		return [...lines.values()];
	}

	/** @param {number} line @param {Step['kind']} kind @param {boolean} [result] */
	snapshot(line, kind, result) {
		if (this.steps.length >= this.record) {
			this.cut = true;
			return;
		}
		/** @type {Map<string, Step['variables'][number]>} */
		const variables = new Map();
		for (const { name, place } of this.frame.live) {
			const type = this.seen(place);
			const empty = place.block.cells.slice(place.offset, place.offset + cells(type)).every((cell) => cell === undefined);
			variables.set(name, { name, type: place.type.name, value: empty ? null : show(type, place.block.cells, place.offset, this.isC) });
		}
		this.steps.push({
			line, kind, ...(result === undefined ? {} : { result }), variables: [...variables.values()], output: this.output.length,
			where: this.frame.name, depth: this.frames.length, ...(this.program.compound ? { memory: this.picture() } : {}),
		});
	}

	/** El tipo con que se ve una variable: un parámetro `vector of integer` tiene las posiciones del que se ha dado. @param {Place} place @returns {Type} */
	seen({ type, low, high }) {
		return type.kind === 'array' && type.length === null ? { ...type, length: (high - low) / cells(/** @type {Type} */ (type.of)) } : type;
	}

	/** @returns {import('./memory.js').Picture} */
	picture() {
		const frames = this.frames.map(({ name, live }) => ({
			name,
			// Las constantes del programa no cambian: no hace falta verlas.
			variables: [...new Map(live.filter(({ place }) => !this.globals.includes(place)).map((variable) => [variable.name, variable])).values()].map(({ name: variable, place }) => ({ name: variable, view: view(this.seen(place), place.block, place.offset, this.isC) })),
		}));
		const heap = this.heap.filter(({ alive, type }) => alive && type).map((block) => {
			const type = /** @type {Type} */ (block.type);
			// Una sola reserva se ve como lo que es, no como un vector de una posición.
			return { name: block.name, alive: true, view: view(type.length === 1 ? /** @type {Type} */ (type.of) : type, block, 0, this.isC) };
		});
		return { frames, heap };
	}

	// ── Memoria ───────────────────────────────────────────────────────────────────────────────────

	/** Un bloque nuevo, sin valores. @param {string} name @param {Type} type @param {Position} position @param {Block['kind']} [kind] @returns {Place} */
	reserve(name, type, position, kind = 'variable') {
		const size = cells(type);
		this.room(size, position);
		/** @type {Block} */
		const block = { id: ++this.blocks, name, type, cells: new Array(size).fill(undefined), alive: true, kind, bytes: 0, position };
		return { block, offset: 0, type, low: 0, high: size };
	}

	/** @param {number} size @param {Position} position */
	room(size, position) {
		this.used += size;
		if (this.used > MAX_CELLS * 10 || size > MAX_CELLS) throw new ProgramError('too-much-memory', position);
	}

	/** Da los valores a una variable nueva. @param {Place} place @param {Expression} value */
	fill(place, value) {
		const { block, offset, type } = place;
		if (value.kind !== 'list') {
			this.put(place, this.value(value));
			return;
		}
		// Lo que no se dice se queda a cero.
		block.cells.fill(0, offset, offset + cells(type));
		let at = offset;
		value.items.forEach((item, index) => {
			const inner = /** @type {Type} */ (type.kind === 'array' ? type.of : type.fields?.[index].type);
			this.fill({ block, offset: at, type: inner, low: at, high: at + cells(inner) }, item);
			at += cells(inner);
		});
	}

	/** @param {Place} place @param {Value} value */
	put({ block, offset }, value) {
		if (Array.isArray(value)) value.forEach((cell, index) => (block.cells[offset + index] = cell));
		else block.cells[offset] = value;
	}

	/** Dónde está algo que se puede cambiar. @param {Expression} node @returns {Place} */
	place(node) {
		switch (node.kind) {
			case 'name': {
				const { slot, global } = /** @type {Variable} */ (node.variable);
				return (global ? this.globals : this.frame.slots)[slot];
			}
			case 'deref':
				return this.follow(this.value(node.value), /** @type {Type} */ (node.type), node.value);
			case 'field': {
				const object = node.arrow ? this.follow(this.value(node.object), /** @type {Type} */ (node.object.type?.to), node.object) : this.place(node.object);
				const { type, offset } = /** @type {{ type: Type; offset: number }} */ (findField(object.type, node.name));
				const low = object.offset + offset;
				return { block: object.block, offset: low, type, low, high: low + cells(type) };
			}
			case 'index':
				return this.element(node);
			default: {
				// Una estructura que acaba de dar una función: `middle(a, b).x`.
				const type = /** @type {Type} */ (node.type);
				const place = this.reserve('', type, node.position);
				this.put(place, this.value(node));
				return place;
			}
		}
	}

	/** @param {import('./ast.js').Index} node @returns {Place} */
	element({ object, index, position }) {
		const first = this.isC ? 0 : 1;
		const { kind, of, to } = /** @type {Type} */ (object.type);
		const inner = /** @type {Type} */ (kind === 'array' ? of : to);
		const size = cells(inner);
		if (kind === 'array') {
			const vector = this.place(object);
			const at = Number(this.value(index)) - first;
			const high = vector.type.length === null ? vector.high : vector.offset + cells(vector.type);
			const length = (high - vector.offset) / size;
			if (at < 0 || at >= length) throw new ProgramError('index-range', index.position, { name: written(object, this.isC), index: at + first, first, last: length - 1 + first });
			return { block: vector.block, offset: vector.offset + at * size, type: inner, low: vector.offset, high };
		}
		const pointer = this.value(object);
		const at = Number(this.value(index)) - first;
		if (!(pointer instanceof Pointer) || !pointer.block.alive) return this.follow(pointer, inner, object);
		const moved = pointer.move(at * size);
		if (moved.offset < moved.low || moved.offset + size > moved.high) {
			const before = (pointer.offset - pointer.low) / size;
			throw new ProgramError('index-range', index.position, { name: written(object, this.isC), index: at + first, first: first - before, last: (pointer.high - pointer.offset) / size - 1 + first });
		}
		return this.follow(moved, inner, object, position);
	}

	/** A donde apunta un puntero, si hay algo. @param {Value} pointer @param {Type} type @param {Expression} node @param {Position} [position] @returns {Place} */
	follow(pointer, type, node, position = node.position) {
		const name = written(node, this.isC);
		if (!(pointer instanceof Pointer)) throw new ProgramError('null-pointer', position, { name });
		const { block, offset, low, high } = pointer;
		if (!block.alive) throw new ProgramError(block.kind === 'heap' ? 'freed' : 'gone', position, { name });
		if (offset < low || offset + cells(type) > high) throw new ProgramError('pointer-range', position, { name });
		return { block, offset, type, low, high };
	}

	/** Lo que hay en un sitio. @param {Place} place @param {Expression} node @returns {Value} */
	load({ block, offset, type, low, high }, node) {
		if (type.kind === 'array') return new Pointer(block, offset, offset, type.length === null ? high : offset + cells(type));
		if (type.kind === 'record') return block.cells.slice(offset, offset + cells(type));
		const value = block.cells[offset];
		if (value === undefined) throw new ProgramError(block.unread?.has(offset) ? 'unread' : 'uninitialized', node.position, { name: written(node, this.isC) });
		return value;
	}

	/** Cuenta un paso. @param {Position} position @param {boolean} [counted] `false`: solo para no dar vueltas sin fin. */
	tick(position, counted = true) {
		if (++this.count > this.maxSteps) {
			const loop = this.loops.at(-1) ?? position;
			throw new ProgramError('endless', loop, { steps: this.maxSteps });
		}
		if (this.within > 0 && counted) this.counts.set(position.line, (this.counts.get(position.line) ?? 0) + 1);
	}

	/** Antes de una instrucción. @param {Position} position */
	before(position) {
		this.tick(position);
		if (this.record) this.snapshot(position.line, 'statement');
	}

	/** Una condición. @param {Expression} condition @param {Position} position */
	test(condition, position) {
		this.tick(position);
		const index = this.steps.length;
		if (this.record) this.snapshot(position.line, 'test');
		const result = this.value(condition) !== 0;
		if (this.steps[index]) this.steps[index].result = result;
		return result;
	}

	// ── Instrucciones ─────────────────────────────────────────────────────────────────────────────

	/** Devuelve cómo se sale: nada, o `break`, `continue` o `return`. @param {Statement} statement @returns {'break' | 'continue' | 'return' | void} */
	statement(statement) {
		switch (statement.kind) {
			case 'declare': {
				const { slot, name, type, position } = /** @type {Variable} */ (statement.variable);
				const { frame } = this;
				if (statement.value) this.before(statement.position);
				const place = this.reserve(name, type, position);
				if (statement.value) this.fill(place, statement.value);
				frame.slots[slot] = place;
				frame.live.push({ name, place });
				return;
			}
			case 'expression':
				this.before(statement.position);
				this.value(statement.value);
				return;
			case 'block':
				return this.block(statement.body);
			case 'empty':
				return;
			case 'if':
				if (this.test(statement.condition, statement.position)) return this.block(statement.then.body);
				if (statement.otherwise) return this.block(statement.otherwise.body);
				return;
			case 'while':
				return this.loop(statement.position, () => {
					while (this.test(statement.condition, statement.position)) {
						const exit = this.block(statement.body.body);
						if (exit === 'return') return exit;
						if (exit === 'break') break;
					}
				});
			case 'do':
				return this.loop(statement.position, () => {
					do {
						const exit = this.block(statement.body.body);
						if (exit === 'return') return exit;
						if (exit === 'break') break;
					} while (this.test(statement.condition, statement.end));
				});
			case 'for':
				return this.for(statement);
			case 'count':
				return this.countLoop(statement);
			case 'switch':
				return this.choice(statement);
			case 'break':
			case 'continue':
				this.before(statement.position);
				return statement.kind;
			case 'return':
				this.before(statement.position);
				this.result = statement.value ? this.value(statement.value) : undefined;
				return 'return';
		}
	}

	/** Instrucciones en su propio ámbito: al salir, sus variables dejan de existir. @param {Statement[]} body */
	block(body) {
		const { live } = this.frame;
		const { length } = live;
		for (const statement of body) {
			const exit = this.statement(statement);
			if (exit) {
				this.forget(live, length);
				return exit;
			}
		}
		this.forget(live, length);
	}

	/** Las variables de un bloque (o de una función) dejan de existir. @param {{ place: Place; alias?: boolean }[]} live @param {number} from */
	forget(live, from) {
		if (live.length === from) return;
		for (const { place, alias } of live.splice(from)) if (!alias) place.block.alive = false;
	}

	/** @param {Position} position @param {() => 'return' | void} body */
	loop(position, body) {
		this.loops.push(position);
		const exit = body();
		this.loops.pop();
		return exit;
	}

	/** @param {import('./ast.js').For} statement */
	for({ position, start, condition, update, body }) {
		const { live } = this.frame;
		const { length } = live;
		start.forEach((inner) => this.statement(inner));
		const exit = this.loop(position, () => {
			for (;;) {
				if (condition ? !this.test(condition, position) : this.tick(position, false)) break;
				const inner = this.block(body.body);
				if (inner === 'return') return inner;
				if (inner === 'break') break;
				if (update) {
					this.before(position);
					this.value(update);
				}
			}
		});
		this.forget(live, length);
		return exit;
	}

	/**
	 * El `for` del pseudocódigo. El final y el paso se calculan una vez, al empezar. Al acabar, la variable
	 * se queda en el primer valor que se pasa del final, como en el `for` de C que hace lo mismo.
	 * @param {import('./ast.js').Count} statement
	 */
	countLoop({ position, variable, from, to, by, body }) {
		this.before(position);
		const place = this.place(variable);
		this.put(place, this.value(from));
		const end = Number(this.value(to));
		const step = by ? Number(this.value(by)) : 1;
		if (step === 0) throw new ProgramError('for-step-zero', position);
		return this.loop(position, () => {
			for (;;) {
				this.tick(position);
				const value = Number(this.load(place, variable));
				const goes = step > 0 ? value <= end : value >= end;
				if (this.record) this.snapshot(position.line, 'test', goes);
				if (!goes) return;
				const exit = this.block(body.body);
				if (exit) return /** @type {'return'} */ (exit);
				this.put(place, integer(Number(this.load(place, variable)) + step, position));
			}
		});
	}

	/** @param {import('./ast.js').Switch} statement */
	choice({ position, value, cases }) {
		this.before(position);
		const chosen = this.value(value);
		let index = cases.findIndex((option) => option.value !== null && this.value(option.value) === chosen);
		if (index === -1) index = cases.findIndex((option) => option.value === null);
		if (index === -1) return;
		for (const option of cases.slice(index)) {
			const exit = this.block(option.body);
			if (exit === 'break') return;
			if (exit) return exit;
		}
	}

	// ── Expresiones ───────────────────────────────────────────────────────────────────────────────

	/** @param {Expression} node @returns {Value} */
	value(node) {
		switch (node.kind) {
			case 'literal':
				return this.isC && typeof node.value === 'string' ? this.text(node) : node.value;
			case 'name':
			case 'deref':
			case 'field':
				return this.load(this.place(node), node);
			case 'index':
				return node.object.type?.kind === 'string' ? this.letter(node).code : this.load(this.place(node), node);
			case 'unary': {
				const operand = this.value(node.value);
				if (node.op === '!') return operand === 0 ? 1 : 0;
				const value = Number(operand);
				if (node.op === '+') return value;
				return node.type && isReal(node.type) ? -value : integer(-value, node.position);
			}
			case 'binary':
				return this.binary(node);
			case 'cast':
				return this.cast(node);
			case 'assign':
				return this.store(node.target, this.value(node.value));
			case 'step': {
				const before = this.value(node.target);
				const type = /** @type {Type} */ (node.type);
				if (before instanceof Pointer) {
					const moved = this.store(node.target, this.move(before, node.by, type, node.position));
					return node.prefix ? moved : before;
				}
				const old = Number(before);
				const next = isReal(type) ? old + node.by : integer(old + node.by, node.position);
				const stored = this.store(node.target, convert(next, INT_LIKE.has(type.kind) ? INT : type, type, node.position));
				return node.prefix ? stored : old;
			}
			case 'call':
				return this.call(node);
			case 'address':
				return this.address(node.target);
			case 'sizeof':
			case 'list':
				throw new Error(`"${node.kind}" se resuelve al comprobar el programa.`);
		}
	}

	/** @param {Expression} target */
	address(target) {
		const { block, offset, type, low, high } = this.place(target);
		return new Pointer(block, offset, Math.min(low, offset), Math.max(high, offset + cells(type)));
	}

	/** Guarda un valor. El sitio se busca después de calcularlo. @param {Expression} target @param {Value} value */
	store(target, value) {
		if (target.kind === 'index' && target.object.type?.kind === 'string') {
			const { letters, at } = this.letter(target);
			letters[at] = String.fromCodePoint(Number(value));
			this.store(target.object, letters.join(''));
			return value;
		}
		const place = this.place(target);
		if (place.block.kind === 'text') throw new ProgramError('literal-write', target.position);
		this.put(place, value);
		return value;
	}

	/** Una letra de un texto en pseudocódigo. @param {import('./ast.js').Index} node */
	letter({ object, index }) {
		const letters = [...String(this.value(object))];
		const at = Number(this.value(index)) - 1;
		if (at < 0 || at >= letters.length) throw new ProgramError(letters.length ? 'index-range' : 'index-empty', index.position, { name: written(object, this.isC), index: at + 1, first: 1, last: letters.length });
		return { letters, at, code: /** @type {number} */ (letters[at].codePointAt(0)) };
	}

	/** Un texto escrito en un programa de C: sus letras y un `\0` al final. @param {import('./ast.js').Literal} node */
	text(node) {
		let pointer = this.texts.get(node);
		if (!pointer) {
			const codes = [...encode(String(node.value)), 0];
			const { block } = this.reserve('', { kind: 'array', name: 'char[]', of: { kind: 'char', name: 'char' }, length: codes.length }, node.position, 'text');
			block.cells = codes;
			pointer = new Pointer(block, 0, 0, codes.length);
			this.texts.set(node, pointer);
		}
		return pointer;
	}

	/** Mueve un puntero unas posiciones. Puede quedarse justo detrás de la última, pero no más lejos. @param {Pointer} pointer @param {number} by @param {Type} type @param {Position} position */
	move(pointer, by, type, position) {
		const moved = pointer.move(by * cells(/** @type {Type} */ (type.to)));
		if (moved.offset < moved.low || moved.offset > moved.high) throw new ProgramError('pointer-moved', position);
		return moved;
	}

	/** @param {import('./ast.js').Cast} node @returns {Value} */
	cast({ value, to, position }) {
		const found = this.value(value);
		if (to.kind !== 'pointer') return found instanceof Pointer ? 1 : convert(/** @type {number | string} */ (found), /** @type {Type} */ (value.type), to, position);
		if (!(found instanceof Pointer) || found.block.type || to.to?.kind === 'void') return found;
		// Memoria recién reservada: ahora se sabe para qué es.
		const of = /** @type {Type} */ (to.to);
		const { size } = bytes(of);
		const { block } = found;
		const length = block.bytes / size;
		if (!Number.isInteger(length) || length < 1) throw new ProgramError('malloc-size', block.position, { bytes: block.bytes, type: of.name, size });
		block.type = { kind: 'array', name: `${of.name}[]`, of, length };
		this.room(cells(block.type), block.position);
		block.cells = new Array(cells(block.type)).fill(undefined);
		return new Pointer(block, 0, 0, block.cells.length);
	}

	/** Llama a una función del programa. @param {Function} called @param {import('./ast.js').Call} node @returns {Value} */
	invoke(called, { args, position }) {
		/** @type {{ name: string; place: Place; alias?: boolean }[]} */
		const live = [];
		/** @type {Place[]} */
		const slots = [];
		const given = called.params.map(({ mode, type }, index) => (mode && (mode !== 'in' || type.kind === 'array') ? this.place(args[index]) : this.value(args[index])));
		called.params.forEach(({ name, type, mode, variable, position: at }, index) => {
			const value = given[index];
			const alias = mode !== undefined && (mode !== 'in' || type.kind === 'array');
			const place = alias ? { .../** @type {Place} */ (value), type } : this.reserve(name, type, at);
			if (!alias) this.put(place, /** @type {Value} */ (value));
			// Un parámetro de salida empieza sin valor: lo que hubiera no se puede usar.
			if (mode === 'out') place.block.cells.fill(undefined, place.offset, place.offset + cells(this.seen(place)));
			slots[/** @type {Variable} */ (variable).slot] = place;
			live.push({ name, place, alias });
		});
		if (this.frames.length > MAX_DEPTH) throw this.tooDeep();
		this.frames.push({ name: called.name, position: called.position, slots, live });
		const loops = this.loops.splice(0);
		const before = this.calls;
		const made = before && this.made(called, live);
		if (made) {
			before.push(made);
			this.calls = made.calls;
		}
		this.result = undefined;
		if (called.name === this.counted) this.within++;
		const exit = this.block(/** @type {import('./ast.js').Block} */ (called.body).body);
		this.loops.push(...loops);
		this.forget(live, 0);
		this.frames.pop();
		this.calls = before;
		if (called.name === this.counted) this.within--;
		const { result } = this;
		if (called.returns.kind === 'void') return 0;
		if (exit !== 'return' || result === undefined) throw new ProgramError('no-return', called.position, { name: called.name });
		if (made) made.result = this.single(called.returns, result);
		return result;
	}

	/** Una llamada que empieza, con lo que recibe. @param {Function} called @param {{ name: string; place: Place; alias?: boolean }[]} live @returns {Made} */
	made({ name, params }, live) {
		const args = params.map(({ type }, index) => {
			const { place, alias, name: param } = live[index];
			return (alias ? null : this.single(type, place.block.cells[place.offset])) ?? param;
		});
		return { name, args, result: null, calls: [] };
	}

	/** Un valor suelto, como se ve en la tabla; `null`, si no lo es. @param {Type} type @param {Value | undefined} value */
	single(type, value) {
		if (type.kind === 'array' || type.kind === 'record' || value === undefined || value instanceof Pointer || Array.isArray(value)) return null;
		return show(type, [value], 0, this.isC);
	}

	/** @param {import('./ast.js').Binary} node @returns {number | Pointer} */
	binary({ op, left, right, type, position }) {
		// `and` y `or` no miran el segundo lado si con el primero ya se sabe el resultado.
		if (op === '&&') return this.value(left) !== 0 && this.value(right) !== 0 ? 1 : 0;
		if (op === '||') return this.value(left) !== 0 || this.value(right) !== 0 ? 1 : 0;
		const a = this.value(left);
		const b = this.value(right);
		if (op === '==') return same(a, b) ? 1 : 0;
		if (op === '!=') return same(a, b) ? 0 : 1;
		if (a instanceof Pointer || b instanceof Pointer) return this.pointers(op, a, b, /** @type {import('./ast.js').Binary} */ ({ left, right, type, position }));
		switch (op) {
			case '<':
				return a < b ? 1 : 0;
			case '<=':
				return a <= b ? 1 : 0;
			case '>':
				return a > b ? 1 : 0;
			case '>=':
				return a >= b ? 1 : 0;
		}
		const x = Number(a);
		const y = Number(b);
		if (y === 0 && (op === '/' || op === 'div' || op === '%')) throw new ProgramError('division-by-zero', position);
		const result = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '%' ? x % y : x / y;
		if (type?.kind === 'double') return result;
		if (type?.kind === 'float') return Math.fround(result);
		return integer(Math.trunc(result), position);
	}

	/** Operaciones con punteros: `p + 1`, `p - q`, `p < q`. @param {string} op @param {Value} a @param {Value} b @param {import('./ast.js').Binary} node */
	pointers(op, a, b, { left, right, type, position }) {
		if (a instanceof Pointer && b instanceof Pointer) {
			if (a.block !== b.block) throw new ProgramError('pointer-apart', position);
			const apart = a.offset - b.offset;
			if (op === '-') return apart / cells(/** @type {Type} */ (left.type?.to));
			return Number(op === '<' ? apart < 0 : op === '<=' ? apart <= 0 : op === '>' ? apart > 0 : apart >= 0);
		}
		const [pointer, by, node] = a instanceof Pointer ? [a, Number(b), left] : [/** @type {Pointer} */ (b), Number(a), right];
		if (!(pointer instanceof Pointer) || !(typeof by === 'number')) throw new ProgramError('null-pointer', node.position, { name: written(node, this.isC) });
		return this.move(pointer, op === '-' ? -by : by, /** @type {Type} */ (type), position);
	}

	// ── Entrada y salida ──────────────────────────────────────────────────────────────────────────

	/** @param {string} text @param {Position} position */
	write(text, position) {
		const bytes = /[\uf780-\uf7ff]/.test(text);
		this.output += text;
		if (bytes) this.output = this.output.slice(0, -text.length - 3) + joinBytes(this.output.slice(-text.length - 3));
		if (this.output.length > MAX_OUTPUT) throw new ProgramError('too-much-output', this.loops.at(-1) ?? position);
	}

	/** @param {import('./ast.js').Call} node @returns {Value} */
	call(node) {
		const { name, args, position } = node;
		if (node.calls) return this.invoke(node.calls, node);
		if (name === 'printf') {
			const text = this.formatted(node);
			this.write(text, position);
			return new TextEncoder().encode(text).length;
		}
		if (name === 'scanf') return this.scan(node);
		if (name.startsWith('read')) return this.read(name, position);
		if (name === 'alloc') return this.alloc(node);
		if (name === 'assert') return this.assert(node);
		if (this.isC) return this.library(node);
		const value = this.value(args[0]);
		switch (name) {
			case 'free':
				this.release(value, position);
				return 0;
			case 'length':
				return [...String(value)].length;
			case 'concat':
				return String(value) + this.value(args[1]);
			case 'charToString':
				return String.fromCodePoint(Number(value));
			case 'writeInteger':
			case 'writeString':
				this.write(String(value), position);
				return 0;
			case 'writeReal':
				this.write(plainReal(Number(value)), position);
				return 0;
			case 'writeChar':
				this.write(String.fromCodePoint(Number(value)), position);
				return 0;
			case 'writeBoolean':
				this.write(value ? 'true' : 'false', position);
				return 0;
			case 'integerToReal':
			case 'charToCode':
				return value;
			case 'realToInteger':
				return integer(Math.trunc(Number(value)), position);
			case 'codeToChar':
				if (Number(value) < 0 || Number(value) > 255) throw new ProgramError('char-range', position, { value });
				return value;
		}
		throw new Error(`Falta ejecutar "${name}".`);
	}

	/** `assert`: si la condición no se cumple, el programa se para ahí. @param {import('./ast.js').Call} node */
	assert({ args: [condition], position, written: text = '' }) {
		if (this.value(condition) !== 0) return 0;
		const values = this.involved(condition).join(', ');
		throw new ProgramError(values ? 'assert-values' : 'assert', position, values ? { condition: text, values } : { condition: text });
	}

	/** Lo que valen las variables de una condición: `n = -2`. Nada, si la condición cambia alguna. @param {Expression} condition */
	involved(condition) {
		/** @type {Map<string, string>} */
		const values = new Map();
		let changes = false;
		/** @param {Expression} node */
		const visit = (node) => {
			if (node.kind === 'assign' || node.kind === 'step') changes = true;
			if (node.kind === 'unary' || node.kind === 'cast') visit(node.value);
			if (node.kind === 'binary') [node.left, node.right].forEach(visit);
			if (node.kind === 'call') node.args.forEach(visit);
			if (node.kind === 'index') visit(node.index);
			if (['name', 'index', 'field', 'deref'].includes(node.kind) && !calls(node)) {
				const text = this.known(node);
				if (text !== null) values.set(written(node, this.isC), text);
			}
		};
		visit(condition);
		return changes ? [] : [...values].map(([name, value]) => `${name} = ${value}`);
	}

	/** Un valor suelto, como se ve en la tabla; `null`, si no lo hay o no dice nada (a dónde apunta un puntero). @param {Expression} node */
	known(node) {
		try {
			const { type, block, offset } = this.place(node);
			const value = block.cells[offset];
			return this.single(type, value);
		} catch (error) {
			// La parte de la condición que no se ha mirado: `p->x` en `p != NULL && p->x > 0`.
			if (error instanceof ProgramError) return null;
			throw error;
		}
	}

	/** `alloc(p)` y `alloc(p, n)`. @param {import('./ast.js').Call} node */
	alloc({ args, position }) {
		const [target, count] = args;
		const of = /** @type {Type} */ (target.type?.to);
		const length = count ? Number(this.value(count)) : 1;
		if (length < 1) throw new ProgramError('alloc-size', position, { size: length });
		const { block } = this.reserve(`#${this.heap.length + 1}`, { kind: 'array', name: '', of, length }, position, 'heap');
		this.heap.push(block);
		this.store(target, new Pointer(block, 0, 0, block.cells.length));
		return 0;
	}

	/** @param {Value} pointer @param {Position} position */
	release(pointer, position) {
		if (!(pointer instanceof Pointer)) return;
		const { block, offset } = pointer;
		if (block.kind !== 'heap' || (block.alive && offset !== 0)) throw new ProgramError('free-invalid', position);
		if (!block.alive) throw new ProgramError('free-twice', position);
		block.alive = false;
	}

	/** Las funciones de las bibliotecas de C. @param {import('./ast.js').Call} node @returns {Value} */
	library({ name, args, position }) {
		if (name === 'getchar') return this.at < this.input.length ? this.input.charCodeAt(this.at++) : -1;
		if (name === 'fgets') return this.line(args[0], Number(this.value(args[1])));
		const values = args.map((arg) => this.value(arg));
		const [first, second] = values;
		if (Object.hasOwn(CHARACTERS, name)) return CHARACTERS[name](Number(first));
		switch (name) {
			case 'abs':
				return integer(Math.abs(Number(first)), position);
			case 'free':
				this.release(first, position);
				return 0;
			case 'malloc':
				return this.malloc(Number(first), position);
			case 'realloc': {
				const fresh = this.malloc(Number(second), position);
				if (!(first instanceof Pointer)) return fresh;
				const of = first.block.type?.of;
				this.release(first, position);
				if (!of) return fresh;
				const kept = /** @type {Pointer} */ (this.cast({ kind: 'cast', written: false, position, to: { kind: 'pointer', name: '', to: of }, value: /** @type {any} */ ({ kind: 'literal', value: fresh }) }));
				first.block.cells.slice(0, kept.block.cells.length).forEach((cell, index) => (kept.block.cells[index] = cell));
				return kept;
			}
			case 'strlen':
				return this.codes(first, args[0]).length;
			case 'strcpy':
				this.write0(first, 0, this.codes(second, args[1]), args[0]);
				return first;
			case 'strcat':
				this.write0(first, this.codes(first, args[0]).length, this.codes(second, args[1]), args[0]);
				return first;
			case 'strcmp': {
				const [a, b] = [this.codes(first, args[0]), this.codes(second, args[1])];
				for (let i = 0; i <= a.length; i++) {
					const apart = ((a[i] ?? 0) & 255) - ((b[i] ?? 0) & 255);
					if (apart !== 0) return Math.sign(apart);
				}
				return 0;
			}
		}
		throw new Error(`Falta ejecutar "${name}".`);
	}

	/** @param {number} size @param {Position} position */
	malloc(size, position) {
		if (size < 1) throw new ProgramError('alloc-size', position, { size });
		/** @type {Block} */
		const block = { id: ++this.blocks, name: `#${this.heap.length + 1}`, type: null, cells: [], alive: true, kind: 'heap', bytes: size, position };
		this.heap.push(block);
		return new Pointer(block, 0, 0, 0);
	}

	/** Las letras de un texto de C, hasta su `\0`. @param {Value} pointer @param {Expression} node @returns {number[]} */
	codes(pointer, node) {
		const { block, offset, high } = this.follow(pointer, { kind: 'char', name: 'char' }, node);
		const name = written(node, this.isC);
		for (let at = offset; at < high; at++) {
			const code = block.cells[at];
			if (code === undefined) throw new ProgramError(at === offset ? (block.unread?.has(at) ? 'unread' : 'uninitialized') : 'text-end', node.position, { name });
			if (code === 0) return /** @type {number[]} */ (block.cells.slice(offset, at));
		}
		throw new ProgramError('text-end', node.position, { name });
	}

	/** Escribe un texto y su `\0` donde apunta un puntero, si caben. @param {Value} pointer @param {number} from @param {number[]} codes @param {Expression} node */
	write0(pointer, from, codes, node) {
		const { block, offset, high } = this.follow(pointer, { kind: 'char', name: 'char' }, node);
		if (block.kind === 'text') throw new ProgramError('literal-write', node.position);
		const room = high - offset - from;
		if (codes.length + 1 > room) throw new ProgramError('text-full', node.position, { name: written(node, this.isC), size: high - offset, needs: from + codes.length + 1 });
		[...codes, 0].forEach((code, index) => (block.cells[offset + from + index] = code));
	}

	/** `fgets`: una línea entera, con su salto, o lo que quepa. Al final de la entrada, `NULL`. @param {Expression} target @param {number} size */
	line(target, size) {
		const pointer = this.value(target);
		if (this.at >= this.input.length) return 0;
		const end = this.input.indexOf('\n', this.at);
		const codes = encode(this.input.slice(this.at, end === -1 ? undefined : end + 1)).slice(0, Math.max(0, size - 1));
		this.at += decode(codes).length;
		const { high, offset } = /** @type {Pointer} */ (pointer);
		if (pointer instanceof Pointer && size > high - offset) throw new ProgramError('text-full', target.position, { name: written(target, this.isC), size: high - offset, needs: size });
		this.write0(pointer, 0, codes, target);
		return pointer;
	}

	/** @param {import('./ast.js').Call} node */
	formatted({ args, format = [] }) {
		let index = 0;
		return format
			.map((part) => {
				if (part.kind !== 'value') return part.kind === 'text' ? part.text : ' ';
				const node = args[index++];
				const value = this.value(node);
				if (part.letter === 's') return formatValue(part, decode(this.codes(value, node)));
				return formatValue(part, part.letter === 'u' ? Number(value) >>> 0 : Number(value));
			})
			.join('');
	}

	/** Lee un dato en pseudocódigo: lo siguiente que no sea espacio; `readString`, hasta el final de la línea. @param {string} name @param {Position} position */
	read(name, position) {
		const take = (/** @type {RegExp} */ pattern) => {
			pattern.lastIndex = this.at;
			const found = pattern.exec(this.input)?.[0] ?? '';
			this.at += found.length;
			return found;
		};
		take(/\s*/y);
		if (this.at >= this.input.length) throw new ProgramError('input-end', position, { name });
		if (name === 'readString') return take(/[^\n]*/y).trimEnd();
		if (name === 'readChar') return /** @type {number} */ (take(/[^]/uy).codePointAt(0));
		const text = take(/\S+/y);
		const fail = () => new ProgramError('input-type', position, { name, text });
		if (name === 'readBoolean') {
			if (text !== 'true' && text !== 'false') throw fail();
			return text === 'true' ? 1 : 0;
		}
		if (!(name === 'readInteger' ? /^[+-]?\d+$/ : /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/).test(text)) throw fail();
		return name === 'readInteger' ? integer(Number(text), position) : Number(text);
	}

	/**
	 * `scanf`: devuelve cuántos datos ha leído, o -1 si ya no quedaba nada. Si un dato no es lo que se espera,
	 * lo deja sin leer y las variables que faltan se quedan como estaban.
	 * @param {import('./ast.js').Call} node
	 */
	scan({ args, format = [], position }) {
		let done = 0;
		const stop = (/** @type {boolean} */ end) => {
			for (const arg of args.slice(done)) {
				const { block, offset } = /** @type {Pointer} */ (this.value(arg));
				if (block?.cells[offset] === undefined) (block.unread ??= new Set()).add(offset);
			}
			return end && done === 0 ? -1 : done;
		};
		const spaces = () => {
			while (/\s/.test(this.input[this.at] ?? '')) this.at++;
		};
		for (const part of format) {
			if (part.kind === 'space') {
				spaces();
				continue;
			}
			if (part.kind === 'text') {
				for (const char of part.text) {
					if (this.at >= this.input.length) return stop(true);
					if (!this.input.startsWith(char, this.at)) return stop(false);
					this.at += char.length;
				}
				continue;
			}
			if (part.letter !== 'c') spaces();
			if (this.at >= this.input.length) return stop(true);
			const target = args[done];
			if (part.letter === 's') {
				const word = /** @type {RegExpExecArray} */ (/^\S+/.exec(this.input.slice(this.at)))[0];
				const codes = encode(word).slice(0, part.width || undefined);
				this.at += decode(codes).length;
				this.write0(this.value(target), 0, codes, target);
				done++;
				continue;
			}
			let value;
			if (part.letter === 'c') {
				value = /** @type {number} */ (this.input.codePointAt(this.at++));
				if (value > 127) throw new ProgramError('char-range', position, { value });
			} else {
				const real = part.letter === 'f' || part.letter === 'lf';
				const pattern = real ? /[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/y : /[+-]?\d+/y;
				pattern.lastIndex = this.at;
				const text = pattern.exec(this.input)?.[0];
				if (text === undefined) return stop(false);
				this.at += text.length;
				value = real ? Number(text) : integer(Number(text), position);
				if (part.letter === 'f') value = Math.fround(value);
			}
			this.put(this.follow(this.value(target), /** @type {Type} */ (target.type?.to), target), value);
			done++;
		}
		return done;
	}
}

const INT = /** @type {Type} */ ({ kind: 'int', name: 'int' });
const INT_LIKE = new Set(['int', 'char', 'bool', 'enum']);

/** ¿Hay que llamar a una función, o cambiar algo, para saber dónde está? @param {Expression} node @returns {boolean} */
function calls(node) {
	if (node.kind === 'name' || node.kind === 'literal') return false;
	if (node.kind === 'index') return calls(node.object) || calls(node.index);
	if (node.kind === 'field') return calls(node.object);
	if (node.kind === 'binary') return calls(node.left) || calls(node.right);
	return node.kind === 'deref' || node.kind === 'unary' || node.kind === 'cast' ? calls(node.value) : true;
}

/** Un entero, si cabe. @param {number} value @param {Position} position */
function integer(value, position) {
	if (!(value >= INT_MIN && value <= INT_MAX)) throw new ProgramError('overflow', position);
	// Quita el cero negativo.
	return value | 0;
}

/** @param {number | string} value @param {Type} from @param {Type} to @param {Position} position @returns {number | string} */
function convert(value, from, to, position) {
	const number = Number(value);
	switch (to.kind) {
		case 'float':
			return Math.fround(number);
		case 'double':
			return number;
		case 'bool':
			return number === 0 ? 0 : 1;
		case 'char': {
			const code = isReal(from) ? Math.trunc(number) : number;
			if (!(code >= 0 && code <= 127)) throw new ProgramError('char-range', position, { value: code });
			return code;
		}
		default:
			return isReal(from) ? integer(Math.trunc(number), position) : number;
	}
}
