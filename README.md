# toolkit

Base compartida de **Computer Science Practice**. Cada asignatura es un repositorio propio
que instala este paquete y lo usa para:

- la configuración común (dirección de la web, idiomas y las secciones comunes: temario,
  conceptos, resumen, ejercicios, práctica rápida, examen final, proyectos y recursos; la lista se puede ampliar);
- el menú lateral con esas secciones: cada una es un grupo plegable, salvo las de una sola
  página (como los conceptos o el examen final), que son un enlace y solo salen si la asignatura tiene esa página; en
  ordenador, un botón del encabezado oculta o muestra el menú entero (la preferencia se recuerda);
- el encabezado y el pie comunes; el encabezado deja un hueco para los controles propios de
  cada asignatura (`headerControls`);
- el buscador de conceptos del encabezado (`ConceptSearch.astro`), que en cada asignatura busca solo
  en sus fichas;
- las fórmulas matemáticas con [KaTeX](https://katex.org) (`$…$`), convertidas en HTML al compilar;
- una calculadora científica en los ejercicios y exámenes, para las asignaturas que la activan
  (`calculator`);
- los programas en pseudocódigo y en C, que se ejecutan en el navegador con un intérprete propio, para
  las asignaturas de programación (`programming`);
- las transiciones comunes (`styles/motion.css`), que respetan "reducir movimiento";
- abrir y cerrar ventanas emergentes con transición (`scripts/dialog.js`): CSS moderno y, en
  navegadores antiguos, [Motion](https://motion.dev) cargado solo cuando hace falta;
- las estadísticas de visitas, sin cookies (`scripts/analytics.js`);
- el despliegue a GitHub Pages.

Aquí solo va lo **común** a todas las asignaturas. Lo propio de una asignatura (por ejemplo,
las fórmulas de Lógica) vive en su repositorio; si dos asignaturas llegan a necesitar lo mismo,
se saca entonces a un paquete compartido.

Cada asignatura tiene libertad de estilo (colores, estilos y distribución), pero estas partes
son fijas.

La portada usa los datos del proyecto (`@computer-science-practice/toolkit/project`), el buscador
de conceptos, las transiciones comunes y el mismo flujo de despliegue.

## Uso en una asignatura

`package.json`:

```json
"dependencies": {
  "@computer-science-practice/toolkit": "github:computer-science-practice/toolkit"
}
```

`astro.config.mjs`:

```js
import { defineSubject } from '@computer-science-practice/toolkit';

export default defineSubject({
  slug: 'logica',
  name: { es: 'Lógica', en: 'Logic' },
  description: { es: 'Descripción corta…', en: 'Short description…' },
  // Opcional: controles propios en el encabezado y en el menú móvil.
  headerControls: './src/components/HeaderControls.astro',
  // Opcional: calculadora científica en los ejercicios y exámenes.
  calculator: true,
  // Opcional: programas en pseudocódigo y en C, con sus figuras y sus tipos de ejercicio.
  programming: true,
});
```

`.github/workflows/deploy.yml`:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    uses: computer-science-practice/toolkit/.github/workflows/deploy.yml@main
    secrets: inherit
```

## Fórmulas matemáticas

En el contenido (`.md` y `.mdx`), las fórmulas se escriben en LaTeX entre dólares: `$\frac{a}{b}$`
dentro del texto y, en un bloque aparte,

```md
$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$
```

Un dólar normal se escribe `\$`. Lo mismo vale en las fichas de concepto (definición, fórmula,
ejemplo y errores, también en la ventanita) y en los textos de los ejercicios.

[KaTeX](https://katex.org) las convierte en HTML al compilar, con MathML para los lectores de
pantalla: el navegador no ejecuta nada, solo carga la hoja de estilos (`styles/math.css`, que va
en todas las asignaturas). Las fórmulas en bloque que no caben se desplazan de lado. Una fórmula
mal escrita detiene la compilación y dice en qué archivo está. Para textos que vienen de datos,
`@computer-science-practice/toolkit/math` exporta `renderMathText`.

## Fichas de concepto

Cada concepto es un archivo `src/content/conceptos/<id>.yaml` de la asignatura, con nombre, tipo
(`definicion`, `ley`, `regla`, `teorema` o `metodo`), definición y, si hace falta, fórmula,
ejemplo, otros nombres, conceptos relacionados y errores frecuentes. La colección se declara en
`src/content.config.ts`:

```ts
import { conceptSchema, conceptsLoader } from '@computer-science-practice/toolkit/concepts';

export const collections = {
  // …
  conceptos: defineCollection({ loader: conceptsLoader(), schema: conceptSchema }),
};
```

Con eso, cada ficha tiene su página (`/conceptos/<id>/`) y `ConceptList.astro` muestra el
glosario. En el contenido, `[[id]]` o `[[id|texto]]` enlaza a la ficha y, al pasar el ratón,
enfocar con el teclado o tocar una vez, muestra una ventanita con la definición; `[[otra/id]]`
enlaza a la ficha de otra asignatura. Un `[[id]]` sin ficha detiene la compilación.

La explicación completa de cada concepto va en el temario, dentro de `Explica.astro`
(`<Explica concepto="id"> … </Explica>`, en MDX); la ficha enlaza allí con "Ver en el temario".
Cada concepto se explica en un solo sitio por idioma, y explicar uno sin ficha detiene la
compilación.

### Buscador de conceptos

Cada asignatura publica `/<asignatura>/conceptos.json` con el nombre y los alias de sus fichas, en
los dos idiomas, y la caja del encabezado busca en él: solo los conceptos de esa asignatura. La
portada junta los de todas en su propio `conceptos.json` y usa la misma caja, con la asignatura en
cada resultado (`showSubject`).

Busca en el nombre y los alias, en el idioma de la página, sin tildes ni mayúsculas y por trozos de
palabra ("multip" encuentra "Multiplicación de matrices"). Primero salen las fichas que contienen
lo escrito tal cual y después las que solo coinciden por la raíz de las palabras ("multiplicar"
encuentra "Multiplicación"; "matrices", "Matriz"). Por eso conviene poner en `alias` los otros
nombres con que se busca un concepto. La comparación está en `concepts/search.js`; la lista se
descarga la primera vez que se usa la caja.

Al escribir, debajo de la caja salen los primeros resultados y un enlace a todos. Intro abre el
resultado elegido con las flechas o, si no se ha elegido ninguno, la página de resultados
(`/buscar/?q=…` y `/en/buscar/?q=…`, con `ConceptResults.astro`), que no se indexa ni sale en el mapa
del sitio. Al volver a una página con "Atrás", la caja está vacía y la lista, cerrada.

## Ejercicios

Cada ejercicio es un archivo `src/content/ejercicios/<tema>/<id>.yaml` de la asignatura, con
tipo, dificultad (`baja`, `media`, `alta`), conceptos que practica, enunciado, pistas graduales,
explicación y, si sale de un examen, su origen. Los textos van en los dos idiomas y admiten
`fórmulas` (las de Lógica), `$fórmulas$` matemáticas, **negrita** y `[[concepto]]`. En el enunciado,
un párrafo hecho solo de filas `| … |`, con la segunda de guiones (`|---|---|`), es una tabla con
cabecera. La colección se declara en `src/content.config.ts`:

```ts
import { exerciseSchema, exercisesLoader } from '@computer-science-practice/toolkit/exercises';

export const collections = {
  // …
  ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema() }),
};
```

`ExerciseList.astro` (`<ExerciseList tema="tema-1" />`) muestra los ejercicios de un tema en
tarjetas, con filtro por dificultad: comprobar, pistas una a una, solución y explicación. En
cada carga sortea del banco del tema cuántos de cada nivel dice su configuración,
`src/content/temas/<tema>.yaml` (`practica: { baja: 3, media: 4, alta: 3 }`, colección
`temas` con `topicSchema` y `topicsLoader()`); sin configuración salen todos. "Otros
ejercicios" vuelve a sortear y un enlace a `#ejercicio-<id>` muestra siempre ese ejercicio.

