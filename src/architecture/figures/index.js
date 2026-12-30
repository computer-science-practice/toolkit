// @ts-check
// Figuras de arquitectura de software dibujadas al compilar, por el mismo camino que los diagramas de UML (`<Diagrama>`, la colección
// `diagramas` y `figura: { diagrama: … }`). Cómo se escriben, en `schema.js`; los colores, en `styles/architecture.css`.
//
// En los ejercicios caben 560 px de ancho: unas cuatro columnas de piezas sin textos largos entre ellas.
import { drawHexagon } from './hexagon.js';
import { drawMap } from './map.js';
import { drawPipeline, drawVersions } from './release.js';

const DRAW = /** @type {Record<string, (d: any, lang: 'es' | 'en') => { svg: string; text: string; width: number; height: number }>} */ ({ arquitectura: drawMap, hexagono: drawHexagon, 'linea-publicacion': drawPipeline, versiones: drawVersions });

export const ARCHITECTURE_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {'es' | 'en'} lang */
export const drawArchitectureFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
