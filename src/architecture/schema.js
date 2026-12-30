// @ts-check
// Tipos de ejercicio de la opción `architecture` de `defineSubject`. En `src/content.config.ts`:
//
//   import { architectureExercises } from '@computer-science-practice/toolkit/architecture';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(architectureExercises) }),
//
// Sirven para cualquier asignatura; los de justificar son los de escribir (`tipo: redactar`), con `corrige: razonamiento` (ver `writing/schema.js`).
import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/schema.js';
import { writingExercise } from '../writing/schema.js';

/** Llevar cada elemento a su grupo. Se ven en el orden en que se escriben, así que no van seguidos los del mismo grupo. */
export const classifyExercise = z
	.object({
		tipo: z.literal('clasificar'),
		...exerciseFields,
		grupos: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), nombre: text }).strict()).min(2).max(4),
		elementos: z.array(z.object({ texto: text, grupo: z.string(), porque: text }).strict()).min(3).max(8),
	})
	.strict()
	.superRefine((e, context) => {
		const ids = e.grupos.map((g) => g.id);
		const issue = (/** @type {string} */ message) => context.addIssue({ code: 'custom', message });
		if (new Set(ids).size !== ids.length) issue('Hay dos grupos con el mismo id.');
		for (const item of e.elementos) if (!ids.includes(item.grupo)) issue(`"${item.texto.es}" va a un grupo que no existe: ${item.grupo}.`);
		if (new Set(e.elementos.map((item) => item.grupo)).size < 2) issue('Todos los elementos son del mismo grupo.');
	});

/** Poner unos pasos en orden. Se escriben en el orden correcto y se enseñan barajados (ver `order.js`). */
export const orderExercise = z
	.object({ tipo: z.literal('ordenar'), ...exerciseFields, pasos: z.array(text).min(3).max(8) })
	.strict()
	.refine((e) => new Set(e.pasos.map((p) => p.es)).size === e.pasos.length, 'Hay dos pasos iguales.');

export const architectureExercises = [classifyExercise, orderExercise, writingExercise];
export { architectureFigureSchema } from './figures/schema.js';
