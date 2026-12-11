// 유튜브 채널 RSS(API 키 불필요)를 읽어 영상 목록으로 바꾼다.
// 업로드 재생목록 접두어: UULF = 일반 영상, UUSH = 쇼츠. 각 피드는 최신 15개까지만 준다.
export const CHANNEL_ID = 'UCJWBS9jMK5Z0vWHC1uND3Hg';
export const CHANNEL_URL = 'https://www.youtube.com/@masonkimkr';

const feedUrl = (prefix) =>
	`https://www.youtube.com/feeds/videos.xml?playlist_id=${prefix}${CHANNEL_ID.slice(2)}`;

const decode = (s) =>
	s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&');

const pick = (xml, tag) => {
	const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
	return m ? decode(m[1].trim()) : '';
};

export function parseFeed(xml, kind) {
	return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
		id: pick(e, 'yt:videoId'),
		kind,
		title: pick(e, 'media:title') || pick(e, 'title'),
		published: pick(e, 'published'),
		description: pick(e, 'media:description'),
	}));
}

async function fetchFeed(prefix, kind, timeoutMs) {
	const res = await fetch(feedUrl(prefix), { signal: AbortSignal.timeout(timeoutMs) });
	if (!res.ok) throw new Error(`YouTube RSS ${prefix} ${res.status}`);
	return parseFeed(await res.text(), kind);
}

export async function fetchChannel(timeoutMs = 8000) {
	const [videos, shorts] = await Promise.all([
		fetchFeed('UULF', 'video', timeoutMs),
		fetchFeed('UUSH', 'short', timeoutMs),
	]);
	return [...videos, ...shorts];
}

/** 같은 id는 새로 받은 것을 쓰고, 피드에서 밀려난 옛 영상은 그대로 남긴다. 최신순. */
export function mergeVideos(base, fresh) {
	const map = new Map(base.map((v) => [v.id, v]));
	fresh.forEach((v) => v.id && map.set(v.id, v));
	return [...map.values()].sort((a, b) => b.published.localeCompare(a.published));
}
