// @ts-check
// Diagramas de UML dibujados al compilar, uno por archivo según el tipo. De momento, los de clases y
// de objetos: cómo se escriben (`schema.js`), cómo se dibujan (`classes.js`) y cómo se reparten
// solos por la cuadrícula si no llevan sitio (`layout.js`). Los colores están en `styles/uml.css`.
export { drawDiagram } from './classes.js';
export { colocar } from './layout.js';
export { diagramSchema } from './schema.js';
export { escape, pick, textWidth } from './text.js';
