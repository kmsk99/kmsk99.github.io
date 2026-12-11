/**
 * ClientRouter로 페이지를 바꿀 때마다 초기화를 다시 실행한다.
 * 콜백에 넘기는 signal은 다음 페이지로 넘어가기 직전에 abort되므로
 * window·document에 붙인 리스너는 이 signal로 등록하면 저절로 정리된다.
 */
export function onPage(init: (signal: AbortSignal) => void | (() => void)) {
	let controller: AbortController | null = null;
	let cleanup: void | (() => void);

	document.addEventListener('astro:page-load', () => {
		controller?.abort();
		controller = new AbortController();
		cleanup = init(controller.signal);
	});
	document.addEventListener('astro:before-swap', () => {
		controller?.abort();
		controller = null;
		if (typeof cleanup === 'function') cleanup();
		cleanup = undefined;
	});
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 차단형 오버레이(검색 팔레트·이미지 확대)가 열려 있는 동안 문서 스크롤을 잠근다.
 * 스크롤바가 사라지며 본문이 옆으로 밀리지 않도록 실제 폭 차이만큼 오른쪽 여백을 채운다.
 * 여러 오버레이가 겹쳐도 잠금은 하나만 건다.
 */
let scrollLocks = 0;
export function lockScroll() {
	if (scrollLocks++ > 0) return;
	const gap = window.innerWidth - document.documentElement.clientWidth;
	document.body.style.overflow = 'hidden';
	if (gap > 0) document.body.style.paddingRight = `${gap}px`;
}
export function unlockScroll() {
	if (scrollLocks === 0 || --scrollLocks > 0) return;
	document.body.style.overflow = '';
	document.body.style.paddingRight = '';
}
