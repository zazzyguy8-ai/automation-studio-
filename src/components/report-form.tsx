'use client';

import { useMemo, useState } from 'react';
import { parseCallLog, type ParseResult } from '@/lib/responder/calllog';
import { defaultHours } from '@/lib/responder/hours';
import { buildCallReport, DEFAULT_VALUE } from '@/lib/responder/report';

/**
 * Everything here runs in the browser on purpose.
 *
 * The file holds the phone numbers of someone else's customers. Parsing it
 * client-side means it is never uploaded, which is both the right default and
 * a sentence worth being able to say out loud while standing in the workshop:
 * "tento súbor neopustí váš počítač".
 */

function toMinutes(value: string): number | null {
  const m = value.trim().match(/^(\d{1,2})[:.](\d{2})$/) ?? value.trim().match(/^(\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  return h > 23 || min > 59 ? null : h * 60 + min;
}

export function ReportForm() {
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [weekOpen, setWeekOpen] = useState('7:30');
  const [weekClose, setWeekClose] = useState('17:00');
  const [satOpen, setSatOpen] = useState('8:00');
  const [satClose, setSatClose] = useState('12:00');
  const [jobValue, setJobValue] = useState(String(DEFAULT_VALUE.avg_job_value_eur));
  const [jobRate, setJobRate] = useState(String(Math.round(DEFAULT_VALUE.job_rate * 100)));
  const [exclude, setExclude] = useState('');
  const [window, setWindow] = useState('24');

  function ingest(text: string, name: string) {
    setFileName(name);
    const result = parseCallLog(text);
    setParsed(result);
    setError(result.calls.length === 0
      ? 'Z tohto súboru sa nedal prečítať ani jeden hovor — pozri dôvody nižšie.'
      : null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      ingest(await file.text(), file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setParsed(null);
    }
  }

  /**
   * One click instead of a file picker.
   *
   * Exists because hunting for a CSV inside the repo is real friction in the
   * only two moments that matter: trying the tool for the first time, and
   * showing a shop owner what the output looks like before asking him to hand
   * over his own call log.
   */
  async function loadExample() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/ukazka-vypis-hovorov.csv');
      if (!res.ok) throw new Error(`ukážka sa nenačítala (HTTP ${res.status})`);
      ingest(await res.text(), 'ukážkový výpis (vymyslené dáta)');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setParsed(null);
    } finally {
      setLoading(false);
    }
  }

  const hours = useMemo(() => [
    ...[0, 1, 2, 3, 4].map((day) => ({ day, open_min: toMinutes(weekOpen), close_min: toMinutes(weekClose) })),
    { day: 5, open_min: toMinutes(satOpen), close_min: toMinutes(satClose) },
    { day: 6, open_min: null, close_min: null },
  ], [weekOpen, weekClose, satOpen, satClose]);

  // Recomputed as the operator types, so the owner's own numbers can go in
  // during the conversation rather than afterwards.
  const report = useMemo(() => {
    if (!parsed || parsed.calls.length === 0) return null;
    return buildCallReport(parsed.calls, {
      hours,
      callback_window_hours: Number(window) || 24,
      exclude: exclude.split(',').map((s) => s.trim()).filter(Boolean),
      value: {
        avg_job_value_eur: Number(jobValue) || 0,
        job_rate: (Number(jobRate) || 0) / 100,
      },
    });
  }, [parsed, hours, jobValue, jobRate, exclude, window]);

  const maxWeekday = report ? Math.max(1, ...report.by_weekday.map((d) => d.missed)) : 1;

  return (
    <>
      <div className="card">
        <div className="row" style={{ gap: 12 }}>
          <button type="button" className="primary" onClick={loadExample} disabled={loading}>
            {loading ? 'Načítavam…' : 'Ukázať na vymyslených dátach'}
          </button>
          <span className="small muted">Nič nehľadaj — klikni a uvidíš, ako to vyzerá.</span>
        </div>

        <h4>Alebo nahraj skutočný výpis</h4>
        <div className="row" style={{ gap: 14 }}>
          <label>
            <div className="small muted">Výpis hovorov (.csv)</div>
            <input type="file" accept=".csv,text/csv,text/plain" onChange={onFile} />
          </label>
          {fileName && <span className="pill">{fileName}</span>}
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>
          Z Androidu napr. cez zálohovaciu aplikáciu na zoznam hovorov. Stačia stĺpce s číslom,
          dátumom a typom hovoru — formát si nástroj rozpozná sám.
        </div>

        <h4>Otváracie hodiny servisu</h4>
        <div className="grid g4">
          <label>
            <div className="small muted">Pon–pia</div>
            <div className="row" style={{ gap: 6 }}>
              <input style={{ width: 70 }} value={weekOpen} onChange={(e) => setWeekOpen(e.target.value)} />
              <span className="muted">–</span>
              <input style={{ width: 70 }} value={weekClose} onChange={(e) => setWeekClose(e.target.value)} />
            </div>
          </label>
          <label>
            <div className="small muted">Sobota</div>
            <div className="row" style={{ gap: 6 }}>
              <input style={{ width: 70 }} value={satOpen} onChange={(e) => setSatOpen(e.target.value)} />
              <span className="muted">–</span>
              <input style={{ width: 70 }} value={satClose} onChange={(e) => setSatClose(e.target.value)} />
            </div>
          </label>
          <label>
            <div className="small muted">Spätný hovor sa ráta do (h)</div>
            <input style={{ width: '100%' }} value={window} onChange={(e) => setWindow(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Vylúčiť čísla (dodávatelia)</div>
            <input style={{ width: '100%' }} value={exclude} onChange={(e) => setExclude(e.target.value)} />
          </label>
        </div>
      </div>

      {error && <div className="banner bad">{error}</div>}

      {parsed && parsed.skipped.length > 0 && (
        <div className="banner warn">
          <strong>{parsed.skipped.length} riadkov sa nedalo prečítať</strong>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }} className="small">
            {parsed.skipped.slice(0, 6).map((s, i) => (
              <li key={i}>riadok {s.line}: {s.reason}</li>
            ))}
          </ul>
        </div>
      )}

      {report && (
        <>
          <div className="grid g4">
            <div className="card stat">
              <div className="n">{report.counted.missed_calls}</div>
              <div className="l">zmeškaných hovorov</div>
            </div>
            <div className="card stat">
              <div className="n">{report.counted.unique_callers}</div>
              <div className="l">rôznych ľudí</div>
            </div>
            <div className="card stat">
              <div className="n" style={{ color: 'var(--bad)' }}>{report.counted.never_called_back}</div>
              <div className="l">nikdy nedostalo spätný hovor</div>
            </div>
            <div className="card stat">
              <div className="n">{report.period.days}</div>
              <div className="l">dní v období</div>
            </div>
          </div>

          <h3>Povedz toto nahlas</h3>
          <div className="card">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {report.headlines.map((h, i) => (
                <li key={i} style={{ marginBottom: 6 }}>{h}</li>
              ))}
            </ul>
          </div>

          <h3>Kedy im unikajú</h3>
          <div className="card">
            <table>
              <tbody>
                {report.by_scenario.map((s) => (
                  <tr key={s.scenario}>
                    <td style={{ width: 70 }}><strong>{s.missed}</strong></td>
                    <td>{s.label}</td>
                    <td className="muted" style={{ width: 70 }}>{Math.round(s.share * 100)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h4>Podľa dňa</h4>
            {report.by_weekday.map((d) => (
              <div className="row" key={d.day} style={{ gap: 10, marginBottom: 3 }}>
                <span className="small muted" style={{ width: 70, flex: 'none' }}>{d.label}</span>
                <span className="small" style={{ width: 28, flex: 'none', textAlign: 'right' }}>{d.missed}</span>
                <span style={{
                  flex: 'none', height: 10, borderRadius: 3, background: 'var(--accent)',
                  width: `${Math.round(d.missed / maxWeekday * 220)}px`,
                }} />
              </div>
            ))}
            <h4>Najhoršie hodiny</h4>
            <div className="row">
              {report.busiest_hours.map((h) => (
                <span className="pill" key={h.hour}>{h.label} — {h.missed}</span>
              ))}
            </div>
          </div>

          {report.worst_callers.length > 0 && (
            <>
              <h3>Kto skúšal a nedovolal sa</h3>
              <div className="card" style={{ overflowX: 'auto' }}>
                <table style={{ minWidth: 420 }}>
                  <thead>
                    <tr><th>Číslo</th><th>Pokusov</th><th>Prvý</th><th>Posledný</th></tr>
                  </thead>
                  <tbody>
                    {report.worst_callers.map((w, i) => (
                      <tr key={i}>
                        <td className="mono">{w.number_masked}</td>
                        <td>{w.missed}×</td>
                        <td className="muted">{w.first_at.slice(0, 10)}</td>
                        <td className="muted">{w.last_at.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="small muted" style={{ marginTop: 8 }}>
                  Čísla sú maskované zámerne — stačí ich rozoznať, netreba ich mať.
                </div>
              </div>
            </>
          )}

          <h3>Čo to mohlo stáť</h3>
          <div className="card">
            <div className="row" style={{ gap: 14, marginBottom: 12 }}>
              <label>
                <div className="small muted">Priemerná zákazka (€)</div>
                <input style={{ width: 110 }} value={jobValue} onChange={(e) => setJobValue(e.target.value)} />
              </label>
              <label>
                <div className="small muted">Koľko % z nich bola zákazka</div>
                <input style={{ width: 110 }} value={jobRate} onChange={(e) => setJobRate(e.target.value)} />
              </label>
              <span className="small muted" style={{ alignSelf: 'flex-end', paddingBottom: 8 }}>
                Spýtaj sa majiteľa a prepíš to pred ním — jeho číslo je lepšie než naše.
              </span>
            </div>
            <div className="estimate">
              <div className="v">{report.value_at_risk.low} – {report.value_at_risk.high} €</div>
              <div className="why">stredná hodnota {report.value_at_risk.base} € · odhad, nie meranie</div>
            </div>
            <h4>Na čom to stojí</h4>
            <ul style={{ margin: 0, paddingLeft: 18 }} className="small muted">
              {report.value_at_risk.assumptions.map((a, i) => <li key={i} style={{ marginBottom: 4 }}>{a}</li>)}
            </ul>
          </div>

          {report.notes.length > 0 && (
            <div className="banner warn">
              <strong>Pozor pri interpretácii</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }} className="small">
                {report.notes.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );
}
