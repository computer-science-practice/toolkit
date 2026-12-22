// @ts-check
// Buscador de conceptos: compara lo que se escribe con el nombre y los alias de cada ficha, en un
// idioma. No depende del navegador: lo usan la caja del encabezado y las pruebas.
//
// - Sin tildes ni mayúsculas, y por trozos: "multip" encuentra "Multiplicación de matrices".
// - Primero salen las fichas que contienen lo escrito tal cual; después, las que solo coinciden por
//   la raíz de las palabras ("multiplicar" encuentra "Multiplicación"; "matrices", "Matriz").

/**
 * Una ficha en el índice que publica cada asignatura (`conceptos.json`).
 * @typedef {object} IndexedConcept
 * @property {string} id
 * @property {{ es: string; en: string }} nombre
 * @property {{ es: string[]; en: string[] }} [alias]
 */

/**
 * El índice de una asignatura.
 * @typedef {object} ConceptIndex
 * @property {string} slug
 * @property {{ es: string; en: string }} name
 * @property {IndexedConcept[]} concepts
 */

/**
 * Un resultado: la ficha, su asignatura y, si coincidió por un alias y no por el nombre, ese alias.
 * @typedef {object} SearchResult
 * @property {string} subject Slug de la asignatura.
 * @property {string} id
 * @property {string} name
 * @property {string} [alias]
 */

/** Cuántos resultados se enseñan como mucho. */
export const MAX_RESULTS = 30;

/**
 * Minúsculas, sin tildes ni diéresis (la ñ se queda) y sin signos: solo letras, números y espacios.
 * @param {string} text
 */
export function normalize(text) {
	return text
		.toLowerCase()
		.replace(/ñ/g, '\u0000')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/\u0000/g, 'ñ')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();
}

/** Terminaciones que se quitan para llegar a la raíz, de la más larga a la más corta. */
const SUFFIXES = {
	es: [
		'aciones', 'iciones', 'amientos', 'imientos', 'ciones', 'adoras', 'adores', 'idades', 'amiento', 'imiento',
		'acion', 'icion', 'mente', 'adora', 'ables', 'ibles', 'ancia', 'encia', 'iendo', 'cion', 'ador', 'able',
		'ible', 'idad', 'ando', 'ados', 'adas', 'idos', 'idas', 'ivos', 'ivas', 'ado', 'ada', 'ido', 'ida', 'ivo',
		'iva', 'ar', 'er', 'ir', 'es', 'os', 'as', 'a', 'e', 'o', 's',
	],
	en: [
		'ations', 'ation', 'ings', 'ions', 'ness', 'ment', 'ing', 'ion', 'ers', 'ies', 'ied', 'ly', 'ed', 'er',
		'es', 'y', 'e', 's',
	],
};

/** Palabras vacías: no cuentan al comparar por la raíz. */
const STOP_WORDS = {
	es: new Set(['de', 'del', 'la', 'las', 'el', 'los', 'lo', 'un', 'una', 'unos', 'unas', 'y', 'o', 'e', 'u', 'en', 'a', 'al', 'con', 'por', 'para', 'que', 'se', 'su', 'sus', 'sin']),
	en: new Set(['the', 'a', 'an', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'with', 'by', 'its', 'without']),
};

/** Una raíz más corta no se recorta: "suma" se queda en "sum", pero "sol" no pierde nada. */
const MIN_STEM = 3;

/**
 * Raíz de una palabra ya normalizada: le quita la terminación más larga que deje al menos tres
 * letras. En español, "-ces" vuelve a "-z" ("matrices", "matriz").
 * @param {string} word
 * @param {'es' | 'en'} lang
 */
export function stem(word, lang) {
	if (lang === 'es' && word.endsWith('ces') && word.length - 3 >= MIN_STEM) word = `${word.slice(0, -3)}z`;
	for (const suffix of SUFFIXES[lang]) {
		if (word.endsWith(suffix) && word.length - suffix.length >= MIN_STEM) return word.slice(0, -suffix.length);
	}
	return word;
}

