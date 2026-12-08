// Dónde se explica cada concepto: busca las marcas <Explica concepto="id"> en el contenido.
// La explicación completa de un concepto vive en un solo sitio por idioma.

const EXPLAIN = /<Explica\s+concepto=(["'])([^"']+)\1/g;

/** Identificador del ancla que lleva a la explicación de un concepto. */
export const explanationAnchor = (id) => `concepto-${id}`;

/** Idioma de una entrada de la colección docs a partir de su id (`en/…` es inglés). */
export const entryLang = (entryId) => (entryId === 'en' || entryId.startsWith('en/') ? 'en' : 'es');

/**
 * Recorre las entradas `{ id, body, title }` y devuelve, por idioma, un Map de concepto a la
 * entrada que lo explica. Lanza un error si un concepto se explica en dos sitios del mismo idioma.
 */
export function findExplanations(entries) {
	const found = { es: new Map(), en: new Map() };
	for (const entry of entries) {
		const lang = entryLang(entry.id);
		for (const [, , id] of (entry.body ?? '').matchAll(EXPLAIN)) {
			const previous = found[lang].get(id);
			if (previous) {
				throw new Error(
					`El concepto «${id}» se explica dos veces (${previous.id} y ${entry.id}): ` +
						'la explicación completa va en un solo sitio.',
				);
			}
			found[lang].set(id, entry);
		}
	}
	return found;
}
