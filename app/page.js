'use client';
import { useEffect, useState } from 'react';

const PARTS = [
  ['role', 'R', 'Role'], ['task', 'T', 'Task'], ['context', 'C', 'Context'],
  ['constraint', 'C', 'Constraint'], ['output', 'O', 'Output'],
];
const EXAMPLES = ['Caption jualan kopi susu', 'Rencana belajar Next.js 30 hari', 'Email minta perpanjangan deadline'];
const STORE = 'rtcco-history';
const compose = (r) => PARTS.map(([k, , name]) => `# ${name}\n${r[k]}`).join('\n\n');

export default function Page() {
  const [idea, setIdea] = useState('');
  const [lang, setLang] = useState('id');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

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

  async function generate() {
    if (busy || idea.trim().length < 3) return;
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idea, lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
      saveHistory([{ idea, result: data }, ...history].slice(0, 8));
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

  const shine = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`);
  };

  return (
    <main>
      <header>
        <h1>RTCCO Prompt Maker</h1>
        <p>Tulis ide singkat, dapatkan prompt yang terstruktur.</p>
      </header>

      <section className="glass" onPointerMove={shine}>
        <label htmlFor="idea">Ide prompt kamu</label>
        <textarea id="idea" rows={4} maxLength={2000} value={idea}
          placeholder="Contoh: buatkan caption jualan kopi"
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(); }} />
        <small>{idea.length}/2000</small>
        <div className="row">
          {EXAMPLES.map((x) => <button key={x} className="chip" onClick={() => setIdea(x)}>{x}</button>)}
        </div>
        <div className="row between">
          <div className="segment" role="group" aria-label="Bahasa hasil">
            {[['id', 'Indonesia'], ['en', 'English']].map(([v, t]) => (
              <button key={v} aria-pressed={lang === v} onClick={() => setLang(v)}>{t}</button>
            ))}
          </div>
          <button className="primary" onClick={generate} disabled={busy || idea.trim().length < 3}>
            {busy ? 'Menyusun prompt…' : 'Buat prompt'}
          </button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {result && (
        <section className="glass" onPointerMove={shine} aria-live="polite">
          <h2>Hasil (bisa diedit)</h2>
          {PARTS.map(([k, letter, name]) => (
            <details key={k} open>
              <summary><b>{letter}</b>{name}</summary>
              <textarea aria-label={name} rows={4} value={result[k]}
                onChange={(e) => setResult({ ...result, [k]: e.target.value })} />
              <button onClick={() => copy(k, result[k])}>{copied === k ? 'Tersalin' : `Salin ${name}`}</button>
            </details>
          ))}
          <div className="row">
            <button className="primary" onClick={() => copy('all', compose(result))}>{copied === 'all' ? 'Tersalin' : 'Salin semua'}</button>
            <button onClick={download}>Unduh .txt</button>
            <button onClick={() => { setResult(null); setIdea(''); }}>Mulai baru</button>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="history">
          <h2>Riwayat di perangkat ini</h2>
          {history.map((h, i) => (
            <button key={i} onClick={() => { setIdea(h.idea); setResult(h.result); scrollTo({ top: 0 }); }}>{h.idea}</button>
          ))}
          <button className="chip" onClick={() => saveHistory([])}>Hapus riwayat</button>
        </section>
      )}
    </main>
  );
}
