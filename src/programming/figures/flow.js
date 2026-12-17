// @ts-check
// Diagramas de flujo: se escriben como una lista de pasos y la colocación sale sola. Así no hay
// diagramas con flechas sueltas, y la descripción para quien no los ve sale de los mismos datos.
//
//     pasos:
//       - entrada: { es: Leer el total, en: Read the total }
//       - accion: { es: Dividir, en: Divide }
//       - salida: { es: Escribir la parte, en: Write the share }
//       - si: { es: ¿Hay sitio?, en: Is there room? }
//         entonces: [ … ]
//         sino: [ … ]                  # opcional
//       - mientras: { es: ¿Quedan platos?, en: Any plates left? }
//         hacer: [ … ]
//       - repetir: [ … ]
//         mientras: { es: ¿Falta algo?, en: Anything missing? }
//
// El principio y el final los pone el dibujo.

/** @typedef {'es' | 'en'} Lang */
/** @typedef {{ es: string; en: string }} Text */
/** @typedef {{ entrada?: Text; salida?: Text; accion?: Text; si?: Text; entonces?: Step[]; sino?: Step[]; mientras?: Text; hacer?: Step[]; repetir?: Step[] }} Step */
/**
 * Una parte ya medida: entra por arriba y sale por abajo, siempre por el mismo eje.
 * @typedef {{ left: number; right: number; height: number; joins?: boolean; draw: (x: number, y: number) => string }} Block
 */

const WORDS = {
	es: { start: 'Inicio', end: 'Fin', yes: 'Sí', no: 'No', flow: 'Diagrama de flujo', input: 'Entrada', output: 'Salida', action: 'Acción', question: 'Pregunta', ifYes: 'Si la respuesta es sí', ifNo: 'Si es no', nothing: 'se sigue sin hacer nada', repeat: 'Se repite', asLong: 'Mientras la respuesta a la pregunta sea sí, se repite', again: 'Si la respuesta es sí, se repite desde' },
	en: { start: 'Start', end: 'End', yes: 'Yes', no: 'No', flow: 'Flowchart', input: 'Input', output: 'Output', action: 'Action', question: 'Question', ifYes: 'If the answer is yes', ifNo: 'If it is no', nothing: 'it goes on without doing anything', repeat: 'Repeat', asLong: 'As long as the answer is yes, repeat', again: 'If the answer is yes, repeat from' },
};

const LINE = 19;
const GAP = 28;
const CHARACTER = 7.7;
const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;

/** Parte un texto en líneas cortas, sin dejar una palabra suelta si se puede. @param {string} text @param {number} most */
function wrap(text, most) {
	const total = Math.max(1, Math.ceil(text.length / most));
	const goal = Math.max(text.length / total, ...text.split(' ').map((word) => word.length));
	const lines = [''];
	for (const word of text.split(' ')) {
		const line = /** @type {string} */ (lines.at(-1));
		if (line && line.length + 1 + word.length / 2 > goal + 1) lines.push(word);
		else lines[lines.length - 1] = line ? `${line} ${word}` : word;
	}
	return lines;
}

/** Una línea por los puntos, con punta si `head`. @param {number[][]} points @param {boolean} [head] */
function path(points, head = true) {
	const line = `<path class="flujo-linea" d="M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}"/>`;
	if (!head) return line;
	const [[x0, y0], [x, y]] = points.slice(-2);
	const [dx, dy] = [Math.sign(x - x0), Math.sign(y - y0)];
	return `${line}<path class="flujo-punta" d="M${round(x)} ${round(y)}L${round(x - 8 * dx - 4.5 * dy)} ${round(y - 8 * dy - 4.5 * dx)}L${round(x - 8 * dx + 4.5 * dy)} ${round(y - 8 * dy + 4.5 * dx)}Z"/>`;
}

const label = (/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, anchor = 'start') =>
	`<text class="flujo-respuesta" x="${round(x)}" y="${round(y)}" text-anchor="${anchor}">${text}</text>`;

