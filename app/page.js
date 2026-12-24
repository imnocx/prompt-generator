'use client';
import { useEffect, useRef, useState } from 'react';
import { KEYS, LIMITS, TYPES } from '../lib/request.mjs';

const PARTS = [
  ['Role', 'Keahlian yang harus dipakai AI.'],
  ['Task', 'Langkah kerja bernomor.'],
  ['Context', 'Audiens, tujuan, situasi, dan bahan.'],
  ['Constraint', 'Aturan yang bisa dicek, termasuk yang dihindari.'],
  ['Output', 'Format hasil dan daftar periksanya.'],
].map(([name, hint], i) => ({ key: KEYS[i], name, hint }));
const EXAMPLES = [
  ['ui', 'Landing page kedai kopi dengan menu dan pemesanan WhatsApp'],
  ['kode', 'API Next.js untuk upload foto profil'],
  ['tulisan', 'Email minta perpanjangan deadline'],
  ['gambar', 'Poster konser indie ukuran Instagram'],
];
const FIELDS = [
  ['audience', 'Untuk siapa', 'mahasiswa di Jakarta'],
  ['style', 'Gaya atau nada', 'santai, gelap, editorial'],
  ['tech', 'Teknologi atau format', 'Next.js + Tailwind, 300 kata'],
];
const STORE = 'rtcco-history';
const EMPTY = { idea: '', type: 'ui', depth: 'detail', lang: 'id', audience: '', style: '', tech: '', refNote: '' };
const compose = (r) => PARTS.map((p) => `# ${p.name}\n${r[p.key]}`).join('\n\n');
const size = (ref) => (ref.text ?? ref.data).length;

async function readRef(file) {
  const name = file.name || 'tempelan.png';
  if (/^image\/(png|jpeg|webp)$/.test(file.type)) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale),
    });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG tidak punya transparansi
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.8);
    return { name, mime: 'image/jpeg', data: url.split(',')[1], preview: url };
  }
  if (file.type === 'application/pdf') {
    if (file.size > 2_500_000) throw new Error(`${name}: PDF maksimal 2,5 MB.`);
    const url = await new Promise((done, fail) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.onerror = fail;
      reader.readAsDataURL(file);
    });
    return { name, mime: file.type, data: url.split(',')[1] };
  }
  if (/\.(txt|md|css|html|json|jsx?|tsx?)$/i.test(name)) {
    const text = await file.text();
    if (text.length > LIMITS.text) throw new Error(`${name}: teks maksimal ${LIMITS.text} karakter.`);
    return { name, text };
  }
  throw new Error(`${name}: format tidak didukung. Pakai PNG, JPG, WebP, PDF, atau file teks.`);
}

