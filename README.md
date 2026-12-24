# RTCCO Prompt Maker

Ubah ide singkat jadi prompt berstruktur Role, Task, Context, Constraint, Output memakai Gemini. Dibuat dengan Next.js.

Bisa pilih jenis tugas, isi detail (audiens, gaya, teknologi), dan lampirkan sampai 4 referensi: gambar, PDF, atau file teks. Gambar diperkecil di browser sebelum dikirim.

Tes: `npm test`.

## Deploy ke Vercel
1. Buat API key di https://aistudio.google.com/apikey
2. Push folder ini ke GitHub, lalu import di Vercel.
3. Di Vercel: Settings > Environment Variables, tambahkan `GEMINI_API_KEY` (tandai **Sensitive**). Opsional: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`).
4. Deploy. Jika variabel ditambahkan setelah deploy, lakukan Redeploy.

## Jalankan lokal (opsional)
`npm install`, buat `.env.local` berisi `GEMINI_API_KEY=...` (sudah diabaikan git), lalu `npm run dev`.

## Keamanan
- Key hanya dibaca di server. Jangan pernah memakai awalan `NEXT_PUBLIC_`.
- Rate limit di kode hanya per instance. Untuk situs publik, tambahkan juga aturan rate limit di Vercel Firewall untuk path `/api/generate`, dan pantau kuota atau batas biaya Gemini.
- Cek origin mencegah situs lain memakai API ini dari browser, tetapi tidak menahan bot atau skrip.
- Jika key pernah ter-commit, segera hapus key itu dan buat yang baru.
- Ide yang diketik dan file referensi dikirim ke Google Gemini. Jangan masukkan data rahasia.