`Exam.astro` (`<Exam tema="tema-1" />`, en `ejercicios/<tema>/examen`) es el examen del tema:
en cada intento sortea las preguntas que dice `examen` en la configuración del tema
(`{ baja, media, alta, anteriores }`; `anteriores` son preguntas de repaso de temas
anteriores). Sin pistas ni soluciones durante el examen; al entregar se corrige todo y sale la
nota de 0 a 10 (aprobado con 5).

Con `<Exam final />`, en `examen-final.mdx`, es el examen final de la asignatura. Antes de
empezar se marcan los temas que entran (todos de entrada, con un atajo por cada bloque de
`parts`), y la elección se recuerda en el navegador. Cada intento saca `preguntas` de cada nivel
(por defecto `{ media: 5, alta: 5 }`) repartidas por igual entre los temas marcados
(`drawFinal`), ordenadas por tema; al entregar, cada pregunta dice de qué tema era.

`QuickPractice.astro` (`<QuickPractice />`, en `practica-rapida.mdx`) es la práctica rápida: ejercicios
al azar de uno en uno, con sus pistas y su solución, para un rato suelto. Antes de empezar se marcan
los temas y los niveles (de entrada, todos los temas y los niveles fácil y medio). "Continuar" trae
otro, se haya resuelto o no, y "Volver al menú", o el botón de atrás del navegador, vuelve a la
elección. No repite hasta haberlos visto todos (`drawNext`); la elección y los ya vistos se recuerdan
en el navegador. Sin nota ni contador.

Los exámenes, la práctica rápida y las páginas de ejercicios sortean entre todo el banco, pero su página solo lleva
la lista de ejercicios: mientras se ve "Preparando el examen…" o "Cargando…", traen
los que han salido, cada uno de su página suelta (`/_ejercicios/<tema>/<nombre>/` y
`/en/_ejercicios/…`, que toolkit crea para cada ejercicio y deja fuera del mapa del sitio). Así
cada página pesa unos cientos de KB en lugar de varios megas.

Los tipos comunes son `test` (una o varias opciones correctas, cada una con su porqué) y
`respuesta-corta`. Una asignatura añade los suyos con su esquema
(`exerciseSchema([miTipo])`) y su componente de respuesta (`exerciseTypes` en
`defineSubject`); el componente es un elemento con `data-csp-answer` que ofrece `check()` y
`reveal()` (ver `scripts/exercise.js`). Los tipos de `notInExams` (en `defineSubject`) se practican, pero no
salen en los exámenes.

### Respuesta matemática

Para las asignaturas de matemáticas, `matematica`: el alumno escribe un resultado y se corrige por lo
que vale, no por cómo está escrito. Toolkit pone el corrector y el campo; los ejercicios, con sus
respuestas, están en cada asignatura. Se activa en dos sitios:

```ts
// src/content.config.ts
import { mathExercise } from '@computer-science-practice/toolkit/math/exercise.js';
// … schema: exerciseSchema([mathExercise])
```

```js
// astro.config.mjs
exerciseTypes: {
  matematica: '@computer-science-practice/toolkit/components/exercises/MathAnswer.astro',
},
```

Además de un valor, varias soluciones, intervalos, matrices o vectores, hay lo que pide Cálculo:

- `respuesta: { limite: "+inf" }`: un número, `+inf`, `-inf` o `no existe` (con su casilla). Se usa también
  cuando el resultado es finito, para que el campo no dé pistas.
- `decimales: 3`: un resultado aproximado; vale bien redondeado, con más decimales o exacto. Sin este campo,
  un redondeo es incorrecto.
