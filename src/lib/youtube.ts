import snapshot from '../data/youtube.json';
import { fetchChannel, mergeVideos } from './youtube-feed.mjs';
import { getAllItems, type Item } from './content';

export { CHANNEL_URL } from './youtube-feed.mjs';

export interface Video {
	id: string;
	kind: 'video' | 'short';
	title: string;
	published: string;
	description: string;
	/** 설명 첫 문단. 카드·검색·메타 설명에 쓴다. */
	summary: string;
	date: Date;
	url: string;
	watchUrl: string;
	/** 480px 썸네일(항상 있음) */
	thumb: string;
	/** 1280px 썸네일. 올린 직후에는 아직 없을 수 있어 빌드 때 확인한다 */
	thumbHi?: string;
	chapters: { t: number; label: string; stamp: string }[];
}

const toSeconds = (stamp: string) => stamp.split(':').reduce((acc, n) => acc * 60 + Number(n), 0);
const CHAPTER = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$/;

const toVideo = (v: (typeof snapshot)[number]): Video => {
	const paras = v.description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
	return {
		...v,
		kind: v.kind as Video['kind'],
		summary: (paras[0] ?? '').replace(/\s+/g, ' '),
		date: new Date(v.published),
		url: v.kind === 'video' ? `/video/${v.id}/` : `https://www.youtube.com/shorts/${v.id}`,
		watchUrl: v.kind === 'video' ? `https://www.youtube.com/watch?v=${v.id}` : `https://www.youtube.com/shorts/${v.id}`,
		thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
		chapters: v.description
			.split('\n')
			.map((l) => l.trim().match(CHAPTER))
			.filter((m): m is RegExpMatchArray => !!m)
			.map((m) => ({ t: toSeconds(m[1]), stamp: m[1], label: m[2] })),
	};
};

let cache: Promise<Video[]> | undefined;

/**
 * 커밋된 스냅샷에 빌드 시점의 채널 RSS를 합친다. 매시 재빌드가 새 영상을 자동으로 가져온다.
 * 유튜브가 응답하지 않으면 스냅샷만으로 빌드한다. YOUTUBE_OFFLINE=1 이면 RSS를 건너뛴다.
 */
export function getVideos(): Promise<Video[]> {
	cache ??= (async () => {
		let list = snapshot as typeof snapshot;
		if (process.env.YOUTUBE_OFFLINE !== '1') {
			try {
				list = mergeVideos(snapshot, await fetchChannel());
			} catch (e) {
				console.warn(`[youtube] RSS를 받지 못해 스냅샷으로 빌드한다: ${(e as Error).message}`);
			}
		}
		const videos = list.map(toVideo);
		await Promise.all(
			videos.map(async (v) => {
				const hi = `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`;
				try {
					const res = await fetch(hi, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
					if (res.ok) v.thumbHi = hi;
				} catch {}
			}),
		);
		return videos;
	})();
	return cache;
}

export const longVideos = async () => (await getVideos()).filter((v) => v.kind === 'video');
export const shortVideos = async () => (await getVideos()).filter((v) => v.kind === 'short');

/** 본문에 이 영상 주소를 적은 글. 글과 영상을 서로 잇는 데 쓴다. */
export async function postsForVideo(id: string): Promise<Item[]> {
	return (await getAllItems()).filter((i) => (i.entry.body ?? '').includes(id));
}

/** 글 본문이 가리키는 일반 영상. 글 맨 위에 붙인다. */
export async function videoForPost(item: Item): Promise<Video | undefined> {
	const body = item.entry.body ?? '';
	return (await longVideos()).find((v) => body.includes(v.id));
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 설명란을 문단·링크·챕터 버튼이 있는 HTML로 바꾼다. 입력은 모두 이스케이프한다. */
export function descriptionHtml(v: Video): string {
	const linkify = (s: string) =>
		esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, (u) => `<a href="${u}" target="_blank" rel="noreferrer">${u}</a>`);
	return v.description
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => {
			const lines = p.split('\n').map((l) => l.trim());
			if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${linkify(l.slice(2))}</li>`).join('')}</ul>`;
			return `<p>${lines
				.map((l) => {
					const m = l.match(CHAPTER);
					return m
						? `<button type="button" class="chap" data-seek="${toSeconds(m[1])}">${m[1]}</button> ${linkify(m[2])}`
						: linkify(l);
				})
				.join('<br />')}</p>`;
		})
		.join('');
}
