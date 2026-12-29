export const REPO_SLUG = 'Xshaw12138/poteto-prompt-studio';
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const ISSUES_URL = `${REPO_URL}/issues`;
export const DEMO_URL = 'https://xshaw12138.github.io/poteto-prompt-studio/';

function parseSemver(input) {
  const cleaned = String(input || '').trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;

  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1;
  }

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i++) {
    const ai = aPre[i];
    const bi = bPre[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const diff = Number(ai) - Number(bi);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ai !== bi) {
      return ai > bi ? 1 : -1;
    }
  }
  return 0;
}

export async function checkLatestRelease(currentVersion, { fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const endpoint = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        currentVersion,
        error: `GitHub API HTTP ${res.status}`,
      };
    }
    const data = await res.json();
    const rawTag = String(data?.tag_name || '').trim();
    if (!rawTag) {
      return {
        ok: false,
        currentVersion,
        error: 'Release tag missing from GitHub response',
      };
    }
    const latestVersion = rawTag.replace(/^v/i, '');
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseUrl: String(data.html_url || `${RELEASES_URL}/latest`),
      publishedAt: String(data.published_at || ''),
      releaseName: String(data.name || rawTag),
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      error: err?.name === 'AbortError' ? 'Request timed out' : String(err?.message || err || 'Network error'),
    };
  } finally {
    clearTimeout(timer);
  }
}
