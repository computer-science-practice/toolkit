// @ts-check
// Diagramas de UML dibujados al compilar, uno por archivo según el tipo: los de clases y de objetos
// (`classes.js`, que se reparten solos por la cuadrícula con `layout.js` si no llevan sitio), los de
// casos de uso (`usecases.js`), los de actividades y de estados (`activities.js`) y los de secuencia (`sequence.js`). `drawDiagram` elige
// el dibujo por el `tipo` del diagrama; cómo se escriben, en `schema.js`. Los colores están en
// `styles/uml.css`.
export { drawDiagram } from './draw.js';
export { colocar } from './layout.js';
export { diagramSchema } from './schema.js';
export { escape, pick, textWidth } from './text.js';
