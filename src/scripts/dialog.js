// @ts-check
/**
 * Abrir y cerrar ventanas emergentes (<dialog>) con transición.
 *
 * - Navegadores modernos: la transición la hace solo el CSS (styles/motion.css, con
 *   `@starting-style` y `transition-behavior: allow-discrete`). No se carga JavaScript extra.
 * - Navegadores sin ese soporte: se carga Motion bajo demanda y anima la entrada y la salida.
 * - Con «reducir movimiento» activado, no hay animación.
 */

const DURATION = 0.24;
const EASE = [0.2, 0, 0, 1];
const HIDDEN = { opacity: 0, transform: 'translateY(0.5rem) scale(0.98)' };
const SHOWN = { opacity: 1, transform: 'none' };

/** El navegador anima la apertura y el cierre de <dialog> solo con CSS. */
export const supportsCssDialogTransitions =
	typeof CSS !== 'undefined' &&
	CSS.supports('transition-behavior', 'allow-discrete') &&
	typeof window !== 'undefined' &&
	'CSSStartingStyleRule' in window;

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const useMotion = () => !supportsCssDialogTransitions && !reducedMotion();

/** @type {Promise<typeof import('motion/mini')> | undefined} */
let motion;
const loadMotion = () => (motion ??= import('motion/mini'));

/** @param {HTMLDialogElement} dialog */
export async function openDialog(dialog) {
	if (dialog.open) return;
	dialog.showModal();
	if (!useMotion()) return;
	const { animate } = await loadMotion();
	animate(
		dialog,
		{ opacity: [HIDDEN.opacity, SHOWN.opacity], transform: [HIDDEN.transform, SHOWN.transform] },
		{ duration: DURATION, ease: EASE },
	);
}

/** @param {HTMLDialogElement} dialog */
export async function closeDialog(dialog) {
	if (!dialog.open) return;
	if (useMotion()) {
		const { animate } = await loadMotion();
		await animate(
			dialog,
			{ opacity: [SHOWN.opacity, HIDDEN.opacity], transform: [SHOWN.transform, HIDDEN.transform] },
			{ duration: DURATION, ease: EASE },
		);
	}
	dialog.close();
}

/**
 * Prepara una ventana: Escape y los clics fuera la cierran con transición.
 * @param {HTMLDialogElement} dialog
 */
export function enhanceDialog(dialog) {
	dialog.addEventListener('cancel', (event) => {
		if (!useMotion()) return;
		event.preventDefault();
		closeDialog(dialog);
	});
	dialog.addEventListener('click', (event) => {
		if (event.target === dialog) closeDialog(dialog);
	});
}
