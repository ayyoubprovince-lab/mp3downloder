import { Geist } from 'next/font/google';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });

export const metadata = {
  title: 'MP3Juice — Free YouTube to MP3 Converter',
  description:
    'Convert YouTube videos to MP3 for free. Choose 128kbps or 320kbps quality. No signup required. Processed entirely in your browser.',
  keywords: ['mp3 converter', 'youtube to mp3', 'free mp3 downloader', 'mp3juice'],
  openGraph: {
    title: 'MP3Juice — Free YouTube to MP3 Converter',
    description: 'Convert YouTube videos to MP3 instantly. Free, private, no server upload.',
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={geist.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
