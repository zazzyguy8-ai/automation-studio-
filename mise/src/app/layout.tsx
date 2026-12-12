import type { Metadata } from 'next';
import './globals.css';
import { Nav } from '../components/nav.js';

export const metadata: Metadata = {
  title: 'Mise',
  description: 'Food cost, margin and allergen truth for independent restaurants.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Nav />
          <div className="main">{children}</div>
        </div>
      </body>
    </html>
  );
}
