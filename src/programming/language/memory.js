// @ts-check
// La memoria de un programa en marcha. Cada variable, cada texto de C y cada reserva de memoria es un bloque
// de casillas, y un puntero dice a qué casilla de qué bloque apunta y entre cuáles se puede mover. Así se
// sabe si se sale de un vector o si apunta a algo que ya no existe.
import { cells, showValue } from './types.js';

/** @typedef {import('./types.js').Type} Type */
/** @typedef {number | string | Pointer | undefined} Cell Un valor suelto; `undefined`, sin valor todavía. */
/** @typedef {number | string | Pointer | Cell[]} Value Una estructura entera es la lista de sus casillas. */

/**
 * @typedef {object} Block
 * @property {number} id
 * @property {string} name El de la variable; `#1`, `#2`… en la memoria reservada.
 * @property {Type | null} type `null`: reservada con `malloc` y todavía sin usar.
 * @property {Cell[]} cells
 * @property {boolean} alive
 * @property {'variable' | 'heap' | 'text'} kind
 * @property {number} bytes Los que se pidieron, en la memoria reservada.
 * @property {import('./errors.js').Position} position
 * @property {Set<number>} [unread] Casillas que se quedaron sin valor porque `scanf` no pudo leerlo.
 */

/**
 * Un sitio donde se guarda algo: una variable, un campo, una posición de un vector…
 * @typedef {object} Place
 * @property {Block} block
 * @property {number} offset
 * @property {Type} type
 * @property {number} low Entre qué casillas se puede mover un puntero que apunte aquí.
 * @property {number} high
 */

export class Pointer {
	/** @param {Block} block @param {number} offset @param {number} low @param {number} high */
	constructor(block, offset, low, high) {
		this.block = block;
		this.offset = offset;
		this.low = low;
		this.high = high;
	}

	/** @param {number} cells */
	move(cells) {
		return new Pointer(this.block, this.offset + cells, this.low, this.high);
	}
}

/** ¿Apuntan al mismo sitio, o son el mismo valor? @param {Value} a @param {Value} b */
export const same = (a, b) => (a instanceof Pointer && b instanceof Pointer ? a.block === b.block && a.offset === b.offset : a === b);

/** El camino a una casilla dentro de un tipo: `[2]`, `.name`, `.next`. @param {Type} type @param {number} offset @param {boolean} isC @returns {string} */
function path(type, offset, isC) {
	if (type.kind === 'array' && type.of) {
		const size = cells(type.of) || 1;
		const index = Math.floor(offset / size);
		return `[${index + (isC ? 0 : 1)}]${type.of.kind === 'pointer' ? '' : path(type.of, offset % size, isC)}`;
	}
	// El principio de una estructura es la estructura entera.
	if (type.kind === 'record' && offset > 0) {
		for (const field of type.fields ?? []) {
			const size = cells(field.type);
			if (offset < size) return `.${field.name}${path(field.type, offset, isC)}`;
			offset -= size;
		}
	}
	return '';
}

/** Un puntero como se ve en la tabla: `&x`, `&v[2]`, `#1`; `✗` si lo que había ya no existe. @param {Pointer} pointer @param {boolean} isC */
export function showPointer({ block, offset }, isC) {
	if (!block.alive) return '✗';
	const inside = block.type ? path(block.type, offset, isC) : '';
	if (block.kind === 'heap') return `→ ${block.name}${inside === '[0]' || inside === '[1]' && !isC ? '' : inside}`;
	if (block.kind === 'text') return `→ ${showText(block.cells, offset)}`;
	return `→ ${block.name}${inside}`;
}

/** Un texto de C, hasta su `\0`. @param {Cell[]} all @param {number} from */
function showText(all, from) {
	const end = all.indexOf(0, from);
	const codes = /** @type {number[]} */ (all.slice(from, end === -1 ? undefined : end));
	return showValue({ kind: 'string', name: '' }, decode(codes));
}

