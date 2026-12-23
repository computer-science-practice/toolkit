// @ts-check
// Cómo se escriben las figuras de redes (un YAML por figura, como los diagramas de UML). Los textos van
// en los dos idiomas, "español|inglés"; sin barra, valen para los dos. Todas llevan una `descripcion`,
// que es lo que oye quien no ve el dibujo: tiene que contar lo mismo que enseña.
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);

// `tipo: red`: equipos en una cuadrícula ([columna, fila], admite medios) y enlaces entre ellos.
//
//   tipo: red
//   descripcion: El portátil se une por Wi-Fi al router de casa, y este a Internet.|…
//   equipos:
//     portatil: { tipo: portatil, nombre: Portátil|Laptop, en: [0, 0], nota: 192.168.1.20 }
//     router: { tipo: router, nombre: Router de casa|Home router, en: [1, 0] }
//     internet: { tipo: nube, nombre: Internet, en: [2, 0] }
//   enlaces:
//     - { de: portatil, a: router, texto: Wi-Fi, inalambrico: true }
//     - { de: router, a: internet, texto: 600 Mbit/s, extremos: [203.0.113.5, ''] }
//   zonas:
//     - { nombre: Red de casa|Home network, equipos: [portatil, router] }
const networkSchema = z.strictObject({
	tipo: z.literal('red'),
	descripcion: z.string(),
	equipos: z.record(z.string(), z.strictObject({ tipo: z.enum(['ordenador', 'portatil', 'movil', 'servidor', 'router', 'switch', 'punto-de-acceso', 'nube']), nombre: z.string(), en: place, nota: z.string().optional() })),
	// `texto`, en el centro (con \n, en varias líneas); `extremos`, junto a `de` y junto a `a`.
	enlaces: z.array(z.strictObject({ de: z.string(), a: z.string(), texto: z.string().optional(), extremos: z.tuple([z.string(), z.string()]).optional(), inalambrico: z.boolean().optional() })).optional(),
	zonas: z.array(z.strictObject({ nombre: z.string(), equipos: z.array(z.string()) })).optional(),
});

// `tipo: mensajes`: una línea por equipo, el tiempo hacia abajo (en cualquier unidad; `escala`, en
// píxeles por unidad, 40 si no se dice; `separacion` entre equipos, 220).
//
//   tipo: mensajes
//   descripcion: …
//   equipos: { cliente: Cliente|Client, servidor: Servidor|Server }
//   mensajes:
//     - { de: cliente, a: servidor, sale: 0, llega: 1, texto: SYN }
//     - { de: servidor, a: cliente, sale: 1, llega: 2, texto: SYN-ACK, perdido: true }
//   intervalos:
//     - { equipo: cliente, desde: 0, hasta: 2, texto: RTT }        ← `lado: derecha`; a la izquierda si no
//   marcas:
//     - { equipo: servidor, en: 1.5, texto: Procesa|Processes }    ← `lado: izquierda`; a la derecha si no
const messagesSchema = z.strictObject({
	tipo: z.literal('mensajes'),
	descripcion: z.string(),
	equipos: z.record(z.string(), z.string()),
	escala: z.number().positive().optional(),
	separacion: z.number().positive().optional(),
	mensajes: z.array(z.strictObject({ de: z.string(), a: z.string(), sale: z.number(), llega: z.number(), texto: z.string().optional(), perdido: z.boolean().optional() })).optional(),
	intervalos: z.array(z.strictObject({ equipo: z.string(), desde: z.number(), hasta: z.number(), texto: z.string(), lado: z.enum(['izquierda', 'derecha']).optional() })).optional(),
	marcas: z.array(z.strictObject({ equipo: z.string(), en: z.number(), texto: z.string(), lado: z.enum(['izquierda', 'derecha']).optional() })).optional(),
});

// `tipo: campos`: filas de cajas de ancho proporcional (`ancho`, en bytes o bits; `escala`, en
// píxeles por unidad, 10 si no se dice). `tono`, de 0 a 3, para distinguir capas o partes.
//
//   tipo: campos
//   descripcion: …
//   escala: 2
//   filas:
//     - titulo: Trama|Frame
//       campos:
//         - { texto: Ethernet, ancho: 14, tono: 3 }
//         - { texto: IP, ancho: 20, tono: 2 }
//     - desde: 14                                                ← alineada con lo de encima
//       marcas: [{ desde: 0, hasta: 20, texto: Cabecera|Header }]
//       campos: [{ texto: …, ancho: 20, debajo: 20 bytes }]
const fieldsSchema = z.strictObject({
	tipo: z.literal('campos'),
	descripcion: z.string(),
	escala: z.number().positive().optional(),
	filas: z.array(
		z.strictObject({
			titulo: z.string().optional(),
			desde: z.number().optional(),
			marcas: z.array(z.strictObject({ desde: z.number(), hasta: z.number(), texto: z.string() })).optional(),
			campos: z.array(z.strictObject({ texto: z.string(), ancho: z.number().positive(), tono: z.number().int().min(0).max(3).optional(), debajo: z.string().optional() })),
		}),
	),
});

export const networkFigureSchema = z.union([networkSchema, messagesSchema, fieldsSchema]);
