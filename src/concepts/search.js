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

/** Cuántos resultados se enseñan como mucho en la lista de debajo de la caja. */
export const MAX_RESULTS = 30;

/** Página de resultados, dentro de cada asignatura y en la portada: /buscar/?q=… y /en/buscar/?q=… */
export const SEARCH_PAGE = 'buscar';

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

/**
 * Terminaciones que se quitan para llegar a la raíz, de la más larga a la más corta. En español, el
 * plural se quita antes, aparte.
 */
const SUFFIXES = {
	es: [
		'amiento', 'imiento', 'acion', 'icion', 'mente', 'adora', 'iendo', 'cion', 'ador', 'able', 'ible', 'ando',
		'ado', 'ada', 'ido', 'ida', 'ar', 'er', 'ir', 'a', 'e', 'o',
	],
	en: [
		'ications', 'ication', 'ations', 'ation', 'ating', 'ings', 'ions', 'ness', 'ment', 'ying', 'ates', 'ated',
		'ing', 'ion', 'ers', 'ies', 'ied', 'ate', 'ed', 'er', 'es', 'e', 's',
	],
};

/** En inglés, terminaciones que dejan una "y": "multiplication" y "multiplying" quedan en "multiply". */
const TO_Y = new Set(['ications', 'ication', 'ying', 'ies', 'ied']);

/** Palabras vacías: no cuentan al comparar por la raíz. */
const STOP_WORDS = {
	es: new Set(['de', 'del', 'la', 'las', 'el', 'los', 'lo', 'un', 'una', 'unos', 'unas', 'y', 'o', 'e', 'u', 'en', 'a', 'al', 'con', 'por', 'para', 'que', 'se', 'su', 'sus', 'sin']),
	en: new Set(['the', 'a', 'an', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'with', 'by', 'its', 'without']),
};

/** Una raíz más corta no se recorta: "suma" se queda en "sum", pero "sol" no pierde nada. */
const MIN_STEM = 3;

/**
 * Raíz de una palabra ya normalizada: le quita la terminación más larga que deje al menos tres
 * letras.
 * - En español, primero el plural ("-es" o "-s"), y una "z" final pasa a "c" ("matrices" y "matriz"
 *   quedan en "matric").
 * - En inglés, algunas dejan una "y" ("multiplying" y "multiplication" quedan en "multiply").
 * @param {string} word
 * @param {'es' | 'en'} lang
 */
export function stem(word, lang) {
	const cut = (/** @type {string} */ ending) => word.endsWith(ending) && word.length - ending.length >= MIN_STEM;
	if (lang === 'es') {
		const plural = ['es', 's'].find(cut);
		if (plural) word = word.slice(0, -plural.length);
	}
	const suffix = SUFFIXES[lang].find(cut);
	if (suffix) word = word.slice(0, -suffix.length) + (lang === 'en' && TO_Y.has(suffix) ? 'y' : '');
	if (lang === 'es') word = word.replace(/z$/, 'c');
	return word;
}

/**
 * Las palabras de un texto ya normalizado, con su raíz, sin las palabras vacías (salvo que solo
 * haya de esas).
 * @param {string} text
 * @param {'es' | 'en'} lang
 */
function words(text, lang) {
	const all = text.split(' ').filter(Boolean);
	const full = all.filter((word) => !STOP_WORDS[lang].has(word));
	return (full.length > 0 ? full : all).map((word) => ({ word, stem: stem(word, lang) }));
}

/**
 * Si todas las palabras de lo escrito están en el texto: con la misma raíz o, la última (que
 * puede estar a medio escribir), al principio de una de sus palabras. La raíz tiene que ser la
 * misma, no solo empezar igual: "multiplicar" no encuentra "multiplicidad".
 * @param {{ word: string; stem: string }[]} query
 * @param {{ word: string; stem: string }[]} text
 */
function sameRoots(query, text) {
	return query.every(
		(wanted, i) => text.some(({ word, stem }) => stem === wanted.stem || (i === query.length - 1 && word.startsWith(wanted.word))),
	);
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
				return { original, normalized, words: words(normalized, lang) };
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
 * @param {number} [limit] Cuántos como mucho; en la página de resultados, todos.
 * @returns {SearchResult[]}
 */
export function search(prepared, query, lang, limit = MAX_RESULTS) {
	const wanted = normalize(query);
	if (wanted === '') return [];
	const wantedWords = words(wanted, lang);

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
					: sameRoots(wantedWords, text.words)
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
		.slice(0, limit)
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

/**
 * Dirección de la página de resultados.
 * @param {string} base Dirección de la asignatura sin la barra final (`/algebra`), o vacía en la portada.
 * @param {'es' | 'en'} lang
 * @param {string} [query]
 */
export function searchPagePath(base, lang, query) {
	const path = `${base}${lang === 'en' ? '/en' : ''}/${SEARCH_PAGE}/`;
	return query ? `${path}?q=${encodeURIComponent(query)}` : path;
}
