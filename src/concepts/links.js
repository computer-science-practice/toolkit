// @ts-check
// Direcciones de las fichas de concepto. Una referencia es `id` (de esta asignatura) o
// `asignatura/id` (de otra).

import { SITE } from '../project.js';

/**
 * @param {string} reference
 * @returns {{ subject: string | null; id: string }}
 */
export function parseReference(reference) {
	const [first, second] = reference.split('/');
	return second === undefined ? { subject: null, id: first } : { subject: first, id: second };
}

/**
 * Dirección de una ficha.
 * @param {string} reference `id` o `asignatura/id`.
 * @param {'es' | 'en'} lang
 * @param {string} subject Asignatura actual (su slug).
 */
export function conceptHref(reference, lang, subject) {
	const { subject: other, id } = parseReference(reference);
	const path = `${lang === 'en' ? '/en' : ''}/conceptos/${id}/`;
	return other && other !== subject ? `${SITE}/${other}${path}` : `/${subject}${path}`;
}