/** @param {'extremo' | 'dato' | 'accion' | 'pregunta'} kind @param {string} text @returns {Block} */
function node(kind, text) {
	const lines = wrap(text, kind === 'pregunta' ? 17 : 22);
	const textWidth = Math.max(...lines.map((line) => line.length)) * CHARACTER;
	const textHeight = lines.length * LINE;
	const height = kind === 'pregunta' ? 2 * textHeight + 24 : textHeight + 18;
	// En un rombo, el texto tiene que caber también en su primera y en su última línea.
	const width = kind === 'pregunta' ? Math.max(120, textWidth / (1 - textHeight / height) + 12) : Math.max(kind === 'extremo' ? 84 : 110, textWidth + (kind === 'dato' ? 52 : 28));
	const half = width / 2;
	return {
		left: half,
		right: half,
		height,
		draw(x, y) {
			const [l, r, b] = [round(x - half), round(x + half), round(y + height)];
			const shape =
				kind === 'pregunta'
					? `<path d="M${round(x)} ${round(y)}L${r} ${round(y + height / 2)}L${round(x)} ${b}L${l} ${round(y + height / 2)}Z"/>`
					: kind === 'dato'
						? `<path d="M${l + 14} ${round(y)}L${r} ${round(y)}L${r - 14} ${b}L${l} ${b}Z"/>`
						: `<rect x="${l}" y="${round(y)}" width="${round(width)}" height="${height}" rx="${kind === 'extremo' ? height / 2 : 3}"/>`;
			const first = y + height / 2 - ((lines.length - 1) * LINE) / 2 + 5;
			const words = lines.map((line, index) => `<tspan x="${round(x)}" y="${round(first + index * LINE)}">${escape(line)}</tspan>`).join('');
			return `<g class="flujo-${kind}">${shape}<text text-anchor="middle">${words}</text></g>`;
		},
	};
}

/** Varias partes, una detrás de otra. @param {Block[]} blocks @returns {Block} */
function sequence(blocks) {
	return {
		left: Math.max(...blocks.map((block) => block.left)),
		right: Math.max(...blocks.map((block) => block.right)),
		height: blocks.reduce((sum, block) => sum + block.height, 0) + GAP * (blocks.length - 1),
		joins: blocks[0].joins,
		draw(x, y) {
			let svg = '';
			let at = y;
			blocks.forEach((block, index) => {
				if (index > 0) {
					svg += path([[x, at], [x, at + GAP]], !block.joins);
					at += GAP;
				}
				svg += block.draw(x, at);
				at += block.height;
			});
			return svg;
		},
	};
}

/** @param {Block} question @param {Block} yes @param {Block | null} no @param {Lang} lang @returns {Block} */
function choice(question, yes, no, lang) {
	const words = WORDS[lang];
	const top = question.height + GAP;
	if (!no) {
		const side = Math.max(question.right, yes.right) + 26;
		const height = top + yes.height + GAP;
		return {
			left: Math.max(question.left, yes.left),
			right: side,
			height,
			draw: (x, y) =>
				question.draw(x, y) +
				path([[x, y + question.height], [x, y + top]], !yes.joins) + label(words.yes, x + 8, y + question.height + 16) +
				yes.draw(x, y + top) +
				path([[x, y + top + yes.height], [x, y + height]], false) +
				path([[x + question.right, y + question.height / 2], [x + side, y + question.height / 2], [x + side, y + height], [x, y + height]], false) +
				label(words.no, x + question.right + 4, y + question.height / 2 - 7),
		};
	}
	const toYes = Math.max(yes.right + 14, question.left + 12);
	const toNo = Math.max(no.left + 14, question.right + 12);
	const height = top + Math.max(yes.height, no.height) + GAP / 2;
	return {
		left: toYes + yes.left,
		right: toNo + no.right,
		height,
		draw: (x, y) =>
			question.draw(x, y) +
			[/** @type {const} */ ([yes, -toYes, -question.left, words.yes]), /** @type {const} */ ([no, toNo, question.right, words.no])]
				.map(
					([block, shift, corner, word]) =>
						path([[x + corner, y + question.height / 2], [x + shift, y + question.height / 2], [x + shift, y + top]], !block.joins) +
						label(word, x + corner + Math.sign(shift) * 4, y + question.height / 2 - 7, shift < 0 ? 'end' : 'start') +
						block.draw(x + shift, y + top) +
						path([[x + shift, y + top + block.height], [x + shift, y + height], [x, y + height]], false),
				)
				.join(''),
	};
}

