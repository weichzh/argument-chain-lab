import { surveyVersion } from '../src/lib/surveyBank.js';
import { edition, replies, schedule } from '../src/lib/adaptive/engine.js';
import { version } from '../package.json';

function exact(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function valid(data) {
  if (!exact(data, ['version', 'modelVersion', 'edition', 'consent', 'notes', 'answers', 'rating'])) return false;
  if (data.modelVersion !== surveyVersion || data.version !== version || data.edition !== edition || data.consent !== 1 || typeof data.notes !== 'boolean') return false;
  if (![null, '准确', '遗漏条件', '不符', '无法判断'].includes(data.rating)) return false;
  if (!Array.isArray(data.answers) || !data.answers.length || data.answers.length > 512) return false;
  const answers = Object.create(null);
  for (const row of data.answers) {
    if (!exact(row, data.notes ? ['key', 'reply', 'note'] : ['key', 'reply'])) return false;
    if (typeof row.key !== 'string' || !row.key.includes('/') || row.key.length > 256 || answers[row.key]) return false;
    if (typeof row.reply !== 'string' || !Object.hasOwn(replies, row.reply)) return false;
    if (data.notes && (typeof row.note !== 'string' || row.note.length > 360)) return false;
    answers[row.key] = { reply: row.reply, note: row.note ?? '' };
  }
  const { rows, firstComplete } = schedule(answers);
  return firstComplete && rows.length === data.answers.length && rows.every((row, i) => row.key === data.answers[i].key);
}

export default {
  async scheduled(_, env) {
    await env.DB.prepare('DELETE FROM responses WHERE expires <= unixepoch()').run();
  },
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/v1/responses' || request.headers.get('Origin') !== env.ALLOWED_ORIGIN) {
      return new Response(null, { status: 403 });
    }
    const headers = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, DELETE',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    };
    const result = status => new Response(null, { status, headers });
    if (request.method === 'OPTIONS') return result(204);
    if (!['POST', 'DELETE'].includes(request.method)) return result(405);
    if (request.headers.get('Content-Type') !== 'application/json') return result(415);
    const key = request.method + '/' + (request.headers.get('CF-Connecting-IP') || 'local');
    if (!(await env.LIMIT.limit({ key })).success) return result(429);
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size > 1500000) return result(413);
    const body = await request.json().catch(() => null);
    const remove = request.method === 'DELETE';
    if (!exact(body, remove ? ['receipt'] : ['receipt', 'data']) || typeof body.receipt !== 'string'
      || !/^[a-f0-9]{64}$/.test(body.receipt)) return result(400);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.receipt));
    const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    if (!remove && !valid(body.data)) return result(422);
    try {
      if (remove) {
        await env.DB.prepare('UPDATE responses SET payload = NULL WHERE receipt_hash = ?').bind(hash).run();
        return result(204);
      }
      const payload = JSON.stringify(body.data);
      const row = await env.DB.prepare(`INSERT INTO responses(receipt_hash, payload) VALUES (?, ?)
        ON CONFLICT(receipt_hash) DO UPDATE SET payload = excluded.payload
        WHERE responses.payload = excluded.payload RETURNING receipt_hash`).bind(hash, payload).first();
      return result(row ? 204 : 409);
    } catch {
      return result(503);
    }
  },
};
