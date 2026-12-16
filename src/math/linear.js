// @ts-check
// Álgebra lineal numérica, la justa para corregir respuestas con muchas soluciones válidas: una base,
// un vector propio, las ecuaciones de un plano, la solución general de un sistema. Los números llegan
// de expresiones cortas (fracciones, raíces), así que basta con una tolerancia pequeña.

/** @typedef {number[][]} Matrix Por filas. */

const TOLERANCE = 1e-9;

/**
 * Forma escalonada reducida (sin las filas nulas). Cada fila se divide antes por su mayor elemento,
 * para que la tolerancia signifique lo mismo en todas.
 * @param {Matrix} matrix
 * @returns {Matrix}
 */
export function reduce(matrix) {
	const rows = matrix.map((row) => {
		const size = Math.max(...row.map(Math.abs));
		// Una fila casi nula es el ruido del redondeo, no un vector pequeño.
		return row.map((value) => (size <= TOLERANCE ? 0 : value / size));
	});
	const columns = rows[0]?.length ?? 0;
	let pivot = 0;
	for (let column = 0; column < columns && pivot < rows.length; column++) {
		let best = pivot;
		for (let r = pivot + 1; r < rows.length; r++) if (Math.abs(rows[r][column]) > Math.abs(rows[best][column])) best = r;
		if (Math.abs(rows[best][column]) <= TOLERANCE) continue;
		[rows[pivot], rows[best]] = [rows[best], rows[pivot]];
		const lead = rows[pivot][column];
		rows[pivot] = rows[pivot].map((value) => value / lead);
		for (let r = 0; r < rows.length; r++) {
			if (r === pivot) continue;
			const times = rows[r][column];
			rows[r] = rows[r].map((value, c) => value - times * rows[pivot][c]);
		}
		pivot++;
	}
	return rows.slice(0, pivot);
}

/** Rango. */
export const rank = (/** @type {Matrix} */ matrix) => reduce(matrix).length;

/** Todas las filas de `inner` son combinación de las de `outer`. */
export const spans = (/** @type {Matrix} */ outer, /** @type {Matrix} */ inner) => rank([...outer, ...inner]) === rank(outer);

const dot = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.reduce((sum, value, index) => sum + value * b[index], 0);

/** Los vectores son ortogonales dos a dos. */
export const orthogonal = (/** @type {Matrix} */ vectors) =>
	vectors.every((a, i) => vectors.slice(i + 1).every((b) => Math.abs(dot(a, b)) <= TOLERANCE * Math.max(1, Math.sqrt(dot(a, a) * dot(b, b)))));

/** Todos tienen módulo 1. */
export const unitary = (/** @type {Matrix} */ vectors) => vectors.every((v) => Math.abs(dot(v, v) - 1) <= TOLERANCE);

/** @type {(a: Matrix, b: Matrix) => Matrix} */
export const product = (a, b) => a.map((row) => b[0].map((_, column) => dot(row, b.map((other) => other[column]))));

/**
 * `P` diagonaliza `A`: cada columna de `P` es un vector propio y las columnas son independientes.
 * Devuelve si `P` tiene inversa y si lo cumple.
 * @param {Matrix} A
 * @param {Matrix} P
 */
export function diagonalizes(A, P) {
	const columns = (/** @type {Matrix} */ m) => m[0].map((_, c) => m.map((row) => row[c]));
	const images = columns(product(A, P));
	const vectors = columns(P);
	return {
		invertible: rank(P) === P.length,
		diagonal: vectors.every((vector, index) => spans([vector], [images[index]])),
	};
}
