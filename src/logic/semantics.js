// @ts-check
// Semántica de la lógica de enunciados: valor de verdad, tablas de verdad, equivalencia y
// clasificación (tautología, antinomia, contingente). Es la base de la corrección por
// significado: dos respuestas equivalentes son la misma respuesta.

/** @typedef {import('./formula.js').Formula} Formula */
/** @typedef {Record<string, boolean>} Interpretation */

/** Más átomos que esto haría la tabla demasiado grande para el navegador. */
export const MAX_ATOMS = 16;

/**
 * Átomos de una o varias fórmulas, sin repetir y en orden alfabético.
 * @param {...Formula} formulas
 * @returns {string[]}
 */
export function atoms(...formulas) {
	const found = new Set();
	/** @param {Formula} node */
	const visit = (node) => {
		if (node.type === 'atom') found.add(node.name);
		else if (node.type === 'not') visit(node.arg);
		else {
			visit(node.left);
			visit(node.right);
		}
	};
	formulas.forEach(visit);
	return [...found].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
}

/**
 * Valor de verdad de una fórmula en una interpretación.
 * @param {Formula} formula
 * @param {Interpretation} interpretation
 * @returns {boolean}
 */
export function evaluate(formula, interpretation) {
	switch (formula.type) {
		case 'atom': {
			const value = interpretation[formula.name];
			if (typeof value !== 'boolean') throw new Error(`Falta el valor del átomo ${formula.name}.`);
			return value;
		}
		case 'not':
			return !evaluate(formula.arg, interpretation);
		case 'and':
			return evaluate(formula.left, interpretation) && evaluate(formula.right, interpretation);
		case 'or':
			return evaluate(formula.left, interpretation) || evaluate(formula.right, interpretation);
		case 'imp':
			return !evaluate(formula.left, interpretation) || evaluate(formula.right, interpretation);
		case 'iff':
			return evaluate(formula.left, interpretation) === evaluate(formula.right, interpretation);
	}
}

/**
 * Todas las interpretaciones de unos átomos, en el orden habitual de las tablas de verdad:
 * la primera fila es todo cierto (V) y la última todo falso (F).
 * @param {string[]} names
 * @returns {Generator<Interpretation>}
 */
export function* interpretations(names) {
	if (names.length > MAX_ATOMS) {
		throw new Error(`Demasiados átomos (${names.length}); el máximo es ${MAX_ATOMS}.`);
	}
	const rows = 2 ** names.length;
	for (let row = 0; row < rows; row++) {
		/** @type {Interpretation} */
		const interpretation = {};
		names.forEach((name, column) => {
			const bit = (row >> (names.length - 1 - column)) & 1;
			interpretation[name] = bit === 0;
		});
		yield interpretation;
	}
}

/**
 * Subfórmulas en el orden en que se calculan en una tabla de verdad: de dentro afuera, sin
 * repetir y sin los átomos. La última es la fórmula entera.
 * @param {Formula} formula
 * @returns {Formula[]}
 */
export function subformulas(formula) {
	/** @type {Formula[]} */
	const list = [];
	const seen = new Set();
	/** @param {Formula} node */
	const visit = (node) => {
		if (node.type === 'atom') return;
		if (node.type === 'not') visit(node.arg);
		else {
			visit(node.left);
			visit(node.right);
		}
		const key = JSON.stringify(node);
		if (!seen.has(key)) {
			seen.add(key);
			list.push(node);
		}
	};
	visit(formula);
	return list;
}

/**
 * Tabla de verdad: una fila por interpretación, con el valor de cada columna.
 * @param {Formula} formula
 * @param {{ atoms?: string[] }} [options] `atoms`: átomos y su orden (por defecto, los de la fórmula).
 */
export function truthTable(formula, options = {}) {
	const names = options.atoms ?? atoms(formula);
	const columns = subformulas(formula);
	const rows = [...interpretations(names)].map((interpretation) => ({
		interpretation,
		values: columns.map((column) => evaluate(column, interpretation)),
		value: evaluate(formula, interpretation),
	}));
	return { atoms: names, columns, rows };
}

/**
 * Tautología (siempre cierta), antinomia (siempre falsa) o contingente.
 * @param {Formula} formula
 * @returns {'tautologia' | 'antinomia' | 'contingente'}
 */
export function classify(formula) {
	let someTrue = false;
	let someFalse = false;
	for (const interpretation of interpretations(atoms(formula))) {
		if (evaluate(formula, interpretation)) someTrue = true;
		else someFalse = true;
		if (someTrue && someFalse) return 'contingente';
	}
	return someTrue ? 'tautologia' : 'antinomia';
}

/**
 * Primera interpretación en la que las dos fórmulas toman valores distintos, o `null` si son
 * equivalentes. Sirve para explicar al alumno por qué su respuesta no vale.
 * @param {Formula} a
 * @param {Formula} b
 * @returns {Interpretation | null}
 */
export function difference(a, b) {
	for (const interpretation of interpretations(atoms(a, b))) {
		if (evaluate(a, interpretation) !== evaluate(b, interpretation)) return interpretation;
	}
	return null;
}

/**
 * Si dos fórmulas son lógicamente equivalentes (mismo valor en todas las interpretaciones).
 * @param {Formula} a
 * @param {Formula} b
 */
export function equivalent(a, b) {
	return difference(a, b) === null;
}

/**
 * Contraejemplo de un razonamiento: interpretación con todas las premisas ciertas y la
 * conclusión falsa, o `null` si el razonamiento es válido.
 * @param {Formula[]} premises
 * @param {Formula} conclusion
 * @returns {Interpretation | null}
 */
export function counterexample(premises, conclusion) {
	for (const interpretation of interpretations(atoms(...premises, conclusion))) {
		if (premises.every((premise) => evaluate(premise, interpretation)) && !evaluate(conclusion, interpretation)) {
			return interpretation;
		}
	}
	return null;
}