/**
 * Raíces de las palabras de un texto ya normalizado, sin las palabras vacías (salvo que solo haya
 * de esas).
 * @param {string} text
 * @param {'es' | 'en'} lang
 */
function stems(text, lang) {
	const words = text.split(' ').filter(Boolean);
	const full = words.filter((word) => !STOP_WORDS[lang].has(word));
	return (full.length > 0 ? full : words).map((word) => stem(word, lang));
}

/**
 * Si una raíz de lo escrito encaja con una de la ficha: la de lo escrito empieza la de la ficha
 * (se está escribiendo), o al revés si la de la ficha tiene al menos cuatro letras ("multiply"
 * encuentra "multiplicación" aunque su raíz sea más corta).
 * @param {string} query
 * @param {string} word
 */
function stemMatches(query, word) {
	return word.startsWith(query) || (word.length >= 4 && query.startsWith(word));
}

/**
 * Cómo de bien encaja lo escrito, tal cual, en un texto: 0 si el texto empieza así, 1 si empieza así
 * una de sus palabras, 2 si está en medio de una palabra; null si no está.
 * @param {string} text Normalizado.
 * @param {string} query Normalizado.
 */
function literalRank(text, query) {
	const at = text.indexOf(query);
	if (at === -1) return null;
	if (at === 0) return 0;
	if (` ${text}`.includes(` ${query}`)) return 1;
	return 2;
}

/**
 * Prepara un índice para buscar: normaliza una vez cada nombre y alias.
 * @param {ConceptIndex[]} indexes
 * @param {'es' | 'en'} lang
 */
export function prepare(indexes, lang) {
	return indexes.flatMap(({ slug, concepts }) =>
		concepts.map(({ id, nombre, alias }) => {
			const texts = [nombre[lang], ...(alias?.[lang] ?? [])].map((original) => {
				const normalized = normalize(original);
				return { original, normalized, stems: stems(normalized, lang) };
			});
			return { subject: slug, id, name: nombre[lang], texts };
		}),
	);
}

/**
 * Busca lo escrito en un índice ya preparado. Orden: primero lo que contiene lo escrito tal cual
 * (en el nombre antes que en un alias, y al principio antes que en medio); después, lo que solo
 * coincide por la raíz; dentro de cada grupo, por orden alfabético.
 * @param {ReturnType<typeof prepare>} prepared
 * @param {string} query
 * @param {'es' | 'en'} lang
 * @returns {SearchResult[]}
 */
export function search(prepared, query, lang) {
	const wanted = normalize(query);
	if (wanted === '') return [];
	const wantedStems = stems(wanted, lang);

	/** @type {{ result: SearchResult; rank: number }[]} */
	const found = [];
	for (const concept of prepared) {
		let best = null;
		let bestText = 0;
		concept.texts.forEach((text, i) => {
			const literal = literalRank(text.normalized, wanted);
			// Nombre: 0-2; alias: 3-5; solo por la raíz: 6 (nombre) o 7 (alias).
			const rank =
				literal !== null
					? literal + (i === 0 ? 0 : 3)
					: wantedStems.every((query) => text.stems.some((word) => stemMatches(query, word)))
						? i === 0
							? 6
							: 7
						: null;
			if (rank !== null && (best === null || rank < best)) {
				best = rank;
				bestText = i;
			}
		});
		if (best === null) continue;
		/** @type {SearchResult} */
		const result = { subject: concept.subject, id: concept.id, name: concept.name };
		if (bestText > 0) result.alias = concept.texts[bestText].original;
		found.push({ result, rank: best });
	}

	return found
		.sort((a, b) => a.rank - b.rank || a.result.name.localeCompare(b.result.name, lang))
		.slice(0, MAX_RESULTS)
		.map(({ result }) => result);
}

/**
 * Dirección de la página de una ficha, desde la raíz de la web.
 * @param {string} subject
 * @param {string} id
 * @param {'es' | 'en'} lang
 */
export function conceptPath(subject, id, lang) {
	return `/${subject}${lang === 'en' ? '/en' : ''}/conceptos/${id}/`;
}
