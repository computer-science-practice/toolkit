// @ts-check
// Tipos de ejercicio de inteligencia artificial (opción `ai` de `defineSubject`). En `src/content.config.ts`:
//
//   import { aiExercises } from '@computer-science-practice/toolkit/ai';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(aiExercises) }),
//
// `tabla` es la de los circuitos (`digital/schema.js`), para seguir un algoritmo paso a paso.
import { z } from 'astro/zod';
import { tableExercise } from '../digital/schema.js';
import { exerciseFields, text } from '../exercises/schema.js';
import { gameNode } from './figures/schema.js';
import { alphaBeta, minimax } from './game.js';

/** Escribir uno o varios números: un coste, una probabilidad, la salida de una neurona. Un entero, exacto; lo demás, con un 1 % de margen. */
export const valuesExercise = z
	.object({
		tipo: z.literal('calculo'),
		...exerciseFields,
		casillas: z.array(z.object({ nombre: text.optional(), respuesta: z.number(), tolerancia: z.number().positive().max(0.2).default(0.01) }).strict()).min(1).max(8),
	})
	.strict()
	.refine((e) => e.casillas.length === 1 || e.casillas.every((c) => c.nombre), 'Con varias casillas, todas llevan nombre.');

/**
 * Un árbol de juego (ver `game.js`; se escribe como la `raiz` de una figura `arbol`): escribir el valor de cada nodo
 * (`pide: valores`), o marcar las ramas que quita la poda alfa-beta y escribir el valor de la raíz (`pide: podas`). La solución
 * la calcula el programa.
 */
export const gameExercise = z
	.object({ tipo: z.literal('arbol-juego'), ...exerciseFields, arbol: gameNode, pide: z.enum(['valores', 'podas']) })
	.strict()
	.superRefine((e, context) => {
		try {
			minimax(e.arbol);
			if (e.pide === 'podas') alphaBeta(e.arbol);
		} catch (error) {
			context.addIssue({ code: 'custom', message: /** @type {Error} */ (error).message });
		}
	});

export const aiExercises = [tableExercise, valuesExercise, gameExercise];
export { aiFigureSchema } from './figures/schema.js';
