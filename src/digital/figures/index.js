// @ts-check
// Figuras de circuitos dibujadas al compilar, por el mismo camino que los diagramas de UML y de redes (`<Diagrama>`, la
// colección `diagramas` y el campo `figura: { diagrama: … }`): circuitos (`circuit.js`), mapas de Karnaugh (`karnaugh.js`),
// cronogramas (`timing.js`) y grafos de estados (`states.js`). Los colores, en `styles/digital.css`.
import { drawCircuit } from './circuit.js';
import { drawKarnaugh } from './karnaugh.js';
import { drawStates } from './states.js';
import { drawTiming } from './timing.js';

const DRAW = /** @type {Record<string, (diagram: any, lang: 'es' | 'en') => { svg: string; text: string; width: number; height: number }>} */ ({ circuito: drawCircuit, karnaugh: drawKarnaugh, cronograma: drawTiming, grafo: drawStates });

export const DIGITAL_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {'es' | 'en'} lang */
export const drawDigitalFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
