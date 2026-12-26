// @ts-check
// Figuras de los ejercicios de una asignatura de escribir (la pone la opción `writing` si no hay otra):
//
//   figura: { texto: "Hola, Irene:\n\nTe escribo…", titulo: { es: Correo, en: Email } }
//
// El texto va en un solo idioma, el que se enseña a escribir (español, si no se dice `idioma`).
import { textHtml } from './text.js';

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, { lang, where }) {
	if (typeof figure?.texto !== 'string' || !figure.texto.trim()) throw new Error(`${where}: la figura no es un texto ({ texto: … }).`);
	return textHtml(figure.texto, { title: figure.titulo?.[lang], lang: figure.idioma });
}
