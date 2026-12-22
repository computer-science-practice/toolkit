// @ts-check
// Conceptos de la asignatura (/<asignatura>/conceptos.json), para el buscador del encabezado: el
// nombre y los alias de cada ficha, en los dos idiomas. La portada junta los de todas.
import { getCollection } from 'astro:content';
import subject from 'virtual:csp/subject';

export const prerender = true;

export async function GET() {
	const concepts = (await getCollection('conceptos'))
		.map(({ id, data }) => ({ id, nombre: data.nombre, ...(data.alias && { alias: data.alias }) }))
		.sort((a, b) => a.id.localeCompare(b.id));
	/** @type {import('../concepts/search.js').ConceptIndex} */
	const index = { slug: subject.slug, name: subject.name, concepts };
	return new Response(JSON.stringify(index), {
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});
}
