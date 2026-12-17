// @ts-check
// Los tipos de datos, comunes a los dos lenguajes. Los valores se guardan como números (un carácter es
// su código; un booleano, 0 o 1; un enumerado, su posición), salvo las cadenas del pseudocódigo. Un vector
// o una estructura son varios valores seguidos, cada uno en su casilla.

/**
 * @typedef {object} Type
 * @property {'int' | 'float' | 'double' | 'char' | 'bool' | 'string' | 'enum' | 'array' | 'record' | 'pointer' | 'void' | 'unknown'} kind
 *   El `real` del pseudocódigo es un `double`. `unknown`: el de algo que ya ha dado un error, para no
 *   dar más por lo mismo.
 * @property {string} name Como se escribe en el programa: `integer`, `int`, `tDay`…
 * @property {string[]} [values] Los valores de un enumerado, en orden.
 * @property {Type} [of] Lo que hay en cada posición de un vector.
 * @property {number | null} [length] Cuántas posiciones tiene; `null`, las del que se reciba (en un parámetro).
 * @property {{ name: string; type: Type }[]} [fields] Los campos de una estructura, en orden. Vacío, si solo se
 *   ha nombrado. Dos tipos son el mismo si comparten esta lista.
 * @property {Type} [to] A qué apunta un puntero.
 * @property {boolean} [readonly] Un puntero por el que no se puede cambiar nada (`const char *`).
 */

export const INT_MIN = -2147483648;
export const INT_MAX = 2147483647;

/** @type {Type} */
export const UNKNOWN = { kind: 'unknown', name: '?' };

/** @type {Record<'integer' | 'real' | 'char' | 'boolean' | 'string', Type>} */
export const PSEUDO = {
	integer: { kind: 'int', name: 'integer' },
	real: { kind: 'double', name: 'real' },
	char: { kind: 'char', name: 'char' },
	boolean: { kind: 'bool', name: 'boolean' },
	string: { kind: 'string', name: 'string' },
};

/** @type {Record<'int' | 'float' | 'double' | 'char' | 'bool', Type>} */
export const C = {
	int: { kind: 'int', name: 'int' },
	float: { kind: 'float', name: 'float' },
	double: { kind: 'double', name: 'double' },
	char: { kind: 'char', name: 'char' },
	bool: { kind: 'bool', name: 'bool' },
};

/** @type {Type} */
export const VOID = { kind: 'void', name: 'void' };

/** Un puntero de C. @param {Type} to @param {boolean} [readonly] @returns {Type} */
export function pointerC(to, readonly = false) {
	return { kind: 'pointer', name: `${readonly ? 'const ' : ''}${to.name}${to.name.endsWith('*') ? '' : ' '}*`, to, ...(readonly ? { readonly } : {}) };
}

/** Un vector de C: `int[5]`, `int[3][4]`. @param {Type} of @param {number | null} length @returns {Type} */
export function arrayC(of, length) {
	const at = of.kind === 'array' ? of.name.indexOf('[') : of.name.length;
	return { kind: 'array', name: `${of.name.slice(0, at)}[${length ?? ''}]${of.name.slice(at)}`, of, length };
}

/** El tipo de `NULL` y de `null`. @param {string} name @returns {Type} */
export const nullType = (name) => ({ kind: 'pointer', name, to: VOID });

/** @param {Type} type */
export const isPointer = (type) => type.kind === 'pointer';
/** Un vector de caracteres de C, que puede guardar un texto. @param {Type} type */
export const isText = (type) => type.kind === 'array' && type.of?.kind === 'char';

/** Cuántas casillas ocupa. @param {Type} type @returns {number} */
export function cells(type) {
	if (type.kind === 'array') return (type.length ?? 0) * cells(/** @type {Type} */ (type.of));
	if (type.kind === 'record') return /** @type {NonNullable<Type['fields']>} */ (type.fields).reduce((sum, field) => sum + cells(field.type), 0);
	return 1;
}

/** Un campo, con la casilla en que empieza. @param {Type} type @param {string} name */
export function findField(type, name) {
	let offset = 0;
	for (const field of type.fields ?? []) {
		if (field.name === name) return { type: field.type, offset };
		offset += cells(field.type);
	}
	return null;
}

