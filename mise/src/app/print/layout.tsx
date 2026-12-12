import './print.css';

/**
 * Print pages deliberately escape the application shell: no navigation, no
 * links, white paper, black ink. What is on screen is what comes out of the
 * printer.
 */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="print-root">{children}</div>;
}