/** Un valor suelto, o `?`. @param {Type} type @param {Cell} value @param {boolean} isC */
function showCell(type, value, isC) {
	if (value === undefined) return '?';
	if (type.kind !== 'pointer') return showValue(type, /** @type {number | string} */ (value));
	return value instanceof Pointer ? showPointer(value, isC) : isC ? 'NULL' : 'null';
}

const MAX_SHOWN = 40;

/** Lo que hay desde una casilla, en una línea: `5`, `{3, 1, ?}`, `{name: "Ana", age: 20}`. @param {Type} type @param {Cell[]} all @param {number} offset @param {boolean} isC @returns {string} */
export function show(type, all, offset, isC) {
	if (type.kind === 'array' && type.of) {
		const { of } = type;
		const size = cells(of);
		const length = type.length ?? 0;
		const part = all.slice(offset, offset + length);
		if (of.kind === 'char' && isC && part.includes(0) && !part.slice(0, part.indexOf(0)).includes(undefined)) return showText(all, offset);
		const items = Array.from({ length: Math.min(length, MAX_SHOWN) }, (_, index) => show(of, all, offset + index * size, isC));
		return `{${items.join(', ')}${length > MAX_SHOWN ? ', …' : ''}}`;
	}
	if (type.kind === 'record') {
		let at = offset;
		const items = (type.fields ?? []).map((field) => {
			const text = `${field.name}: ${show(field.type, all, at, isC)}`;
			at += cells(field.type);
			return text;
		});
		return `{${items.join(', ')}}`;
	}
	return showCell(type, all[offset], isC);
}

/**
 * Lo mismo, por partes, para dibujarlo.
 * @typedef {{ kind: 'cell'; at: string; text: string | null; to: string | null; pointer: boolean }} CellView
 *   `at`: qué casilla es (`bloque:casilla`); `to`: a cuál apunta; sin texto, no tiene valor.
 * @typedef {{ kind: 'array'; at: string; first: number; items: View[]; cut: boolean }} ArrayView
 * @typedef {{ kind: 'record'; at: string; fields: { name: string; view: View }[]; title?: string }} RecordView Con `title`, el nombre que lleva encima (la clase de un objeto de Java).
 * @typedef {CellView | ArrayView | RecordView} View
 * @typedef {{ frames: { name: string; variables: { name: string; view: View }[] }[]; heap: { name: string; view: View; alive: boolean }[] }} Picture
 */

/** @param {Type} type @param {Block} block @param {number} offset @param {boolean} isC @returns {View} */
export function view(type, block, offset, isC) {
	const at = `${block.id}:${offset}`;
	if (type.kind === 'array' && type.of) {
		const { of } = type;
		const length = type.length ?? 0;
		const shown = Math.min(length, MAX_SHOWN);
		return { kind: 'array', at, first: isC ? 0 : 1, items: Array.from({ length: shown }, (_, index) => view(of, block, offset + index * cells(of), isC)), cut: length > shown };
	}
	if (type.kind === 'record') {
		let next = offset;
		const fields = (type.fields ?? []).map((field) => {
			const inner = { name: field.name, view: view(field.type, block, next, isC) };
			next += cells(field.type);
			return inner;
		});
		return { kind: 'record', at, fields };
	}
	const value = block.cells[offset];
	const to = value instanceof Pointer && value.block.alive && value.block.kind !== 'text' ? `${value.block.id}:${value.offset}` : null;
	return { kind: 'cell', at, text: value === undefined ? null : to ? '' : showCell(type, value, isC).replace(/^→ /, ''), to, pointer: type.kind === 'pointer' };
}

// ── Textos de C ────────────────────────────────────────────────────────────────────────────────────

/** Un texto en bytes con signo, como los guarda C: una letra con tilde ocupa dos. @param {string} text */
export const encode = (text) => [...new TextEncoder().encode(text)].map((byte) => (byte > 127 ? byte - 256 : byte));

/** @param {number[]} codes */
export const decode = (codes) => new TextDecoder().decode(new Uint8Array(codes.map((code) => code & 255)));
