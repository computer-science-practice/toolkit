// @ts-check
// Página de resultados del buscador de conceptos (ConceptResults.astro): lee lo buscado de la
// dirección (?q=…) y pinta todos los resultados. La caja del encabezado queda vacía, lista para otra
// búsqueda: lo buscado está en el título.
import { search } from '../concepts/search.js';
import { loadIndex, resultLink } from './concept-index.js';

class ConceptResults extends HTMLElement {
	connectedCallback() {
		const lang = /** @type {'es' | 'en'} */ (this.dataset.lang === 'en' ? 'en' : 'es');
		/** @type {Record<string, string>} */
		const texts = JSON.parse(this.dataset.texts ?? '{}');
		const heading = /** @type {HTMLElement} */ (this.querySelector('.csp-results-heading'));
		const summary = /** @type {HTMLElement} */ (this.querySelector('.csp-results-summary'));
		const list = /** @type {HTMLUListElement} */ (this.querySelector('.csp-results-list'));
		const query = (new URLSearchParams(location.search).get('q') ?? '').trim();

		if (!query) return;

		heading.textContent = texts.heading.replace('{query}', query);
		heading.hidden = false;
		document.title = `${heading.textContent} | ${document.title}`;
		summary.textContent = texts.loading;

		loadIndex(this.dataset.source ?? '', lang)
			.then(({ prepared, subjectNames }) => {
				const results = search(prepared, query, lang, Infinity);
				summary.textContent =
					results.length === 0
						? texts.noneFor.replace('{query}', query)
						: results.length === 1
							? texts.one
							: texts.many.replace('{count}', String(results.length));
				const showSubject = this.dataset.showSubject !== undefined;
				list.replaceChildren(
					...results.map((result) => {
						const item = document.createElement('li');
						item.append(resultLink(result, lang, showSubject ? subjectNames.get(result.subject) : undefined));
						return item;
					}),
				);
			})
			.catch(() => {
				summary.textContent = texts.error;
			});
	}
}

customElements.define('csp-concept-results', ConceptResults);
