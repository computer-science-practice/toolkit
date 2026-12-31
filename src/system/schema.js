// @ts-check
// Tipos de ejercicio de los sistemas operativos (opción `system` de `defineSubject`), además de los de `digital` y del de
// poner en orden. En `src/content.config.ts`:
//
//   import { systemExercises } from '@computer-science-practice/toolkit/system';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(systemExercises) }),
import { z } from 'astro/zod';
import { orderExercise as stepsExercise } from '../architecture/schema.js';
import { codeGapsExercise, numberExercise, tableExercise } from '../digital/schema.js';
import { valuesExercise } from '../ai/values.js';
import { exerciseFields, text } from '../exercises/schema.js';

const disk = z.record(z.string(), z.string());

/** Escribir una orden, o un guion entero (`guion` y `pruebas`). Se ejecuta y se compara con la solución: ver `order.js`. */
export const commandExercise = z
	.object({
		tipo: z.literal('orden'),
		...exerciseFields,
		archivos: disk.default({}),
		otros: z.array(disk).default([]),
		carpeta: z.string().optional(),
		entrada: z.string().optional(),
		guion: z.string().optional(),
		pruebas: z.array(z.string()).optional(),
		/** De dónde se parte, si no es de cero. */
		inicio: z.string().default(''),
		solucion: z.string().min(1),
		enorden: z.boolean().default(true),
		con: z.array(z.string()).optional(),
		sin: z.array(z.string()).optional(),
	})
	.strict()
	.refine((e) => !e.guion === !e.pruebas?.length, 'Un guion necesita `guion` y `pruebas`.');

/** "¿Qué muestra?": escribir lo que sale en la pantalla. Lo que se ejecuta va en el enunciado o en la figura. */
export const outputTextExercise = z
	.object({ tipo: z.literal('muestra'), ...exerciseFields, salida: z.union([z.string().min(1), text]) })
	.strict();

export const systemExercises = [commandExercise, outputTextExercise, numberExercise, valuesExercise, tableExercise, codeGapsExercise, stepsExercise];
