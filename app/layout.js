import './globals.css';

export const metadata = { title: 'RTCCO Prompt Maker', description: 'Ubah ide singkat jadi prompt terstruktur.' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function Layout({ children }) {
  return <html lang="id"><body>{children}</body></html>;
}
