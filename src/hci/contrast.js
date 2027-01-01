// @ts-check
// Contraste entre dos colores, como lo define la WCAG 2.2 (luminancia relativa y razón de contraste).

/** "#1f5fbf", "1f5fbf" o "#15b" → [31, 95, 191]; si no es un color, nada. @param {string} value @returns {number[] | undefined} */
export function parseColor(value) {
	const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())?.[1];
	if (!hex) return undefined;
	const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
	return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

/** @param {number[]} rgb */
export function luminance(rgb) {
	const [r, g, b] = rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razón de contraste, de 1 a 21, sin redondear. @param {string} one @param {string} two */
export function contrast(one, two) {
	const [a, b] = [one, two].map((value) => {
		const rgb = parseColor(value);
		if (!rgb) throw new Error(`"${value}" no es un color (#rrggbb).`);
		return luminance(rgb);
	});
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Con un decimal y hacia abajo: 4,49 no llega a 4,5. @param {number} ratio @param {string} lang */
export const formatRatio = (ratio, lang) => `${new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(ratio * 10 + 1e-9) / 10)}:1`;
