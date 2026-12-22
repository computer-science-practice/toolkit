// @ts-check
// Lo común a la caja del buscador y a la página de resultados: descargar la lista de conceptos
// (una sola vez por página) y pintar cada resultado.
import { conceptPath, prepare } from '../concepts/search.js';

/**
 * @typedef {object} LoadedIndex
 * @property {ReturnType<typeof prepare>} prepared
 * @property {Map<string, string>} subjectNames Nombre de cada asignatura, en el idioma de la página.
 */

/** @type {Map<string, Promise<LoadedIndex>>} */
const loaded = new Map();

/**
 * La lista de conceptos de `source`, preparada para buscar. Si falla, el siguiente intento la vuelve a pedir.
 * @param {string} source
 * @param {'es' | 'en'} lang
 * @returns {Promise<LoadedIndex>}
 */
export function loadIndex(source, lang) {
	const key = `${lang} ${source}`;
	let promise = loaded.get(key);
	if (!promise) {
		promise = fetch(source)
			.then((response) => {
				if (!response.ok) throw new Error(`${source}: ${response.status}`);
				return response.json();
			})
			.then((data) => {
				/** @type {import('../concepts/search.js').ConceptIndex[]} */
				const indexes = Array.isArray(data) ? data : [data];
				return {
					prepared: prepare(indexes, lang),
					subjectNames: new Map(indexes.map(({ slug, name }) => [slug, name[lang]])),
				};
			});
		promise.catch(() => loaded.delete(key));
		loaded.set(key, promise);
	}
	return promise;
}

/**
 * Enlace a la ficha de un resultado: el nombre y, debajo, el alias por el que coincidió y la
 * asignatura, si se piden.
 * @param {import('../concepts/search.js').SearchResult} result
 * @param {'es' | 'en'} lang
 * @param {string | undefined} subjectName
 */
export function resultLink(result, lang, subjectName) {
	const link = document.createElement('a');
	link.href = conceptPath(result.subject, result.id, lang);
	const name = document.createElement('span');
	name.className = 'csp-search-name';
	name.textContent = result.name;
	link.append(name);
	const details = [result.alias, subjectName].filter(Boolean);
	if (details.length > 0) {
		const detail = document.createElement('span');
		detail.className = 'csp-search-detail';
		detail.textContent = details.join(' · ');
		link.append(detail);
	}
	return link;
}
