// @ts-check
// Ficha pública de la asignatura (/<asignatura>/subject.json). La portada la lee al compilar.
import subject from 'virtual:csp/subject';

export const prerender = true;

export function GET() {
	const manifest = {
		slug: subject.slug,
		name: subject.name,
		description: subject.description,
	};
	return new Response(JSON.stringify(manifest, null, 2), {
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});
}