- `variables: [n]` y `naturales: [n]`: fórmulas de sucesiones, como `(-1)^n/n!`, que solo se comparan en los
  naturales, desde el 1.
- El valor absoluto se escribe `abs(x)` o con barras, `ln|x|`.

Las variantes de respuesta y sus opciones están en `src/math/exercise.js`; cómo se corrige cada una,
en `src/math/answer.js`.

### Constructor de diagramas de clases

`diagrama`: el alumno decide qué es cada palabra del enunciado (entidad, atributo de cuál o nada) y une las
entidades con sus multiplicidades, con listas desplegables, y el diagrama se dibuja solo mientras responde.
Se compara con la solución y con las alternativas previstas, y se dice lo primero que falla. Lo usan Diseño
de Bases de Datos y, con `modelo: clases`, Ingeniería del Software. Se activa en dos sitios:

```ts
// src/content.config.ts
import { diagrama } from '@computer-science-practice/toolkit/builder';
// … schema: exerciseSchema([diagrama])
```

```js
// astro.config.mjs
exerciseTypes: {
  diagrama: '@computer-science-practice/toolkit/builder/Builder.astro',
},
```

Opciones de cada ejercicio, en `src/builder/schema.js`: `dado` (las entidades ya están hechas),
`composicion`, `modelo: clases` (clases y asociaciones, sin claves), `tipos` (la lista entre la que se elige
el tipo de cada atributo; conviene incluir alguno que haga dudar) y `multiplicidadAtributos` (también cuántos
valores tiene cada atributo). Cómo se escribe la solución y cómo se corrige, en `src/builder/builder.js`,
que usan también los generadores.

## Figuras

Gráficas dibujadas como SVG al compilar, a partir de datos: el navegador no ejecuta nada. Las usan el
temario (`components/Grafica.astro`) y los ejercicios (campo `figura`). Se activan en
`astro.config.mjs`:

```js
figures: '@computer-science-practice/toolkit/figures',
starlight: { customCss: ['@computer-science-practice/toolkit/styles/figures.css'] },
```

- En el plano (`Grafica.astro` o `figura: { grafica: … }`): funciones, puntos, rectas, vectores,
  ángulos y polígonos; con `numeros: false`, ejes sin números (un mapa de posicionamiento). Desde
  10 000, los números llevan espacio de miles, y el margen izquierdo crece si los del eje Y son largos;
  la unidad va en el nombre del eje (`ejes: ['clínicas', '€ al mes']`).
- Pseudocódigo, solo en los ejercicios (`figura: { codigo: { es: …, en: … } }`).
- De estadística (`Datos.astro` o `figura: { datos: … }`): barras, histograma, diagrama de caja, árbol de
  probabilidad y diagrama de Venn.
- Grafos, solo en los ejercicios (`figura: { grafo: … }`, o varios juntos con `figura: { grafos: [ … ] }`): vértices en
  posiciones fijas, aristas con peso o con flecha, vértices y aristas marcados, una etiqueta fuera de cada vértice y el valor de
  la heurística dentro. Necesitan `styles/grafos.css`. En la teoría, la asignatura guarda sus figuras y las dibuja con
  `dibujarGrafo` (`@computer-science-practice/toolkit/figures/grafos`).
- En el espacio (`Escena.astro` o `figura: { escena: … }`): planos, rectas, vectores y polígonos,
  vistos desde un ángulo fijo.

Todas llevan `descripcion`, para quien no las ve (en los grafos, la lista de vértices y aristas se añade sola). Las
opciones están al principio de `src/figures/graph.js`, de `src/figures/scene.js`, de `src/figures/data.js` y de
`src/figures/grafos/dibujo.js`.

### Diagramas UML

Diagramas de UML, también dibujados al compilar, desde un YAML con los textos en los dos idiomas
(`"español|inglés"`). Cada tipo de diagrama va en su archivo de `src/figures/uml/`: los de clases y
de objetos (`classes.js`), los de casos de uso (`usecases.js`), los de actividades y de estados
(`activities.js`) y los de secuencia (`sequence.js`), con lo común en `canvas.js`. Se importan de
`@computer-science-practice/toolkit/figures/uml` (en un script del navegador, del archivo suelto,
p. ej. `figures/uml/classes.js`, para no cargar el esquema):

- `diagramSchema`: cómo se escribe un diagrama (para la colección de contenido).
- `drawDiagram(diagrama, lang)`: el SVG y su descripción en texto, para quien no lo ve. Elige el dibujo
  por el `tipo` del diagrama; sin `tipo`, es de clases.
- `colocar(ids, lineas)`: reparte las cajas por la cuadrícula cuando no llevan sitio.

Los colores, en `@computer-science-practice/toolkit/styles/uml.css` (en `customCss`).

En el temario, con `components/Diagrama.astro` y una colección `diagramas` (con `diagramSchema`), un YAML
por diagrama en `src/content/diagramas/<tema>/<nombre>.yaml`:

```mdx
<Diagrama nombre="tema-6/cliente-pedido" />
```

En los ejercicios, con `figura: { diagrama: … }` (el diagrama escrito dentro, igual que en el
temario). Si la asignatura no tiene más figuras, se activan en `astro.config.mjs` con
`figures: '@computer-science-practice/toolkit/figures/uml/figure.js'`; si tiene más, su módulo de
figuras llama a `drawDiagramFigure(diagrama, lang)` del mismo archivo.

Además de entidades con atributos, relaciones, jerarquías, restricciones y notas (lo de bases de
datos), dibuja lo de la orientación a objetos:

- `operaciones` (la caja pasa a tener tres partes) y miembros `{ texto, estatico, abstracto }`: los de
  clase, subrayados; los abstractos, en cursiva.
