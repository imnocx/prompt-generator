import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, LIMITS } from '../lib/request.mjs';

const ok = (extra) => buildRequest({ idea: 'landing page kopi', ...extra });

test('ide terlalu pendek ditolak', () => assert.ok(buildRequest({ idea: 'a' }).error));
test('detail dan jenis masuk ke permintaan', () => {
  const r = ok({ type: 'ui', style: 'gelap', lang: 'en' });
  assert.match(r.system, /Website \/ UI/);
  assert.match(r.system, /English/);
  assert.match(r.parts[0].text, /Style or tone: gelap/);
});
test('gambar dan teks referensi diteruskan', () => {
  const r = ok({ refs: [{ name: 'a.jpg', mime: 'image/jpeg', data: 'QUJD' }, { name: 'b.css', text: 'a{}' }] });
  assert.equal(r.parts.length, 5);
  assert.deepEqual(r.parts[2].inlineData, { mimeType: 'image/jpeg', data: 'QUJD' });
});
test('referensi buruk ditolak', () => {
  assert.ok(ok({ refs: [{ mime: 'image/svg+xml', data: 'QUJD' }] }).error);
  assert.ok(ok({ refs: [{ mime: 'image/png', data: '<x>' }] }).error);
  assert.ok(ok({ refs: Array(5).fill({ text: 'a' }) }).error);
  assert.ok(ok({ refs: [{ mime: 'image/png', data: 'A'.repeat(LIMITS.data + 1) }] }).error);
  assert.ok(ok({ refs: 'x' }).error);
});
test('type aneh jatuh ke umum', () => assert.match(ok({ type: '__proto__' }).system, /Task type: Umum/));