export default function Page() {
  const [form, setForm] = useState(EMPTY);
  const [refs, setRefs] = useState([]);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [drag, setDrag] = useState(false);
  const sheet = useRef(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const ready = !busy && form.idea.trim().length >= 3;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (Array.isArray(saved)) setHistory(saved.filter((h) => h?.result && typeof h.idea === 'string'));
    } catch {}
  }, []);

  const saveHistory = (next) => {
    setHistory(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
  };

  async function addFiles(list) {
    setError('');
    const added = [];
    for (const file of list) {
      try { added.push(await readRef(file)); }
      catch (e) { setError(e?.message || `${file.name}: tidak bisa dibaca.`); }
    }
    setRefs((old) => {
      const next = [...old];
      for (const ref of added) {
        if (next.length >= LIMITS.files) { setError(`Maksimal ${LIMITS.files} referensi.`); break; }
        if (next.reduce((n, r) => n + size(r), size(ref)) > LIMITS.data) { setError(`${ref.name}: total referensi terlalu besar.`); continue; }
        next.push(ref);
      }
      return next;
    });
  }

  async function generate() {
    if (!ready) return;
    setBusy(true); setError('');
    sheet.current?.scrollIntoView({ block: 'start' });
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, refs: refs.map(({ preview, ...ref }) => ref) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
      saveHistory([{ idea: form.idea, result: data }, ...history].slice(0, 8));
    } catch (e) {
      setError(e instanceof Error && e.name === 'Error' ? e.message : 'Koneksi gagal. Periksa internet lalu coba lagi.');
    } finally { setBusy(false); }
  }

  async function copy(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id); setTimeout(() => setCopied(''), 1500);
    } catch { setError('Tidak bisa menyalin. Pilih teksnya lalu salin manual.'); }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([compose(result)], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: 'prompt-rtcco.txt' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const choice = (key, options, label) => (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button type="button" key={v} aria-pressed={form[key] === v} onClick={() => set(key, v)}>{t}</button>
      ))}
    </div>
  );

  return (
    <main
      onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles([...e.clipboardData.files]); } }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles([...e.dataTransfer.files]); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(); }}
    >
      <div className="compose">
        <header>
          <h1>Ide mentah masuk, <span>prompt rinci</span> keluar.</h1>
          <p>RTCCO Prompt Maker menyusun Role, Task, Context, Constraint, dan Output dari ide dan referensimu.</p>
        </header>

        <label className="field">
          <b>Mau bikin apa?</b>
          <textarea rows={4} maxLength={2000} value={form.idea} placeholder="Contoh: halaman portofolio fotografer pernikahan"
            onChange={(e) => set('idea', e.target.value)} />
          <small>{form.idea.length}/2000</small>
        </label>
        <div className="examples">
          <span>Coba:</span>
          {EXAMPLES.map(([type, idea]) => (
            <button type="button" key={type} onClick={() => setForm((f) => ({ ...f, type, idea }))}>{idea}</button>
          ))}
        </div>

        <div className="field">
          <b>Jenis tugas</b>
          {choice('type', Object.entries(TYPES).map(([v, t]) => [v, t.label]), 'Jenis tugas')}
        </div>

        <div className="field">
          <b>Referensi <i>(opsional)</i></b>
          <label className={drag ? 'drop over' : 'drop'}>
            <input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf,.txt,.md,.css,.html,.json,.js,.jsx,.ts,.tsx"
              onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
            <strong>Pilih file, seret ke sini, atau tempel screenshot</strong>
            <span>Contoh UI, moodboard, PDF brief, atau kode. Maksimal {LIMITS.files} file.</span>
          </label>
          {refs.length > 0 && (
            <ul className="refs">
              {refs.map((r, i) => (
                <li key={i}>
                  {r.preview ? <img src={r.preview} alt="" width="56" height="56" /> : <span aria-hidden="true">{r.name.split('.').pop()}</span>}
                  <span className="name">{r.name}</span>
                  <button type="button" aria-label={`Hapus ${r.name}`} onClick={() => setRefs(refs.filter((_, j) => j !== i))}>Hapus</button>
                </li>
              ))}
            </ul>
          )}
          {refs.length > 0 && (
            <input type="text" aria-label="Yang ditiru dari referensi" maxLength={500} value={form.refNote}
              placeholder="Yang mau ditiru: warnanya, susunan hero, bentuk kartu…" onChange={(e) => set('refNote', e.target.value)} />
          )}
        </div>

        <details>
          <summary>Tambah detail biar makin spesifik</summary>
          {FIELDS.map(([k, label, hint]) => (
            <label className="field" key={k}>
              <b>{label}</b>
              <input type="text" maxLength={300} value={form[k]} placeholder={hint} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
        </details>

        <div className="options">
          {choice('depth', [['ringkas', 'Ringkas'], ['detail', 'Detail']], 'Panjang prompt')}
          {choice('lang', [['id', 'Indonesia'], ['en', 'English']], 'Bahasa hasil')}
        </div>

        <button type="button" className="go" onClick={generate} disabled={!ready}>{busy ? 'Menyusun prompt…' : 'Buat prompt'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      <section className="sheet" ref={sheet} aria-label="Hasil prompt" aria-busy={busy}>
        <p className="status" role="status">
          {busy ? 'Sedang menyusun, bisa sampai satu menit.' : result ? 'Siap. Semua bagian bisa diedit.' : 'Hasilmu akan mengisi lima bagian ini.'}
        </p>
        <ol className={busy ? 'busy' : ''}>
          {PARTS.map((p) => (
            <li key={p.key} className={result ? 'filled' : ''}>
              <b aria-hidden="true">{p.name[0]}</b>
              <div>
                <div className="head">
                  <h2>{p.name}</h2>
                  {result && <button type="button" onClick={() => copy(p.key, result[p.key])}>{copied === p.key ? 'Tersalin' : 'Salin'}</button>}
                </div>
                {result
                  ? <textarea aria-label={p.name} rows={4} value={result[p.key]} disabled={busy} onChange={(e) => setResult({ ...result, [p.key]: e.target.value })} />
                  : <p>{p.hint}</p>}
              </div>
            </li>
          ))}
        </ol>
        {result && (
          <div className="actions">
            <button type="button" className="main" onClick={() => copy('all', compose(result))}>{copied === 'all' ? 'Tersalin' : 'Salin semua'}</button>
            <button type="button" onClick={download}>Unduh .txt</button>
            <button type="button" disabled={busy} onClick={() => { setResult(null); setForm(EMPTY); setRefs([]); }}>Mulai baru</button>
          </div>
        )}
        {history.length > 0 && (
          <details className="history">
            <summary>Riwayat di perangkat ini ({history.length})</summary>
            {history.map((h, i) => (
              <button type="button" key={i} disabled={busy} onClick={() => { set('idea', h.idea); setResult(h.result); }}>{h.idea}</button>
            ))}
            <button type="button" onClick={() => saveHistory([])}>Hapus riwayat</button>
          </details>
        )}
      </section>
    </main>
  );
}