/** Con la pregunta antes (`mientras … hacer`) o después (`repetir … mientras`). @param {Block} question @param {Block} body @param {boolean} before @param {Lang} lang @returns {Block} */
function loop(question, body, before, lang) {
	const words = WORDS[lang];
	const [first, second] = before ? [question, body] : [body, question];
	const left = Math.max(question.left, body.left) + 26;
	const right = Math.max(question.right, body.right) + 26;
	const lead = 24;
	const middle = lead + first.height;
	const end = middle + GAP + second.height;
	const height = before ? end + 32 : end;
	return {
		left,
		right: before ? right : Math.max(question.right, body.right),
		height,
		joins: true,
		draw(x, y) {
			const common = path([[x, y], [x, y + lead]], !first.joins) + first.draw(x, y + lead) + path([[x, y + middle], [x, y + middle + GAP]], !second.joins) + second.draw(x, y + middle + GAP);
			if (!before) {
				const corner = y + middle + GAP + question.height / 2;
				return common + path([[x - question.left, corner], [x - left, corner], [x - left, y], [x, y]]) + label(words.yes, x - question.left - 4, corner - 7, 'end') + label(words.no, x + 8, y + end + 16);
			}
			const corner = y + lead + question.height / 2;
			return (
				common +
				label(words.yes, x + 8, y + middle + 16) +
				path([[x, y + end], [x, y + end + 14], [x - left, y + end + 14], [x - left, y], [x, y]]) +
				path([[x + question.right, corner], [x + right, corner], [x + right, y + height], [x, y + height]], false) +
				label(words.no, x + question.right + 4, corner - 7)
			);
		},
	};
}

/** @param {Text | undefined} text @param {Lang} lang */
function read(text, lang) {
	const value = text?.[lang];
	if (!value) throw new Error(`Diagrama de flujo: falta un texto en "${lang}".`);
	return value;
}

/** @param {Step[] | undefined} steps @param {Lang} lang @returns {Block} */
function measure(steps, lang) {
	if (!steps?.length) throw new Error('Diagrama de flujo: hay una lista de pasos vacía.');
	return sequence(steps.map((step) => {
		if (step.entrada) return node('dato', read(step.entrada, lang));
		if (step.salida) return node('dato', read(step.salida, lang));
		if (step.accion) return node('accion', read(step.accion, lang));
		if (step.si) return choice(node('pregunta', read(step.si, lang)), measure(step.entonces, lang), step.sino ? measure(step.sino, lang) : null, lang);
		if (step.repetir) return loop(node('pregunta', read(step.mientras, lang)), measure(step.repetir, lang), false, lang);
		if (step.mientras) return loop(node('pregunta', read(step.mientras, lang)), measure(step.hacer, lang), true, lang);
		throw new Error(`Diagrama de flujo: no se entiende el paso ${JSON.stringify(step)}.`);
	}));
}

const sentence = (/** @type {string} */ text) => (/[.?!]$/.test(text) ? text : `${text}.`);

/** El diagrama, contado con palabras. @param {Step[]} steps @param {Lang} lang @returns {string} */
function tell(steps, lang) {
	const words = WORDS[lang];
	return steps
		.map((step) => {
			if (step.entrada) return `${words.input}: ${sentence(read(step.entrada, lang))}`;
			if (step.salida) return `${words.output}: ${sentence(read(step.salida, lang))}`;
			if (step.accion) return `${words.action}: ${sentence(read(step.accion, lang))}`;
			if (step.si) return `${words.question}: ${sentence(read(step.si, lang))} ${words.ifYes}: [${tell(step.entonces ?? [], lang)}] ${words.ifNo}: [${step.sino ? tell(step.sino, lang) : `${words.nothing}`}]`;
			if (step.repetir) return `${words.repeat}: [${tell(step.repetir, lang)}] ${words.question}: ${sentence(read(step.mientras, lang))} ${words.again} "${words.repeat}".`;
			return `${words.question}: ${sentence(read(step.mientras, lang))} ${words.asLong}: [${tell(step.hacer ?? [], lang)}]`;
		})
		.join(' ');
}

/** La descripción del diagrama para quien no lo ve. @param {Step[]} steps @param {Lang} lang */
export const describeFlow = (steps, lang) => `${WORDS[lang].flow}. ${WORDS[lang].start}. ${tell(steps, lang)} ${WORDS[lang].end}.`;

/** @param {Step[]} steps @param {Lang} lang */
export function drawFlow(steps, lang) {
	const block = sequence([node('extremo', WORDS[lang].start), measure(steps, lang), node('extremo', WORDS[lang].end)]);
	const margin = 4;
	const width = Math.ceil(block.left + block.right + 2 * margin);
	const height = Math.ceil(block.height + 2 * margin);
	return `<div class="flujo not-content"><svg viewBox="0 0 ${width} ${height}" width="${width}" role="img" aria-label="${escape(describeFlow(steps, lang))}">${block.draw(block.left + margin, margin)}</svg></div>`;
}
