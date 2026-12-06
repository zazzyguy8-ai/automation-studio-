/**
 * The Google Sheets transport.
 *
 * Signed in as a service account, which is the only arrangement that works for
 * a job that runs daily with nobody at the keyboard: you share the sheet with
 * the service account's address the same way you would share it with a person,
 * and it loses access the moment you unshare it.
 *
 * No googleapis dependency. Two REST endpoints and an RS256 assertion are the
 * whole integration, and a dependency that pulls in a hundred packages to do
 * that is a dependency that has to be audited for the rest of the project's
 * life.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { columnIndex, type SheetData, type SheetTransport } from './transport';
import type { CellUpdate } from './sheet';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
/** Write access, because writing the verdict columns is the job. */
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

export interface ServiceAccount {
  client_email: string;
  private_key: string;
}

/** Spreadsheet id as it appears in the sheet's own URL. */
export function spreadsheetIdFrom(input: string): string {
  const match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : input.trim();
}

/**
 * The credentials, or the reason there are none.
 *
 * Returns problems rather than throwing so the CLI can say what to fix before
 * it has done any work, in the same shape as the sender configuration check.
 */
export function sheetConfigProblems(): string[] {
  const problems: string[] = [];
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  if (!json && !file) {
    problems.push(
      'Neither GOOGLE_SERVICE_ACCOUNT_JSON nor GOOGLE_SERVICE_ACCOUNT_FILE is set - '
      + 'there is no account to read the sheet as.',
    );
    return problems;
  }
  try {
    const sa = serviceAccountFromEnv();
    if (!sa.client_email) problems.push('The service account JSON has no client_email.');
    if (!sa.private_key.includes('PRIVATE KEY')) problems.push('The service account JSON has no private_key.');
  } catch (err) {
    problems.push(`The service account credentials could not be read: ${(err as Error).message}`);
  }
  return problems;
}

export function serviceAccountFromEnv(): ServiceAccount {
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  const raw = file ? readFileSync(file, 'utf8') : (process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '');
  if (!raw.trim()) throw new Error('no service account credentials configured');
  // Base64 is common because a JSON blob with newlines in it survives almost no
  // deployment pipeline intact.
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const parsed = JSON.parse(text) as Partial<ServiceAccount>;
  return {
    client_email: parsed.client_email ?? '',
    // The same newline problem, from the other direction.
    private_key: (parsed.private_key ?? '').replace(/\\n/g, '\n'),
  };
}

const b64url = (input: string | Buffer) =>
  Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The signed assertion Google exchanges for an access token. */
export function signAssertion(sa: ServiceAccount, nowSeconds: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
}

/** 0 -> A, 25 -> Z, 26 -> AA. Sheets ranges are not zero-indexed and not decimal. */
export function a1Column(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** A tab name goes inside single quotes, and its own quotes double. */
export function quoteTab(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'`;
}

export interface GoogleSheetOptions {
  spreadsheetId: string;
  tab?: string;
  credentials?: ServiceAccount;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export class GoogleSheetTransport implements SheetTransport {
  private readonly id: string;
  private readonly tab: string;
  private readonly credentials: ServiceAccount;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private token: { value: string; expires_at: number } | null = null;

  constructor(opts: GoogleSheetOptions) {
    this.id = spreadsheetIdFrom(opts.spreadsheetId);
    this.tab = opts.tab ?? process.env.SHEET_TAB ?? 'Leads';
    this.credentials = opts.credentials ?? serviceAccountFromEnv();
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.now = opts.now ?? (() => Date.now());
  }

  describe() { return `google sheet ${this.id} tab ${this.tab}`; }

  private async accessToken(): Promise<string> {
    const nowSeconds = Math.floor(this.now() / 1000);
    // A minute of slack, so a token never expires between being checked and used.
    if (this.token && this.token.expires_at > nowSeconds + 60) return this.token.value;

    const res = await this.fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: signAssertion(this.credentials, nowSeconds),
      }).toString(),
    });
    const body = await res.text();
    if (!res.ok) throw new Error(`Google refused the service account (HTTP ${res.status}): ${body.slice(0, 300)}`);
    const parsed = JSON.parse(body) as { access_token?: string; expires_in?: number };
    if (!parsed.access_token) throw new Error('Google returned no access token');
    this.token = { value: parsed.access_token, expires_at: nowSeconds + (parsed.expires_in ?? 3600) };
    return this.token.value;
  }

  private async call(path: string, init: RequestInit = {}): Promise<unknown> {
    const res = await this.fetchImpl(`${SHEETS}/${this.id}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        authorization: `Bearer ${await this.accessToken()}`,
        'content-type': 'application/json',
      },
    });
    const text = await res.text();
    if (!res.ok) {
      // 403 here is almost always one thing, and saying so saves an hour.
      const hint = res.status === 403
        ? ` Share the sheet with ${this.credentials.client_email} as an Editor.`
        : '';
      throw new Error(`Sheets API ${init.method ?? 'GET'} ${path} failed (HTTP ${res.status}):${hint} ${text.slice(0, 300)}`);
    }
    return text ? JSON.parse(text) : {};
  }

  async read(): Promise<SheetData> {
    const range = encodeURIComponent(`${quoteTab(this.tab)}!A1:ZZ`);
    const body = await this.call(`/values/${range}?majorDimension=ROWS`) as { values?: string[][] };
    // Sheets omits trailing empty cells, so rows come back ragged. Everything
    // downstream reads cells by header index and tolerates short rows.
    const [header = [], ...rows] = body.values ?? [];
    return { header, rows: rows.filter((r) => r.some((c) => (c ?? '').trim() !== '')) };
  }

  async addColumns(names: string[]): Promise<SheetData> {
    const { header, rows } = await this.read();
    const data = names.map((name, i) => ({
      range: `${quoteTab(this.tab)}!${a1Column(header.length + i)}1`,
      values: [[name]],
    }));
    await this.call('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ valueInputOption: 'RAW', data }),
    });
    return { header: [...header, ...names], rows };
  }

  async apply(updates: CellUpdate[]): Promise<number> {
    if (updates.length === 0) return 0;
    const { header } = await this.read();
    const data = updates.map((u) => ({
      range: `${quoteTab(this.tab)}!${a1Column(columnIndex(header, u.column))}${u.line}`,
      // RAW, never USER_ENTERED: a why that starts with "=" or "+" must land in
      // the cell as text and not as a formula the operator has to debug.
      values: [[u.value]],
    }));
    await this.call('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ valueInputOption: 'RAW', data }),
    });
    return updates.length;
  }
}
