// GitHub Releases 업데이트 도우미 (main 프로세스 전용, 의존성 없음)
const { net } = require('electron');
const fs = require('fs');
const crypto = require('crypto');

const SETUP_ASSET = /^XmasTreeMate-Setup.*\.exe$/i;

function verParts(v) {
  return String(v || '')
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((n) => parseInt(n, 10) || 0);
}
function newerThan(a, b) {
  const x = verParts(a);
  const y = verParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// 최신 릴리스 정보 → { version, page, notes, asset: {url,size,digest,name} | null }
async function fetchLatest(repo, ua) {
  const res = await net.fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': ua },
    cache: 'no-store',
  });
  if (res.status === 404) throw new Error('아직 GitHub에 올라온 버전이 없어요.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub 확인 횟수 제한에 걸렸어요. 한 시간쯤 뒤에 다시 해 주세요.');
  if (!res.ok) throw new Error(`GitHub 응답 오류 (${res.status})`);
  const rel = await res.json();
  const version = String(rel.tag_name || '').replace(/^v/i, '');
  const page = /^https:\/\/github\.com\//.test(rel.html_url || '') ? rel.html_url : `https://github.com/${repo}/releases/latest`;
  const a = (rel.assets || []).find((x) => SETUP_ASSET.test(x.name || ''));
  // 이 저장소의 릴리스 파일 주소만 받는다
  const ok = a && String(a.browser_download_url || '').startsWith(`https://github.com/${repo}/releases/download/`);
  return {
    version,
    page,
    notes: String(rel.body || '').slice(0, 800),
    asset: ok ? { url: a.browser_download_url, size: a.size || 0, digest: String(a.digest || ''), name: a.name } : null,
  };
}

// 내려받으면서 sha256 계산 → 크기·해시가 릴리스 정보와 다르면 지우고 실패
async function downloadVerified(url, file, { ua, size = 0, digest = '', onProgress } = {}) {
  const res = await net.fetch(url, { headers: { 'User-Agent': ua }, cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error(`다운로드에 실패했어요 (${res.status})`);
  const total = Number(res.headers.get('content-length')) || size || 0;
  const hash = crypto.createHash('sha256');
  const out = fs.createWriteStream(file);
  const reader = res.body.getReader();
  let got = 0;
  let last = 0;
  try {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        hash.update(buf);
        got += buf.length;
        if (!out.write(buf)) await new Promise((r) => out.once('drain', r));
        const now = Date.now();
        if (onProgress && now - last > 150) {
          last = now;
          onProgress(total ? Math.min(1, got / total) : 0);
        }
      }
    } finally {
      await new Promise((r) => out.end(r));
    }
    if (size && got !== size) throw new Error('받은 파일 크기가 맞지 않아요. 다시 해 주세요.');
    const sha = hash.digest('hex');
    const want = /^sha256:([0-9a-f]{64})$/i.exec(digest);
    if (want && want[1].toLowerCase() !== sha) throw new Error('받은 파일 검증(sha256)에 실패했어요. 다시 해 주세요.');
    return { bytes: got, sha256: sha, verified: !!want };
  } catch (e) {
    try {
      fs.unlinkSync(file);
    } catch {}
    throw e;
  }
}

module.exports = { newerThan, fetchLatest, downloadVerified, SETUP_ASSET };