- `estereotipo` (`interface`, `enumeration`…), escrito `<<interface>>` para no usar comillas
  angulares, y `parametros` de una clase parametrizada.
- `objeto: true`: un objeto, con el nombre subrayado (`ana: Persona`) y los atributos con su valor.
- En las relaciones, `flecha` (navegabilidad hacia `a`, `de` o `ambas`), `tipo: dependencia` y
  multiplicidades opcionales; en las jerarquías, `realizacion: true` (una interfaz y quien la
  implementa).
- `codo: derecha` en una relación la lleva por la derecha de las cajas: un compuesto que contiene elementos de su
  clase general, sin cruzar a sus hermanas.

Con `tipo`, otros diagramas:

- `tipo: casos-de-uso`: el `sistema` (un rectángulo con su nombre), los `actores` (monigotes, a la
  izquierda o, con `lado: derecha`, a la derecha, a la altura de sus casos) y los `casos` (elipses en la
  cuadrícula, o uno debajo de otro). Las `relaciones` unen un actor con un caso, o dos casos con
  `include` o `extend` (con su `condicion`), escritos `<<include>>`; las `jerarquias`, actores o casos.
- `tipo: actividades`: `nodos` en la cuadrícula, cada uno en su sitio: acciones y, con `tipo`, `inicio`,
  `fin`, `fin-flujo`, `decision` (también para unir caminos) y `paralelo` (la barra, tan ancha como lo
  que une). Los `carriles` ocupan una columna cada uno, o las que digan. Los `flujos` llevan su
  `guarda` y buscan el camino solos; los que vuelven arriba (los bucles) van por un lado, la derecha
  o, con `por: izquierda`, la izquierda.
- `tipo: estados`: el mismo dibujo con estados, y los flujos con su `evento`.
- `tipo: secuencia`: los `participantes` (objetos o, con `actor: true`, un monigote) y los `mensajes` en orden:
  llamadas y, con `tipo`, `respuesta`, `asincrono` (no se espera respuesta: quien lo recibe puede seguir después
  por su cuenta), `crear` (el participante nace a esa altura) y `destruir`. Con `pierde: true`, el mensaje no llega y
  acaba en un aspa. Los marcos
  `alt`, `opt` y `loop` agrupan mensajes y pueden ir uno dentro de otro. Las columnas se separan según los
  textos y las barras de activación salen solas; un mensaje de alguien a quien nadie ha llamado, o una
  respuesta a quien no había preguntado, detienen la compilación.

Todo está explicado en `src/figures/uml/schema.js`.

### Figuras de redes

Esquemas de red, mensajes en el tiempo y filas de campos, para asignaturas de redes. Van por el mismo
camino que los diagramas UML: el mismo `<Diagrama>`, la misma colección `diagramas` y el mismo
`figura: { diagrama: … }`, con su `tipo`. Cada una, en su archivo de `src/figures/redes/`; cómo se
escriben, en `src/figures/redes/schema.js`. Todas llevan `descripcion`, escrita a mano.

- `tipo: red` (`red.js`): equipos con icono (ordenador, portátil, móvil, servidor, router, switch,
  punto de acceso y nube) en una cuadrícula, enlaces con su texto y la dirección de cada extremo, y
  zonas con un recuadro discontinuo.
- `tipo: mensajes` (`mensajes.js`): una línea por equipo y el tiempo hacia abajo, con flechas
  inclinadas (o perdidas), intervalos con llave y marcas.
- `tipo: campos` (`campos.js`): cajas de ancho proporcional, con llaves encima para las partes. Si un
  nombre no cabe, la compilación falla.

En los ejercicios caben unos 560 px de ancho. Se activan en `astro.config.mjs`; el módulo de figuras
también dibuja los bloques de texto (`figura: { codigo: { es: …, en: … } }`) y los programas de Java
coloreados (`figura: { java: { es: …, en: … } }`, con `src/programming/language/java.js`):

```js
figures: '@computer-science-practice/toolkit/figures/redes/figure.js',
starlight: { customCss: ['@computer-science-practice/toolkit/styles/uml.css', '@computer-science-practice/toolkit/styles/redes.css', '@computer-science-practice/toolkit/styles/figures.css'] },
```

Con programas de Java, se añaden a `customCss` `programming/styles/codigo.css` y
`programming/styles/figuras.css`.

### Figuras de empresa

El lienzo del modelo de negocio y los embudos, para asignaturas de empresa. Va por el mismo camino que los diagramas
UML y las figuras de redes (`<Diagrama>`, la colección `diagramas` y `figura: { diagrama: … }`, con su
`tipo`), en `src/figures/empresa/`; cómo se escribe, en `src/figures/empresa/schema.js`. Lleva
`descripcion`, escrita a mano.

- `tipo: lienzo` (`lienzo.js`): los nueve bloques del *Business Model Canvas* en su cuadrícula, o los del
  *Lean Canvas* con `variante: lean`, con notas cortas en cada bloque, bloques resaltados y uno con "?"
  para preguntar qué va en él. Las filas crecen con las notas; el ancho es 620 (lo que cabe en el texto de la página), o `ancho`.
- `tipo: embudo` (`embudo.js`): una barra por etapa, con la cifra y, entre barras, el porcentaje que pasa
  (`porcentajes: false` lo quita); `pregunta` pone "?" en la cifra de una etapa. Con `variante: mercado`,
  tres círculos uno dentro de otro (mercado total, alcanzable y objetivo). El tamaño sigue el orden de
  magnitud (escala logarítmica), para que se vean las últimas etapas; lo exacto son las cifras, con coma
  decimal y espacio de miles desde 10 000.

En los ejercicios caben unos 560 px de ancho. Se activan en `astro.config.mjs`; el módulo de figuras
también dibuja las gráficas (`figura: { grafica: … }`) y los bloques de texto:

