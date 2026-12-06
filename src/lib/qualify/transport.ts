/**
 * How the rows get in and out.
 *
 * The transport knows about cells; it knows nothing about scoring, and the
 * scoring knows nothing about Sheets. That split is what makes the offline CSV
 * run the same run: the only thing that changes between a test and a Tuesday
 * morning is which object is constructed here.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, writeCsv } from './csv';
import type { CellUpdate } from './sheet';

export interface SheetData {
  header: string[];
  rows: string[][];
}

export interface SheetTransport {
  /** Printed by the CLI before a run, so you know what you are about to edit. */
  describe(): string;
  read(): Promise<SheetData>;
  /** Appends headers to the right of the last column. Never reorders. */
  addColumns(names: string[]): Promise<SheetData>;
  apply(updates: CellUpdate[]): Promise<number>;
}

export class ColumnMissingError extends Error {
  constructor(column: string) {
    super(`the sheet has no "${column}" column; run with --init-columns to add ours`);
    this.name = 'ColumnMissingError';
  }
}

/** Maps our column names onto the header the sheet actually has. */
export function columnIndex(header: string[], column: string): number {
  const at = header.findIndex((h) => h.trim().toLowerCase() === column);
  if (at < 0) throw new ColumnMissingError(column);
  return at;
}

export class CsvFileTransport implements SheetTransport {
  constructor(private readonly path: string) {}

  describe() { return `csv ${this.path}`; }

  private async load(): Promise<string[][]> {
    return parseCsv(await readFile(this.path, 'utf8')).filter((r) => r.some((c) => c.trim() !== ''));
  }

  async read(): Promise<SheetData> {
    const [header = [], ...rows] = await this.load();
    return { header, rows };
  }

  async addColumns(names: string[]): Promise<SheetData> {
    const grid = await this.load();
    if (grid.length === 0) throw new Error(`${this.path} is empty - there is no header to extend`);
    grid[0] = [...grid[0], ...names];
    const width = grid[0].length;
    for (let i = 1; i < grid.length; i += 1) {
      while (grid[i].length < width) grid[i].push('');
    }
    await writeFile(this.path, writeCsv(grid), 'utf8');
    return { header: grid[0], rows: grid.slice(1) };
  }

  async apply(updates: CellUpdate[]): Promise<number> {
    if (updates.length === 0) return 0;
    const grid = await this.load();
    const header = grid[0] ?? [];
    for (const u of updates) {
      const at = columnIndex(header, u.column);
      const row = grid[u.line - 1];
      if (!row) throw new Error(`line ${u.line} is past the end of ${this.path}`);
      while (row.length <= at) row.push('');
      row[at] = u.value;
    }
    await writeFile(this.path, writeCsv(grid), 'utf8');
    return updates.length;
  }
}

/**
 * Reads for real, writes nowhere.
 *
 * The default for every run, because the first thing you want to know about a
 * job that edits a shared sheet is what it would have written.
 */
export class DryRunTransport implements SheetTransport {
  readonly recorded: CellUpdate[] = [];
  readonly added: string[] = [];

  constructor(private readonly inner: SheetTransport) {}

  describe() { return `${this.inner.describe()} (dry run - nothing is written)`; }
  read() { return this.inner.read(); }

  async addColumns(names: string[]): Promise<SheetData> {
    this.added.push(...names);
    const { header, rows } = await this.inner.read();
    return { header: [...header, ...names], rows };
  }

  async apply(updates: CellUpdate[]): Promise<number> {
    this.recorded.push(...updates);
    return 0;
  }
}
