// 채널 RSS를 받아 src/data/youtube.json 스냅샷을 갱신한다.
// RSS는 최신 15개만 주므로, 오래된 영상이 목록에서 빠지지 않도록 가끔 실행해 커밋한다.
import { readFile, writeFile } from 'node:fs/promises';
import { fetchChannel, mergeVideos } from '../src/lib/youtube-feed.mjs';

const path = new URL('../src/data/youtube.json', import.meta.url);
const base = JSON.parse(await readFile(path, 'utf8').catch(() => '[]'));
const merged = mergeVideos(base, await fetchChannel());
await writeFile(path, `${JSON.stringify(merged, null, '\t')}\n`);
const count = (k) => merged.filter((v) => v.kind === k).length;
console.log(`영상 ${count('video')}편, 쇼츠 ${count('short')}편 (${merged.length - base.length >= 0 ? '+' : ''}${merged.length - base.length})`);