```js
figures: '@computer-science-practice/toolkit/figures/empresa/figure.js',
starlight: { customCss: ['@computer-science-practice/toolkit/styles/uml.css', '@computer-science-practice/toolkit/styles/empresa.css', '@computer-science-practice/toolkit/styles/figures.css'] },
```

### Objetos en memoria

Para Java: las variables de cada método en marcha, los objetos y una flecha por cada referencia (`null`
va sin flecha). Se escriben a mano en YAML, uno por figura en `src/content/objetos/<tema>/<nombre>.yaml`,
con los nombres en los dos idiomas (`"español|inglés"`), y se dibujan con el mismo dibujo de la memoria
que los programas de C. La asignatura declara la colección con `objectsSchema`
(`@computer-science-practice/toolkit/figures/objects`) y los pone en el temario con
`components/Objetos.astro`:

```mdx
<Objetos nombre="tema-3/dos-referencias" pie="Después de b = a" />
```

Cómo se escribe cada objeto (con atributos, con un valor como un `String`, o un vector), al principio de
`src/figures/objects.js`.

## Programas

Para las asignaturas de programación, con `programming: true` en `defineSubject`: un intérprete propio de
pseudocódigo y de C que se ejecuta en el navegador, los componentes que lo usan y los tipos de ejercicio con
programas. Todo está en `src/programming/`.

Los programas van en `src/programs/` de la asignatura: `nombre.pseudo`, `nombre.c` o los dos y, en
`nombre.in`, los datos de cada caso separados por `---`. Si cambian con el idioma, `nombre.es.c` y
`nombre.en.c`. Las páginas los muestran con los componentes de
`@computer-science-practice/toolkit/programming/components/`; sus opciones están al principio de cada archivo:

- `Programa.astro`: el programa, que se puede cambiar, ejecutar y seguir paso a paso.
- `Paralelo.astro`: pseudocódigo y C, con las líneas que se corresponden.
- `Seguimiento.astro`: tabla con el valor de cada variable después de cada paso.
- `Memoria.astro`: dibujo de la memoria, con valores y flechas.
- `Flujo.astro`: diagrama de flujo.
- `Llamadas.astro`: árbol de llamadas de una función recursiva, con lo que recibe y lo que devuelve cada
  una. Como mucho, 31 llamadas. En los ejercicios, `figura: { llamadas: … }` (las opciones, en
  `figures/calls.js`).
- `Pasos.astro`: las veces que se ejecuta cada línea de una función con varios tamaños de los datos. Si se da
  la fórmula de los pasos, se comprueba con lo contado; si no cuadra, la web no compila. En los ejercicios,
  `figura: { pasos: … }`, y se puede ocultar un tamaño, los totales o la fórmula.
- `Crecimiento.astro`: gráfica de los pasos de hasta cuatro programas según el tamaño. En los ejercicios,
  `figura: { crecimiento: … }`. Las opciones de los dos, en `figures/steps.js`.

Los tipos de ejercicio son `salida` (¿qué muestra?), `completar`, `corregir` y `escribir`, que no sale en los
exámenes. Sus esquemas se añaden en `src/content.config.ts`:

```ts
import { fixExercise, gapsExercise, outputExercise, writeExercise } from '@computer-science-practice/toolkit/programming/exercises/schema.js';
// … schema: exerciseSchema([outputExercise, gapsExercise, fixExercise, writeExercise])
```

Un programa de C puede tener varios archivos. Van en el mismo `nombre.c`, cada uno detrás de una línea con su
nombre:

```c
//// pila.h
#ifndef PILA_H
…
//// pila.c
#include "pila.h"
…
//// main.c
…
```

Cada `.c` se comprueba por su cuenta, con los `.h` que incluye, y después se unen (`language/files.js`); las
pruebas hacen lo mismo con el compilador.

El intérprete solo admite lo que se explica en las asignaturas y es más estricto que un compilador: los
errores salen en los dos idiomas (`i18n/`), con su línea. `assert(condición)`, en los dos lenguajes (en C, con
`<assert.h>`), para el programa si la condición no se cumple y dice cuál es y lo que valen sus variables.

Para probar los programas de la asignatura, `test/programs.test.js`:

```js
import { testPrograms } from '@computer-science-practice/toolkit/programming/testing.js';

testPrograms(new URL('../src/programs', import.meta.url));
```

Cada programa en C tiene que dar lo mismo que con un compilador real (hace falta `cc`), y cada uno en
pseudocódigo, lo mismo que su versión en C. Las pruebas del propio intérprete están en `test/programming/`.

## SQL

