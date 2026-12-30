// @ts-check
// Ejercicio de escribir un texto (`tipo: redactar`), que la web no corrige: se escribe, se revisa con una lista de
// criterios y se copia, junto con el encargo, para que lo corrija una IA. Se activa con `writing: true` en
// `defineSubject`, y en `src/content.config.ts`:
//
//   import { writingExercise } from '@computer-science-practice/toolkit/writing';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema([writingExercise]) }),
//
// El encargo es el enunciado; el comentario del ejemplo, la explicación. El texto de partida y el ejemplo van solo en el
// idioma en que se escribe (`idioma`), que es el mismo en las dos versiones de la web.
import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/schema.js';

export const writingExercise = z
	.object({
		...exerciseFields,
		tipo: z.literal('redactar'),
		/** Idioma del texto que se escribe; `web`, el de la página, y entonces la partida y el ejemplo van en los dos. */
		idioma: z.enum(['es', 'en', 'web']).default('es'),
		/** Qué se corrige: cómo está escrito, o las razones que se dan (elegir una solución y defenderla). */
		corrige: z.enum(['texto', 'razonamiento']).default('texto'),
		/** Texto del que se parte (un borrador, unas notas), si lo hay. */
		partida: z.union([z.string().min(1), text]).optional(),
		/** Cuántas palabras se piden. */
		extension: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }).strict().refine(({ min, max }) => min < max, 'min tiene que ser menor que max'),
		/** Qué se mira al corregir: es la lista para revisarse y lo que se pide a la IA. */
		criterios: z.array(text).min(3).max(7),
		/** Una respuesta posible. */
		ejemplo: z.union([z.string().min(1), text]),
	})
	.strict()
	.refine((e) => [e.partida, e.ejemplo].every((value) => value === undefined || (typeof value === 'object') === (e.idioma === 'web')), 'Con `idioma: web`, la partida y el ejemplo van en los dos idiomas; si no, en uno.');
