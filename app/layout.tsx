import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Jaz & Nip | Wedding Memories', description: 'Share your favourite moments from our wedding weekend.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
