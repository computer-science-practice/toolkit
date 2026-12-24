// @ts-check
// Cómo se escriben las figuras de una asignatura de empresa (un YAML por figura, como los diagramas de UML
// y las figuras de redes). Los textos van en los dos idiomas, "español|inglés"; sin barra, valen para los
// dos. Todas llevan una `descripcion`, que es lo que oye quien no ve el dibujo: tiene que contar lo mismo
// que enseña.
import { z } from 'astro/zod';

// `tipo: lienzo`: el lienzo del modelo de negocio, o el Lean Canvas con `variante: lean`. Los bloques se
// nombran con su clave: socios, actividades, recursos, propuesta, relaciones, canales, segmentos, costes
// e ingresos; en el Lean Canvas, problema, solucion, metricas, propuesta, ventaja, canales, segmentos,
// costes e ingresos. Los que no se nombran quedan vacíos.
//
//   tipo: lienzo
//   descripcion: …
//   bloques:
//     propuesta: [Llena los huecos de la agenda|Fills the empty slots]
//     segmentos: [Clínicas de 2 a 5 profesionales|Clinics of 2 to 5 professionals]
//   resaltados: [propuesta]          ← con el color de acento
//   pregunta: canales                ← un "?" grande en lugar de notas
//   ancho: 560                       ← 620 si no se dice
const canvasSchema = z.strictObject({
	tipo: z.literal('lienzo'),
	variante: z.literal('lean').optional(),
	descripcion: z.string(),
	bloques: z.record(z.string(), z.array(z.string())).optional(),
	resaltados: z.array(z.string()).optional(),
	pregunta: z.string().optional(),
	ancho: z.number().min(400).optional(),
});

// `tipo: embudo`: una barra por etapa, de arriba abajo, con su valor y el porcentaje que pasa a la
// siguiente. `cifra`, si se quiere escribir el valor de otra forma ("1,2 M€"); `pregunta`, el número de
// la etapa (desde 0) que lleva "?"; `porcentajes: false`, sin porcentajes. Con `variante: mercado`,
// tres etapas (mercado total, alcanzable y objetivo) en círculos, uno dentro de otro.
//
//   tipo: embudo
//   descripcion: …
//   etapas:
//     - { texto: Visitas|Visits, valor: 6000 }
//     - { texto: Registros|Sign-ups, valor: 300 }
//     - { texto: Clientes|Customers, valor: 45 }
//   pregunta: 2
//   ancho: 560                       ← 560 si no se dice
const funnelSchema = z.strictObject({
	tipo: z.literal('embudo'),
	variante: z.literal('mercado').optional(),
	descripcion: z.string(),
	etapas: z.array(z.strictObject({ texto: z.string(), valor: z.number().positive(), cifra: z.string().optional() })).min(2),
	pregunta: z.number().int().min(0).optional(),
	porcentajes: z.boolean().optional(),
	ancho: z.number().min(300).optional(),
});

export const businessFigureSchema = z.union([canvasSchema, funnelSchema]);