/** Lo que ocupa en bytes y a qué múltiplo tiene que empezar, como en un ordenador corriente: es lo que da `sizeof`. @param {Type} type @returns {{ size: number; align: number }} */
export function bytes(type) {
	if (type.kind === 'array') {
		const { size, align } = bytes(/** @type {Type} */ (type.of));
		return { size: size * (type.length ?? 0), align };
	}
	if (type.kind === 'record') {
		let size = 0;
		let align = 1;
		for (const field of type.fields ?? []) {
			const inner = bytes(field.type);
			size = Math.ceil(size / inner.align) * inner.align + inner.size;
			align = Math.max(align, inner.align);
		}
		return { size: Math.ceil(size / align) * align, align };
	}
	const size = { char: 1, bool: 1, void: 1, double: 8, pointer: 8 }[/** @type {string} */ (type.kind)] ?? 4;
	return { size, align: size };
}

/** @param {Type} type */
export const isReal = (type) => type.kind === 'float' || type.kind === 'double';

/** ¿Son el mismo tipo? Un puntero sin tipo (`NULL`, `void *`) vale por cualquier otro. @param {Type} a @param {Type} b @returns {boolean} */
export function sameType(a, b) {
	if (a.kind !== b.kind) return false;
	if (a.kind === 'enum') return a.values === b.values;
	if (a.kind === 'record') return a.fields === b.fields;
	if (a.kind === 'array') return a.length === b.length && sameType(/** @type {Type} */ (a.of), /** @type {Type} */ (b.of));
	if (a.kind === 'pointer') return a.to?.kind === 'void' || b.to?.kind === 'void' || sameType(/** @type {Type} */ (a.to), /** @type {Type} */ (b.to));
	return true;
}

/** Un número con decimales sin exponente y con las cifras justas: `5.0`, `0.1`. @param {number} value */
export function plainReal(value) {
	if (!Number.isFinite(value)) return Number.isNaN(value) ? 'nan' : value > 0 ? 'inf' : '-inf';
	const [mantissa, exponent] = String(Math.abs(value)).split('e');
	let [whole, decimals = ''] = mantissa.split('.');
	const shift = Number(exponent ?? 0);
	if (shift > 0) {
		decimals = decimals.padEnd(shift, '0');
		whole += decimals.slice(0, shift);
		decimals = decimals.slice(shift);
	} else if (shift < 0) {
		whole = whole.padStart(1 - shift, '0');
		decimals = whole.slice(shift) + decimals;
		whole = whole.slice(0, shift);
	}
	return `${value < 0 || Object.is(value, -0) ? '-' : ''}${whole}.${decimals || '0'}`;
}

/** @type {Record<string, string>} */
const ESCAPED = { '\n': '\\n', '\t': '\\t', '\0': '\\0', '\\': '\\\\' };
const escape = (/** @type {string} */ text) => text.replace(/[\n\t\0\\]/g, (char) => ESCAPED[char]);

/**
 * Un valor como se ve en la tabla de seguimiento: `5`, `2.5`, `'a'`, `"hola"`, `true`, `MONDAY`.
 * @param {Type} type @param {number | string} value
 */
export function showValue(type, value) {
	switch (type.kind) {
		case 'float': {
			// Las cifras justas para un `float`: 0.1 y no 0.10000000149011612.
			const number = Number(value);
			for (let digits = 1; digits <= 9; digits++) {
				const short = Number(number.toPrecision(digits));
				if (Math.fround(short) === number) return plainReal(short);
			}
			return plainReal(number);
		}
		case 'double':
			return plainReal(Number(value));
		case 'char':
			// Un trozo de una letra con tilde, que en C ocupa dos `char`.
			if (Number(value) < 0) return String(value);
			return `'${value === 39 ? "\\'" : escape(String.fromCodePoint(Number(value)))}'`;
		case 'bool':
			return value ? 'true' : 'false';
		case 'string':
			return `"${escape(String(value)).replace(/"/g, '\\"')}"`;
		case 'enum':
			return type.values?.[Number(value)] ?? String(value);
		default:
			return String(value);
	}
}
