// @ts-check
// Tipos de ejercicio de la opción `hci` de `defineSubject`. En `src/content.config.ts`:
//
//   import { hciExercises } from '@computer-science-practice/toolkit/hci';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(hciExercises) }),
//
// Son los de clasificar, ordenar y justificar de `architecture`, y "encontrar los fallos" de una pantalla dibujada.
import { z } from 'astro/zod';
import { architectureExercises } from '../architecture/schema.js';
import { exerciseFields, text } from '../exercises/schema.js';
import { screenSchema } from './figures/schema.js';

/** Los `id` de las partes de una pantalla, también los de dentro de filas y tarjetas. @param {any[]} parts @returns {string[]} */
export const partIds = (parts) => parts.flatMap((p) => [...(p.id ? [p.id] : []), ...partIds(p.partes ?? [])]);

/**
 * Señalar los elementos con problema y decir cuál es. Todos los elementos de la pantalla que llevan `id` se pueden señalar, así que
 * todos están en `elementos`: con `problema`, si tienen uno; sin él, si están bien. Siempre se dice cuántos fallos hay.
 */
export const faultsExercise = z
	.object({
		tipo: z.literal('encontrar-fallos'),
		...exerciseFields,
		pantalla: screenSchema,
		problemas: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), texto: text }).strict()).min(2).max(6),
		elementos: z.array(z.object({ id: z.string(), problema: z.string().optional(), porque: text }).strict()).min(3).max(10),
	})
	.strict()
	.superRefine((e, context) => {
		const issue = (/** @type {string} */ message) => context.addIssue({ code: 'custom', message });
		const drawn = partIds(e.pantalla.partes);
		const listed = e.elementos.map((item) => item.id);
		if (new Set(drawn).size !== drawn.length) issue('Hay dos partes de la pantalla con el mismo id.');
		if ([...drawn].sort().join() !== [...listed].sort().join()) issue(`Las partes con id (${drawn.join(', ')}) y los elementos (${listed.join(', ')}) no son los mismos.`);
		const problems = e.problemas.map((p) => p.id);
		if (new Set(problems).size !== problems.length) issue('Hay dos problemas con el mismo id.');
		for (const item of e.elementos) if (item.problema !== undefined && !problems.includes(item.problema)) issue(`"${item.id}" tiene un problema que no existe: ${item.problema}.`);
		const faulty = e.elementos.filter((item) => item.problema).length;
		if (!faulty || faulty === e.elementos.length) issue('Tiene que haber elementos con fallo y elementos bien.');
	});

export const hciExercises = [...architectureExercises, faultsExercise];
export { hciFigureSchema } from './figures/schema.js';
