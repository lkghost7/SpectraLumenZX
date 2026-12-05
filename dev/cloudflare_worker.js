// Cloudflare Worker — приём баг-репортов и пожеланий из Spectra Lumen ZX
// и запись прямо в GitHub: feedback/bugs.md и feedback/wishes.md.
//
// Настройка (1 раз, 2 минуты):
// 1. Зайдите на https://dash.cloudflare.com -> Workers & Pages -> Create Worker.
// 2. Вставьте весь этот код и нажмите Deploy.
// 3. В Settings -> Variables and Secrets добавьте:
//    - GITHUB_TOKEN (Secret) — Fine-Grained Personal Access Token с правом Contents: Read and write
//      ТОЛЬКО для репозитория lkghost7/SpectraLumenZX.
//    - GITHUB_REPO (Text, опционально) — по умолчанию "lkghost7/SpectraLumenZX".
//    - GITHUB_BRANCH (Text, опционально) — по умолчанию "main".
// 4. Скопируйте URL воркера (например https://slzx-feedback.xxx.workers.dev)
//    и впишите его в ZX/updates/config.json -> "feedback_url", затем запустите publish.cmd.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

function clean(s, max) {
  return String(s == null ? '' : s).replace(/\r\n?/g, '\n').trim().slice(0, max);
}

function formatEntry(kind, body) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const ver = clean(body.version, 32) || '?';
  const os = clean(body.os, 64) || '?';
  const author = clean(body.author, 80) || 'Аноним';
  const game = clean(body.game, 120);
  const text = clean(body.text, 4000);
  const log = kind === 'bug' ? clean(body.log, 2500) : '';

  const icon = kind === 'bug' ? '🐞' : '💡';
  const meta = [`v${ver}`, os, author];
  if (game) meta.push(`игра: ${game}`);

  let md = `\n### ${icon} ${now} · ${meta.join(' · ')}\n\n${text}\n`;
  if (log) {
    md += `\n<details><summary>crash.log</summary>\n\n\`\`\`\n${log}\n\`\`\`\n</details>\n`;
  }
  md += '\n---\n';
  return md;
}

async function prependMarkdown(env, filePath, headerText, entryMd, commitMsg) {
  const repo = env.GITHUB_REPO || 'lkghost7/SpectraLumenZX';
  const branch = env.GITHUB_BRANCH || 'main';
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'SpectraLumenZX-Feedback-Worker',
    'Content-Type': 'application/json',
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    let sha = undefined;
    let current = '';

    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const data = await getRes.json();
      sha = data.sha;
      current = data.content ? fromBase64Utf8(data.content) : '';
    } else if (getRes.status !== 404) {
      const errText = await getRes.text();
      throw new Error(`GitHub GET ${getRes.status}: ${errText.slice(0, 200)}`);
    }

    let next;
    const marker = '\n---\n';
    const idx = current.indexOf(marker);
    if (idx >= 0) {
      next = current.slice(0, idx + marker.length) + entryMd + current.slice(idx + marker.length);
    } else if (current.trim()) {
      next = current.trimEnd() + '\n\n---\n' + entryMd;
    } else {
      next = headerText + entryMd;
    }

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: commitMsg,
        content: toBase64Utf8(next),
        branch,
        ...(sha ? { sha } : {}),
      }),
    });

    if (putRes.ok) return true;
    if (putRes.status === 409 && attempt === 0) continue; // параллельная запись — повторяем
    const errText = await putRes.text();
    throw new Error(`GitHub PUT ${putRes.status}: ${errText.slice(0, 200)}`);
  }
  return false;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'GET') return json({ ok: true, service: 'SpectraLumenZX Feedback' });
    if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);
    if (!env.GITHUB_TOKEN) return json({ ok: false, error: 'Worker GITHUB_TOKEN is not configured' }, 500);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'Invalid JSON' }, 400);
    }

    const kind = body.type === 'wish' ? 'wish' : 'bug';
    const text = clean(body.text, 4000);
    if (text.length < 3) return json({ ok: false, error: 'Текст слишком короткий' }, 400);

    const isBug = kind === 'bug';
    const filePath = isBug ? 'feedback/bugs.md' : 'feedback/wishes.md';
    const headerText = isBug
      ? '# Баг-репорты — Spectra Lumen ZX\n\nНовые сообщения от пользователей добавляются автоматически сверху.\n\n---\n'
      : '# Пожелания и идеи — Spectra Lumen ZX\n\nНовые пожелания от пользователей добавляются автоматически сверху.\n\n---\n';
    const entryMd = formatEntry(kind, body);
    const shortTitle = text.split('\n')[0].slice(0, 50);
    const commitMsg = `${isBug ? 'bug' : 'wish'}: ${shortTitle}`;

    try {
      await prependMarkdown(env, filePath, headerText, entryMd, commitMsg);
      return json({ ok: true });
    } catch (err) {
      return json({ ok: false, error: String(err.message || err) }, 502);
    }
  },
};
