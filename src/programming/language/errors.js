// @ts-check
// Errores y avisos de un programa. Llevan un código y los datos del caso, no el texto: el texto está en
// programming/i18n/, en los dos idiomas, y lo monta `describe`.

/**
 * @typedef {{ line: number; column: number; order?: number }} Position Dónde está algo en el programa, desde 1.
 *   `order`: en un programa de varios archivos, qué lugar ocupa al leer uno con los `.h` que incluye.
 */

export class ProgramError extends Error {
	/**
	 * @param {string} code
	 * @param {Position} position
	 * @param {Record<string, string | number>} [details] Los huecos del texto: `{name}`, `{line}`…
	 */
	constructor(code, position, details = {}) {
		super(`${code} (línea ${position.line}) ${JSON.stringify(details)}`);
		this.code = code;
		this.line = position.line;
		this.column = position.column;
		this.details = details;
	}
}

/** Clave del texto de un error o un aviso. @param {string} code */
export const messageKey = (code) => `programacion.error.${code}`;

/** Clave del nombre de algo que no entra en la asignatura. @param {string} feature */
export const featureKey = (feature) => `programacion.feature.${feature}`;

/**
 * El texto de un error, sin el número de línea.
 * @param {{ code: string; details: Record<string, string | number> }} error
 * @param {(key: string) => string} t Da el texto de una clave en el idioma de la página.
 */
export function describe(error, t) {
	return t(messageKey(error.code)).replace(/\{(\w+)\}/g, (_, name) => {
		const value = error.details[name];
		if (value === undefined) throw new Error(`El texto de "${error.code}" pide "${name}" y el error no lo lleva.`);
		return name === 'feature' ? t(featureKey(String(value))) : String(value);
	});
}

/**
 * La palabra más parecida a otra, para "¿querías decir…?": igual salvo mayúsculas o a un cambio de letra
 * (dos si tiene más de seis). @param {string} word @param {Iterable<string>} candidates
 */
export function closest(word, candidates) {
	let best = null;
	let distance = word.length > 6 ? 3 : word.length > 2 ? 2 : 1;
	for (const candidate of candidates) {
		if (candidate.toLowerCase() === word.toLowerCase()) return candidate;
		const d = editDistance(word, candidate);
		if (d < distance) [best, distance] = [candidate, d];
	}
	return best;
}

/** Cuántos cambios hay de una palabra a otra: poner, quitar o cambiar una letra, o cruzar dos seguidas. @param {string} a @param {string} b */
function editDistance(a, b) {
	const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			row[j] = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
		}
		rows.push(row);
	}
	return rows[a.length][b.length];
}
