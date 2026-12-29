// @ts-check
// Árboles de juego: el valor de cada nodo (minimax, y la media en los nodos de azar) y las ramas que quita la poda
// alfa-beta. Lo usan el dibujo, la corrección en el navegador y los generadores. Sin dependencias.
//
// Un nodo: { n: 'A', t: 'max' | 'min' | 'azar', h: [nodos], p?: [probabilidades] }; una hoja, { v: 7 }.
// Cada nodo se nombra por su camino desde la raíz: '' la raíz, '0' su primer hijo, '0.1' el segundo de este.

/** @typedef {{ n?: string; t?: 'max' | 'min' | 'azar'; v?: number; p?: number[]; h?: GameNode[] }} GameNode */

const join = (/** @type {string} */ path, /** @type {number} */ i) => (path === '' ? String(i) : `${path}.${i}`);

/** Todos los nodos con su camino y su profundidad, en el orden de visita. @param {GameNode} root */
export function walk(root) {
	/** @type {{ node: GameNode; path: string; depth: number }[]} */
	const list = [];
	const visit = (/** @type {GameNode} */ node, /** @type {string} */ path, /** @type {number} */ depth) => {
		list.push({ node, path, depth });
		node.h?.forEach((child, i) => visit(child, join(path, i), depth + 1));
	};
	visit(root, '', 0);
	return list;
}

/** El valor de cada nodo, sin podar nada. @param {GameNode} root @returns {Record<string, number>} */
export function minimax(root) {
	/** @type {Record<string, number>} */
	const values = {};
	const visit = (/** @type {GameNode} */ node, /** @type {string} */ path) => {
		if (!node.h?.length) {
			if (typeof node.v !== 'number') throw new Error(`El nodo "${node.n ?? path}" no tiene ni hijos ni valor.`);
			return (values[path] = node.v);
		}
		const below = node.h.map((child, i) => visit(child, join(path, i)));
		if (node.t === 'max') return (values[path] = Math.max(...below));
		if (node.t === 'min') return (values[path] = Math.min(...below));
		if (node.t !== 'azar') throw new Error(`El nodo "${node.n ?? path}" no dice si es max, min o azar.`);
		const p = node.p ?? below.map(() => 1 / below.length);
		if (p.length !== below.length || Math.abs(p.reduce((a, b) => a + b, 0) - 1) > 1e-9) throw new Error(`Las probabilidades de "${node.n ?? path}" no suman 1.`);
		return (values[path] = Math.round(below.reduce((sum, v, i) => sum + v * p[i], 0) * 1e9) / 1e9);
	};
	visit(root, '');
	return values;
}

/**
 * La poda alfa-beta, de izquierda a derecha, que corta cuando α ≥ β. `cut`: los nodos que se quitan (solo el primero de cada
 * rama, no los de debajo). `steps`: los nodos por orden de visita, con α y β al entrar y el valor que devuelve cada uno.
 * @param {GameNode} root
 */
export function alphaBeta(root) {
	/** @type {string[]} */
	const cut = [];
	/** @type {{ path: string; alpha: number; beta: number; value: number }[]} */
	const steps = [];
	const visit = (/** @type {GameNode} */ node, /** @type {string} */ path, /** @type {number} */ alpha, /** @type {number} */ beta) => {
		const step = { path, alpha, beta, value: 0 };
		steps.push(step);
		if (!node.h?.length) return (step.value = /** @type {number} */ (node.v));
		if (node.t === 'azar') throw new Error('La poda alfa-beta no vale con nodos de azar.');
		let best = node.t === 'max' ? -Infinity : Infinity;
		node.h.forEach((child, i) => {
			if (alpha >= beta) return void cut.push(join(path, i));
			const value = visit(child, join(path, i), alpha, beta);
			if (node.t === 'max') {
				best = Math.max(best, value);
				alpha = Math.max(alpha, best);
			} else {
				best = Math.min(best, value);
				beta = Math.min(beta, best);
			}
		});
		return (step.value = best);
	};
	const value = visit(root, '', -Infinity, Infinity);
	return { value, cut, steps };
}

/** ¿Está el nodo, o alguno de los que tiene encima, entre los marcados? @param {string} path @param {Iterable<string>} marked */
export function below(path, marked) {
	for (const top of marked) if (path === top || path.startsWith(`${top}.`)) return true;
	return false;
}
