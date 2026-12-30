// @ts-check
// Figuras de los ejercicios de una asignatura de arquitectura: un diagrama (`{ diagrama: … }`), un programa de Java (`{ java: { es, en } }`),
// un bloque de texto (`{ codigo: { es, en } }`: un YAML, un Dockerfile, un registro) o cualquiera de las comunes (`{ grafica: … }`…).
import common from '../../figures/index.js';
import networks from '../../figures/redes/figure.js';

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default (figure, options) => (figure?.diagrama || figure?.java ? networks : common)(figure, options);
