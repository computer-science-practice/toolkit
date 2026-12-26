// @ts-check
// Números escritos a mano en cualquier base: con espacios entre los bits, con coma o punto decimal, con `0x`, con la
// `h` de los hexadecimales. Sin dependencias del navegador.

/**
 * Lee un número. Devuelve sus cifras (sin separadores) y su valor como fracción exacta, o `null` si no se entiende.
 * @param {string} source
 * @param {number} base
 * @returns {{ digits: string; fraction: number; negative: boolean; num: bigint; den: bigint } | null}
 */
export function readNumber(source, base) {
	let text = source.trim().replace(/[−–]/g, '-').replace(/[\s_\u00a0\u202f]/g, '').toUpperCase();
	const sign = /^[+-]/.exec(text)?.[0];
	if (sign) text = text.slice(1);
	if (base === 16) text = text.replace(/^0X/, '').replace(/H$/, '');
	if (base === 2) text = text.replace(/^0B(?=[01])/, '').replace(/B$/, '');
	// El subíndice de la base, si alguien lo escribe: 101(2 o 7A(16.
	text = text.replace(new RegExp(`\\(${base}\\)?$`), '');
	const match = /^([0-9A-F]*)(?:[.,']([0-9A-F]*))?$/.exec(text);
	if (!match) return null;
	const [, whole, part = ''] = match;
	const digits = whole + part;
	if (!digits || [...digits].some((d) => parseInt(d, 16) >= base)) return null;
	const value = [...digits].reduce((n, d) => n * BigInt(base) + BigInt(parseInt(d, 16)), 0n);
	return { digits, fraction: part.length, negative: sign === '-', num: sign === '-' ? -value : value, den: BigInt(base) ** BigInt(part.length) };
}

/**
 * Corrige un número. Con `digits`, tiene que llevar justo esas cifras (una codificación de 8 bits lleva 8 aunque
 * empiece por ceros); si no, los ceros de delante y los del final de los decimales dan igual.
 * @param {string} source
 * @param {{ base: number; solution: string; digits?: number }} exercise
 * @returns {{ correct: boolean; reason?: 'format' | 'digits' | 'value'; count?: number }}
 */
export function checkNumber(source, { base, solution, digits }) {
	const got = readNumber(source, base);
	const wanted = readNumber(solution, base);
	if (!wanted) throw new Error(`La solución "${solution}" no es un número en base ${base}.`);
	if (!got) return { correct: false, reason: 'format' };
	if (digits && got.digits.length !== digits) return { correct: false, reason: 'digits', count: got.digits.length };
	return got.num * wanted.den === wanted.num * got.den ? { correct: true } : { correct: false, reason: 'value' };
}