Con `sql: true` en `defineSubject`, el tipo de ejercicio `sql`: se escribe SQL, se ejecuta con PostgreSQL en el
navegador ([PGlite](https://pglite.dev), que se descarga al pulsar "Ejecutar") y se compara con la solución. No sale
en los exámenes. La asignatura instala `@electric-sql/pglite` y añade el esquema en `src/content.config.ts`:

```ts
import { sql } from '@computer-science-practice/toolkit/sql';

ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema([sql]) }),
```

Los campos están en `src/sql/schema.js`. Lo corrige `src/sql/run.js`, que usan también los generadores: `problema()`
comprueba que la solución vale y que se rechazan las respuestas equivocadas.

## Circuitos y computadores

Con `digital: true` en `defineSubject`, para una asignatura de circuitos digitales y de cómo funciona un computador. Todo está en
`src/digital/`:

- Tipos de ejercicio, que se añaden en `src/content.config.ts` con `exerciseSchema(digitalExercises)`, de
  `@computer-science-practice/toolkit/digital`. Los campos están en `src/digital/schema.js`:
  - `numero`: escribir un número en base 2, 8, 10 o 16; con `cifras`, justo con esas.
  - `funcion`: escribir una función lógica. Vale cualquier expresión equivalente o, según `forma`, solo una suma de productos,
    la suma de mintérminos o una suma mínima. Si falla, dice con qué valores.
  - `tabla`: completar los huecos de una tabla (de verdad, de estados, de registros, un mapa de Karnaugh…). Con `onda`, las filas de
    bits se ven como un cronograma.
  - `ensamblador`: escribir un programa para Brote, que se ejecuta con varios datos. No sale en los exámenes ni en la práctica rápida.
- **Brote** (`cpu.js`), el procesador inventado: 16 instrucciones, cuatro registros y 256 palabras. Se ejecuta por ciclos, por
  instrucciones o entero en `<Simulator ejemplos={[{ nombre, codigo }]} />` (`digital/components/Simulator.astro`).
- Figuras, con el mismo `<Diagrama>` y el mismo `figura: { diagrama: … }` que las demás: `circuito`, `karnaugh`, `cronograma` y `grafo`
  (de estados), explicadas en `src/digital/figures/schema.js`, y `asm`, que se escribe como un diagrama de actividades.

La sección `simulador` es una página, como `tablas`: sale en el menú si la asignatura tiene `simulador.mdx`. Con `sectionNames` una
asignatura cambia en el menú el nombre de una sección.

## Física

Con `physics: true` en `defineSubject`, para una asignatura de física. Todo está en `src/physics/`:

- Tipos de ejercicio, que se añaden en `src/content.config.ts` con `exerciseSchema(physicsExercises)`, de
  `@computer-science-practice/toolkit/physics`. Los campos están en `src/physics/schema.js`:
  - `magnitud`: escribir un número con su unidad, juntos (`3,2 mA`). Vale cualquier forma equivalente, con un 1 % de diferencia
    por el redondeo (`tolerancia` lo cambia); con `pide`, solo en esa unidad. Si falla, dice si falta la unidad, si es de otra
    magnitud, si el signo está cambiado o si falla una potencia de diez.
  - `circuito`: lo mismo con varias casillas, para resolver un circuito dibujado en su `figura`.
- `units.js` lee y compara las cantidades. Una unidad nueva se añade en `UNITS`, con su factor y sus dimensiones.
- Figuras, con el mismo `<Diagrama>` y el mismo `figura: { diagrama: … }` que las demás, explicadas en
  `src/physics/figures/schema.js`: `electrico` (circuitos con los símbolos europeos), `campo` (cargas, imanes, cables, bobinas y
  placas, con las líneas de campo calculadas), `rayos`, `fibra`, `rendijas`, `espectro`, `niveles`, `bandas`, `cristal`, `union`
  y `mosfet`. Casi todas escriben solas su descripción. También valen las gráficas y las escenas.

## Inteligencia artificial

Con `ai: true` en `defineSubject`, para una asignatura de inteligencia artificial. Todo está en `src/ai/`:

- Tipos de ejercicio, que se añaden en `src/content.config.ts` con `exerciseSchema(aiExercises)`, de
  `@computer-science-practice/toolkit/ai`. Los campos están en `src/ai/schema.js`:
  - `tabla`: la de los circuitos, para seguir un algoritmo paso a paso. Cada columna dice cómo se corrige: además de texto y
    números, `num` (un número con un 1 % de margen), `lista` (en orden, como la cola de una búsqueda) y `conjunto` (sin orden).
  - `calculo`: uno o varios números. Un entero tiene que ser exacto; lo demás lleva un 1 % de margen y se puede escribir con
    coma, con punto, como fracción o como tanto por ciento.
  - `arbol-juego`: escribir los valores de minimax (`pide: valores`) o marcar lo que quita la poda alfa-beta (`pide: podas`). La
    solución la calcula el programa, y una rama se corta también cuando alfa y beta son iguales.
- Figuras, que se escriben como un diagrama más (un YAML en `src/content/diagramas/`) y están explicadas en
  `src/ai/figures/schema.js`: `arbol` (de búsqueda, de juego o de decisión), `tablero`, `neuronal`, `conceptos` (redes
  semánticas y bayesianas) y `mapa` (un grafo con pesos y heurística).
- Algoritmos por pasos, con botones de anterior y siguiente: `<Recorrido nombre="tema-3/anchura" />`, de
  `@computer-science-practice/toolkit/ai/components/Recorrido.astro`, con un diagrama de tipo `recorrido`. Sin JavaScript, los
  pasos se ven seguidos.

## Arquitectura de software

Con `architecture: true` en `defineSubject`, para una asignatura de arquitectura de software. Todo está en `src/architecture/`:

- Tipos de ejercicio, que se añaden en `src/content.config.ts` con `exerciseSchema(architectureExercises)`, de
  `@computer-science-practice/toolkit/architecture`. Los campos están en `src/architecture/schema.js`:
  - `clasificar`: llevar cada elemento a su grupo (de dos a cuatro). Cada elemento explica por qué va ahí. La nota es la parte de
    elementos bien puestos.
  - `ordenar`: poner unos pasos en orden, con botones para subir y bajar cada uno. Se escriben en el orden correcto y la web los
    baraja, siempre igual.
  - `redactar`, el de escribir textos (la opción lo activa), con `corrige: razonamiento` para justificar una decisión e `idioma: web`
    para escribir en el idioma de la página.
- Figuras, que se escriben como un diagrama más (un YAML en `src/content/diagramas/`) y están explicadas en
  `src/architecture/figures/schema.js`: `arquitectura` (un mapa de servicios, bases de datos, colas y quién habla con quién),
  `hexagono` (puertos y adaptadores), `linea-publicacion` y `versiones`. El mapa se para si una línea atraviesa una pieza o si dos se
  pisan. Las cuatro escriben solas su descripción. En los ejercicios valen también `{ java: … }` y `{ codigo: … }`.

## Sistemas operativos

Con `system: true` en `defineSubject` (`src/system/`; activa también `digital`):

- **Ejercicios** (`systemExercises`): `orden` (escribir una orden o un guion de shell, que se ejecuta en la página y se
  comprueba por lo que hace, no por cómo está escrita), `muestra` (qué sale en la pantalla) y `ordenar`.
- **Terminal** (`system/components/Terminal.astro`): una shell propia con su sistema de archivos en memoria
  (`shell.js`, `commands.js`, `files.js`). No hay procesos ni `awk`.
- **Simuladores**, paso a paso: reparto del procesador (`Schedule.astro`, con `schedule.js`) y reemplazo de páginas
  (`Paging.astro`, con `paging.js`). `test/system/simulator-cases.json` los compara con los modelos en Python de `generadores`.
- **Figuras** (`system/figures/schema.js`): procesos, memoria y disco, por el camino de los diagramas de UML.

## Interacción persona-ordenador

Con `hci: true` en `defineSubject` (`src/hci/`; activa también `architecture` y `writing`):

- **Figuras** (`hci/figures/schema.js`), por el camino de los diagramas de UML: `pantalla` (de móvil u ordenador; con `boceto`,
  a mano), `pantallas` (antes y después) y `recorrido-persona`. Las pantallas llevan sus propios colores, iguales en modo claro y
  oscuro, y su descripción sale de los datos; con `contraste` y `medidas`, dice también el contraste y el tamaño de cada cosa.
- **Encontrar los fallos** (`encontrar-fallos`, en `hciExercises`): se señalan los elementos de una pantalla que tienen un
  problema, en el dibujo o en la lista de debajo, y se dice cuál. Señalar algo que estaba bien resta, para que marcarlo todo no dé nota.
- **Sin nota**: los de escribir llevan esa etiqueta. Los exámenes acaban con dos, que no cuentan para la nota y al entregar
  enseñan el ejemplo, los criterios y "Copiar para la IA" (`openInExams` en la configuración, `drawOpen` en el sorteo).
- **Herramientas** para una página propia, sin guardar ni enviar nada: `Contrast.astro`, `Sus.astro` y `Review.astro` (lista
  para revisar una web).

## Escribir textos

Con `writing: true` en `defineSubject`, para una asignatura que enseña a escribir:

- El tipo de ejercicio `redactar`, que la web no corrige. Lleva una caja con contador de palabras (nada sale del
  navegador), los criterios como lista para revisarse, "Copiar para la IA", que copia el encargo, los criterios y el
  texto con las instrucciones para corregirlo (`src/writing/prompt.js`), y un ejemplo comentado. No sale en los exámenes ni
  en la práctica rápida. Los campos están en `src/writing/schema.js`, y se añade en `src/content.config.ts` con
  `exerciseSchema([writingExercise])`, de `@computer-science-practice/toolkit/writing`.
- `<ExerciseList tema="tema-1" escribir />`, la lista de los de escribir, aparte de los que se corrigen solos; cuántos
  salen, en el campo `escribir` de la configuración del tema.
- Los textos de ejemplo en un recuadro: en el temario, `<Texto titulo="Correo" texto={"…"} />`
  (`writing/Texto.astro`), y en los ejercicios, `figura: { texto: "…", titulo: { es: …, en: … } }`.

## Plantillas

Sección común, después de las tablas: un enlace en el menú que sale si la asignatura tiene `plantillas.mdx` (y
`en/plantillas.mdx`). Es para documentos descargables, que van en `public/`.

## Python

Sección común, después de las plantillas: un enlace en el menú, "Python si ya sabes programar", que sale si la asignatura tiene
`python.mdx` (y `en/python.mdx`).

## Proyectos

Sección común, después del examen final: un enlace en el menú que sale si la asignatura tiene
`proyectos.mdx` (y `en/proyectos.mdx`). Es para proyectos descargables que se hacen en el ordenador; la
asignatura escribe la página y pone los archivos en `public/`.

## Referencias

Sección común, después de Recursos: un enlace en el menú que sale si la asignatura tiene
`referencias.mdx` (y `en/referencias.mdx`). La página usa `References.astro`, que explica que el
contenido es original y dice cómo avisar si algo parece copiado (con el correo `CONTACT_EMAIL` de
`project.js`); lo que va dentro del componente es la bibliografía de la asignatura:

```mdx
import References from '@computer-science-practice/toolkit/components/References.astro';

<References>

- Autor, *Título*, 2.ª edición, Editorial, 2020.

</References>
```

La bibliografía son manuales de referencia de la materia, comprobados uno a uno (autor, título,
edición, editorial y año); nunca el material de una universidad.

## Estadísticas de visitas

Todo el seguimiento de la web está en un solo archivo, [`src/scripts/analytics.js`](src/scripts/analytics.js),
para que cualquiera pueda comprobar qué hace: carga
[Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/), sin cookies, y nada
más. Las asignaturas lo llevan en el pie común, sin configurar nada; la portada lo importa en su
plantilla. Solo se carga en la web publicada, no en local ni en las comprobaciones.

Lo que se mide está explicado en el aviso legal de la portada: si cambia este archivo, se revisa
también ese texto.

## Logo de la asignatura

Si la asignatura tiene `public/favicon.svg`, es el icono de sus pestañas y sale en su tarjeta de la
portada (`icon` en `subject.json`). Si además tiene `public/apple-touch-icon.png` (180 × 180 px, sin
transparencia), es el icono al añadirla a la pantalla de inicio del móvil. No hace falta configurar
nada más.

## Calculadora científica

Con `calculator: true` en `defineSubject`, las páginas de ejercicios y exámenes tienen un botón
flotante "Calculadora" que abre un panel sin bloquear la página (`Calculator.astro`; en ordenador
se mueve arrastrando su barra). Se escribe la expresión entera, con el teclado o con las teclas, y
se calcula con "=" o Intro.

- Operaciones, potencias y raíces, trigonométricas en grados o radianes (la unidad se recuerda en
  el navegador), sus inversas e hiperbólicas, logaritmos (`log(x; b)` en base b), factorial, `%`,
  `mod`, `nCr`, `nPr`, `mcd`, `mcm`, `abs`, `π`, `e`, `Ans`, memoria (`M+`, `M−`, `MR`, `MC`),
  historial y resultado en fracción (`a/b`).
- Notación del temario: `sen`, `tg`, coma decimal y `;` entre datos. También acepta `sin`, `tan`,
  `sqrt`, `gcd`, `lcm`, el punto decimal, `*` y `/`.
- El motor (`calculator/engine.js`) lee la expresión sin `eval` y tiene sus pruebas
  (`test/calculator.test.js`). Prioridad: `-2^2 = -4` y `2^3^2 = 2^9`; los paréntesis sin cerrar
  se cierran solos.

## Actualización automática de toolkit

Cada asignatura (y la portada) fija en su `package-lock.json` una versión concreta de toolkit,
para que un cambio aquí no la rompa sin aviso. No hace falta actualizarla a mano: al subir a
`main` un cambio en `src/` o `package.json`, el flujo "Avisar a la portada y a las asignaturas"
avisa a la portada, a `itinerarios` y a cada repositorio con la etiqueta `asignatura`. Cada uno ejecuta
"Actualizar toolkit": pone el lockfile en la última versión, pasa las pruebas y compila; si todo
va bien, sube el commit, y ese push despliega la web. Si algo falla, no sube nada y el fallo
queda en su pestaña Actions.

En cada asignatura, `.github/workflows/actualizar-toolkit.yml`:

```yaml
on:
  repository_dispatch:
    types: [toolkit-actualizado]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  update:
    uses: computer-science-practice/toolkit/.github/workflows/actualizar-toolkit.yml@main
    secrets: inherit
```

Si se cambian a la vez toolkit y una asignatura, primero se sube toolkit; cuando el robot haya
actualizado la asignatura, `git pull --rebase` en ella y después su push.

Una asignatura terminada tiene `main` protegida y todo cambio entra por pull request. En ella, el
robot no puede subir a `main`: con `modo: pr` abre una pull request con el lockfile y la deja en
unión automática, así que se une sola cuando pasan sus comprobaciones (y, si fallan, se queda
abierta). Si queda abierta una de una versión anterior, la cierra. Necesita "Allow auto-merge" en
los ajustes del repositorio.

```yaml
jobs:
  update:
    uses: computer-science-practice/toolkit/.github/workflows/actualizar-toolkit.yml@main
    with:
      modo: pr
    secrets: inherit
```

## Despliegue automático

Antes de publicar, el flujo comprueba el repositorio: instala, pasa las pruebas (`npm test`, si
las hay), compila y revisa la web compilada con `csp-comprobar`. Si algo falla, no se publica y la
web sigue con la versión anterior.

Si además se lanza en las pull requests (`pull_request` en el `on:` de su `deploy.yml`), hace las
mismas comprobaciones sin publicar. En las asignaturas con `main` protegida, la regla exige que pase
el trabajo `deploy / Comprobar y compilar` antes de unir.

`csp-comprobar` (en `bin/`) revisa:

- **Enlaces internos**: que cada enlace de la web lleve a una página que existe y, si tiene
  `#ancla`, a un elemento con ese `id`. Se revisa el HTML final, así que entran los enlaces de los
  componentes y los `[[concepto]]`. Los enlaces externos y los de otras webs del proyecto se saltan.
- **Dos idiomas**: que cada página de `src/content/docs` esté también en `src/content/docs/en` (y al
  revés), y que cada par `es.json`/`en.json` de `src` tenga las mismas claves. Los textos de fichas
  y ejercicios ya los comprueban sus esquemas.
- **Conceptos**: que cada ficha se explique (`<Explica concepto="id">`) en algún apartado del
  contenido, en los dos idiomas, y que cada `<Explica>` tenga su ficha.
- **Accesibilidad** (con `--accesibilidad`): revisión automática con axe de la página de inicio y
  de la primera página de cada sección, en los dos idiomas y en modo claro y oscuro. Solo fallan los
  problemas graves (impacto *serious* o *critical*). Necesita `playwright-core` y `axe-core`, que no
  son dependencias de toolkit: el flujo los instala aparte y usa el Chrome del sistema.

Para pasarlo en local, después de compilar: `npx csp-comprobar --base /logica/` (en la portada,
`--base /`). Para la accesibilidad, antes `npm install --no-save playwright-core axe-core` y después
`npx csp-comprobar --base /logica/ --accesibilidad`.

El flujo común activa GitHub Pages en la asignatura la primera vez que se despliega, así que
no hace falta configurar nada a mano en cada repositorio. Para ello usa `PAGES_TOKEN`, un
secreto de la organización: un token de acceso personal *fine-grained* cuyo propietario es
la organización, con acceso a todos los repositorios y permisos de lectura y escritura en
**Administration** y **Pages** (crear el sitio de Pages exige los dos), **Contents** para la
actualización automática de toolkit (avisar a los repositorios y subir el lockfile) y para avisar
a la portada, y **Pull requests** para las asignaturas con `main` protegida (abrir y unir la pull
request del lockfile).

Después de publicar una asignatura, el flujo avisa a la portada (evento `asignatura-publicada`)
para que se regenere: así una asignatura nueva aparece en la lista en cuanto se publica, y los
cambios de nombre o descripción llegan enseguida. La portada también se regenera cada día.

## Licencia

El código se publica con la [licencia MIT](LICENSE).
