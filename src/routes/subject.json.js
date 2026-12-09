// @ts-check
// Ficha pública de la asignatura (/<asignatura>/subject.json). La portada la lee al compilar.
import subject from 'virtual:csp/subject';

export const prerender = true;

export function GET() {
	const manifest = {
		slug: subject.slug,
		name: subject.name,
		description: subject.description,
		// Ruta del logo desde la dirección de la asignatura, si tiene.
		...(subject.icon && { icon: subject.icon }),
	};
	return new Response(JSON.stringify(manifest, null, 2), {
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});
}
