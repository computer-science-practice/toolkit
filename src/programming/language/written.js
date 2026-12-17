// @ts-check
/** @typedef {import('./ast.js').Expression} Expression */

/** Una expresión como está escrita, para los mensajes: `v[i]`, `p->next`. @param {Expression} node @param {boolean} isC @returns {string} */
export function written(node, isC) {
	switch (node.kind) {
		case 'name':
			return node.name;
		case 'literal':
			return typeof node.value === 'string' ? `"${node.value}"` : String(node.value);
		case 'index': {
			// `m[i, j]` son dos índices, uno dentro de otro.
			const object = written(node.object, isC);
			const index = written(node.index, isC);
			return !isC && object.endsWith(']') ? `${object.slice(0, -1)}, ${index}]` : `${object}[${index}]`;
		}
		case 'field':
			return isC ? `${written(node.object, isC)}${node.arrow ? '->' : '.'}${node.name}` : `${written(node.object, isC)}.${node.name}`;
		case 'deref':
			return isC ? `*${written(node.value, isC)}` : `${written(node.value, isC)}^`;
		case 'address':
			return isC ? `&${written(node.target, isC)}` : `address(${written(node.target, isC)})`;
		case 'unary':
			return `${node.text}${written(node.value, isC)}`;
		case 'binary':
			return `${written(node.left, isC)} ${node.text} ${written(node.right, isC)}`;
		case 'call':
			return `${node.name}(${node.args.map((arg) => written(arg, isC)).join(', ')})`;
		case 'cast':
			return written(node.value, isC);
		default:
			return '…';
	}
}
