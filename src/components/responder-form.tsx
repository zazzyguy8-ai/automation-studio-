'use client';

import { useMemo, useState } from 'react';
import type { ResponderPlan } from '@/lib/responder/types';
import { SCENARIO_LABELS, TONE_LABELS, TRADES, TRADE_LABELS } from '@/lib/responder/types';

/** "7:30" -> 450. Empty or unparseable -> null, which means "closed". */
function toMinutes(value: string): number | null {
  const m = value.trim().match(/^(\d{1,2})[:.](\d{2})$/) ?? value.trim().match(/^(\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function CopyButton({ text, label = 'Kopírovať' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? 'Skopírované' : label}
    </button>
  );
}

const segPill = (segments: number) =>
  segments <= 1 ? 'good' : segments === 2 ? 'warn' : 'bad';

export function ResponderForm() {
  const [name, setName] = useState('Autoservis Hronec');
  const [trade, setTrade] = useState<string>('autoservis');
  const [city, setCity] = useState('Brezno');
  const [phone, setPhone] = useState('0905 123 456');
  const [owner, setOwner] = useState('');
  const [device, setDevice] = useState('android');
  const [callback, setCallback] = useState('do hodiny');
  const [emergency, setEmergency] = useState('');
  const [link, setLink] = useState('');
  const [exclude, setExclude] = useState('');
  const [delay, setDelay] = useState('30');

  const [weekOpen, setWeekOpen] = useState('7:30');
  const [weekClose, setWeekClose] = useState('17:00');
  const [satOpen, setSatOpen] = useState('8:00');
  const [satClose, setSatClose] = useState('12:00');
  const [sunOpen, setSunOpen] = useState('');
  const [sunClose, setSunClose] = useState('');

  const [holFrom, setHolFrom] = useState('2026-12-23');
  const [holTo, setHolTo] = useState('2027-01-03');
  const [holReopen, setHolReopen] = useState('2027-01-04');
  const [useHoliday, setUseHoliday] = useState(true);

  const [buildFee, setBuildFee] = useState('200');
  const [monthlyFee, setMonthlyFee] = useState('120');
  const [monthlyFrom, setMonthlyFrom] = useState('2027-02-01');
  const [withClaude, setWithClaude] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Array<{ path: string; message: string }>>([]);
  const [plan, setPlan] = useState<ResponderPlan | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  /** scenario -> the exact text the operator picked. */
  const [chosen, setChosen] = useState<Record<string, string>>({});

  const hours = useMemo(() => [
    ...[0, 1, 2, 3, 4].map((day) => ({ day, open_min: toMinutes(weekOpen), close_min: toMinutes(weekClose) })),
    { day: 5, open_min: toMinutes(satOpen), close_min: toMinutes(satClose) },
    { day: 6, open_min: toMinutes(sunOpen), close_min: toMinutes(sunClose) },
  ], [weekOpen, weekClose, satOpen, satClose, sunOpen, sunClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields([]);
    setPlan(null);
    try {
      const res = await fetch('/api/responder', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name, trade, city, phone,
          owner_first_name: owner || null,
          device,
          hours,
          holiday: useHoliday ? { from: holFrom, to: holTo, reopen_on: holReopen } : null,
          callback_promise: callback,
          emergency_phone: emergency || null,
          link: link || null,
          excluded_numbers: exclude.split(',').map((s) => s.trim()).filter(Boolean),
          delay_seconds: Number(delay) || 30,
          build_fee_eur: Number(buildFee) || 0,
          monthly_fee_eur: Number(monthlyFee) || 0,
          monthly_starts_on: monthlyFrom || null,
          with_claude: withClaude,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFields(data.fields ?? []);
        throw new Error(data.error ?? 'nepodarilo sa vytvoriť plán');
      }
      setPlan(data.plan);
      setNotes(data.notes ?? []);
      setChosen(data.plan.selected ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  /** The rule with the operator's current picks substituted in. */
  const liveRule = useMemo(() => {
    if (!plan) return null;
    return {
      ...plan.rule,
      messages: plan.rule.messages.map((m) => ({ ...m, text: chosen[m.scenario] ?? m.text })),
    };
  }, [plan, chosen]);

  const scenarios = plan ? [...new Set(plan.variants.map((v) => v.scenario))] : [];

  return (
    <>
      <form className="card" onSubmit={submit}>
        <h4 style={{ marginTop: 0 }}>Servis</h4>
        <div className="grid g4">
          <label>
            <div className="small muted">Názov (ide do každej SMS)</div>
            <input required style={{ width: '100%' }} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Typ</div>
            <select style={{ width: '100%' }} value={trade} onChange={(e) => setTrade(e.target.value)}>
              {TRADES.map((t) => <option key={t} value={t}>{TRADE_LABELS[t]}</option>)}
            </select>
          </label>
          <label>
            <div className="small muted">Mesto</div>
            <input required style={{ width: '100%' }} value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Firemné číslo</div>
            <input required style={{ width: '100%' }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0905 123 456" />
          </label>
        </div>

        <div className="grid g4" style={{ marginTop: 12 }}>
          <label>
            <div className="small muted">Telefón je</div>
            <select style={{ width: '100%' }} value={device} onChange={(e) => setDevice(e.target.value)}>
              <option value="android">Android</option>
              <option value="iphone">iPhone — nefunguje</option>
              <option value="unknown">neviem</option>
            </select>
          </label>
          <label>
            <div className="small muted">Meno majiteľa (len do skriptu)</div>
            <input style={{ width: '100%' }} value={owner} onChange={(e) => setOwner(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Sľúbená odpoveď</div>
            <input style={{ width: '100%' }} value={callback} onChange={(e) => setCallback(e.target.value)} placeholder="do hodiny" />
          </label>
          <label>
            <div className="small muted">Pauza pred SMS (s)</div>
            <input style={{ width: '100%' }} value={delay} onChange={(e) => setDelay(e.target.value)} />
          </label>
        </div>

        <h4>Otváracie hodiny <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>— prázdne = zatvorené</span></h4>
        <div className="grid g3">
          <label>
            <div className="small muted">Pondelok–piatok</div>
            <div className="row" style={{ gap: 6 }}>
              <input style={{ width: 80 }} value={weekOpen} onChange={(e) => setWeekOpen(e.target.value)} placeholder="7:30" />
              <span className="muted">–</span>
              <input style={{ width: 80 }} value={weekClose} onChange={(e) => setWeekClose(e.target.value)} placeholder="17:00" />
            </div>
          </label>
          <label>
            <div className="small muted">Sobota</div>
            <div className="row" style={{ gap: 6 }}>
              <input style={{ width: 80 }} value={satOpen} onChange={(e) => setSatOpen(e.target.value)} placeholder="8:00" />
              <span className="muted">–</span>
              <input style={{ width: 80 }} value={satClose} onChange={(e) => setSatClose(e.target.value)} placeholder="12:00" />
            </div>
          </label>
          <label>
            <div className="small muted">Nedeľa</div>
            <div className="row" style={{ gap: 6 }}>
              <input style={{ width: 80 }} value={sunOpen} onChange={(e) => setSunOpen(e.target.value)} placeholder="" />
              <span className="muted">–</span>
              <input style={{ width: 80 }} value={sunClose} onChange={(e) => setSunClose(e.target.value)} placeholder="" />
            </div>
          </label>
        </div>

        <h4>
          Sviatky / dovolenka
          <label className="small muted row" style={{ gap: 6, display: 'inline-flex', marginLeft: 10, textTransform: 'none', letterSpacing: 0 }}>
            <input type="checkbox" checked={useHoliday} onChange={(e) => setUseHoliday(e.target.checked)} />
            zapnuté
          </label>
        </h4>
        <div className="grid g3">
          <label>
            <div className="small muted">Zatvorené od</div>
            <input type="date" style={{ width: '100%' }} value={holFrom} disabled={!useHoliday} onChange={(e) => setHolFrom(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Zatvorené do</div>
            <input type="date" style={{ width: '100%' }} value={holTo} disabled={!useHoliday} onChange={(e) => setHolTo(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Otvárajú</div>
            <input type="date" style={{ width: '100%' }} value={holReopen} disabled={!useHoliday} onChange={(e) => setHolReopen(e.target.value)} />
          </label>
        </div>

        <h4>Doplnky a cena</h4>
        <div className="grid g4">
          <label>
            <div className="small muted">Číslo na haváriu</div>
            <input style={{ width: '100%' }} value={emergency} onChange={(e) => setEmergency(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Odkaz (nepovinné)</div>
            <input style={{ width: '100%' }} value={link} onChange={(e) => setLink(e.target.value)} />
          </label>
          <label>
            <div className="small muted">Vylúčené čísla (oddeľ čiarkou)</div>
            <input style={{ width: '100%' }} value={exclude} onChange={(e) => setExclude(e.target.value)} />
          </label>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              <div className="small muted">Nastavenie €</div>
              <input style={{ width: '100%' }} value={buildFee} onChange={(e) => setBuildFee(e.target.value)} />
            </label>
            <label>
              <div className="small muted">Mesačne €</div>
              <input style={{ width: '100%' }} value={monthlyFee} onChange={(e) => setMonthlyFee(e.target.value)} />
            </label>
          </div>
        </div>
        <div className="grid g4" style={{ marginTop: 12 }}>
          <label>
            <div className="small muted">Mesačný poplatok až od</div>
            <input type="date" style={{ width: '100%' }} value={monthlyFrom} onChange={(e) => setMonthlyFrom(e.target.value)} />
          </label>
        </div>

        <div className="row" style={{ marginTop: 16 }}>
          <button className="primary" disabled={busy}>{busy ? 'Pripravujem…' : 'Vytvor plán'}</button>
          <label className="small muted row" style={{ gap: 6 }}>
            <input type="checkbox" checked={withClaude} onChange={(e) => setWithClaude(e.target.checked)} />
            pridať varianty od Claude (potrebuje ANTHROPIC_API_KEY)
          </label>
        </div>

        {error && (
          <div className="banner bad" style={{ marginTop: 14 }}>
            {error}
            {fields.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }} className="small">
                {fields.map((f, i) => <li key={i}><span className="mono">{f.path}</span> — {f.message}</li>)}
              </ul>
            )}
          </div>
        )}
      </form>

      {plan && (
        <div style={{ overflowWrap: 'anywhere' }}>
          {plan.blockers.length > 0 && (
            <div className="banner bad">
              <strong>Toto nepredávaj, kým sa nevyrieši</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }} className="small">
                {plan.blockers.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </div>
          )}
          {notes.length > 0 && (
            <div className="banner warn">
              <strong>Pozor</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }} className="small">
                {notes.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}

          <div className="grid g3">
            <div className="card stat">
              <div className="n">{plan.phone_e164 || '—'}</div>
              <div className="l">číslo, z ktorého odíde SMS</div>
            </div>
            <div className="card stat">
              <div className="n">{SCENARIO_LABELS[plan.preview.scenario]}</div>
              <div className="l">čo by dostal volajúci práve teraz</div>
            </div>
            <div className="card stat">
              <div className="n small" style={{ fontSize: 15 }}>{plan.sales.quote.one_liner}</div>
              <div className="l">ponuka</div>
            </div>
          </div>

          <h3>Správy — vyber, čo má odpísať</h3>
          {scenarios.map((scenario) => (
            <div className="card" key={scenario}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>{SCENARIO_LABELS[scenario]}</strong>
                <span className="pill">{plan.rule.messages.find((m) => m.scenario === scenario)?.when}</span>
              </div>

              {plan.variants.filter((v) => v.scenario === scenario).map((v, i) => {
                const sendText = v.recommended === 'text_gsm' ? v.text_gsm : v.text;
                const isChosen = chosen[scenario] === sendText;
                return (
                  <div key={i} style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                    {/* Not `.row`: that wraps, and a long SMS in a flex child with
                        the default min-width:auto refuses to shrink, so the text
                        ran off the page and one option wrapped differently from
                        the rest. */}
                    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <input
                        type="radio"
                        name={`pick-${scenario}`}
                        checked={isChosen}
                        onChange={() => setChosen((c) => ({ ...c, [scenario]: sendText }))}
                        style={{ marginTop: 3, flex: 'none' }}
                      />
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="small muted">
                          {TONE_LABELS[v.tone]}
                          {v.written_by !== 'template' && <> · <span className="pill warn">{v.written_by}</span></>}
                        </span>
                        <div style={{ marginTop: 4 }}>{sendText}</div>
                      </span>
                    </label>

                    <div className="row small" style={{ marginTop: 8, gap: 8 }}>
                      <span className={`pill ${segPill(v.gsm.segments)}`}>
                        bez diakritiky: {v.gsm.units} zn. = {v.gsm.segments} SMS
                      </span>
                      <span className={`pill ${segPill(v.original.segments)}`}>
                        s diakritikou: {v.original.units} zn. = {v.original.segments} SMS
                      </span>
                      <CopyButton text={sendText} />
                    </div>
                    <div className="small muted" style={{ marginTop: 6 }}>{v.recommendation_reason}</div>
                    {v.omitted.length > 0 && (
                      <div className="small muted" style={{ marginTop: 4 }}>vynechané: {v.omitted.join('; ')}</div>
                    )}
                    {v.problems.map((p, j) => (
                      <div className="banner bad small" key={j} style={{ marginTop: 6 }}>{p}</div>
                    ))}
                    {v.recommended === 'text_gsm' && (
                      <details className="small muted" style={{ marginTop: 6 }}>
                        <summary>verzia s diakritikou</summary>
                        <div style={{ marginTop: 6 }}>{v.text}</div>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <h3>Inštalácia na telefón</h3>
          <ul className="steps card">
            {plan.install.map((s) => (
              <li key={s.key}>
                <span className="actor">{s.critical ? <span className="pill bad">kritické</span> : ''}</span>
                <span>
                  <strong>{s.title}</strong>
                  <div className="small" style={{ marginTop: 4 }}>{s.detail}</div>
                  <div className="small muted" style={{ marginTop: 4 }}>prečo: {s.why}</div>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    test: {s.test.how} → <em>{s.test.expect}</em>
                  </div>
                </span>
              </li>
            ))}
          </ul>

          <h3>Pravidlá prevádzky</h3>
          <div className="card">
            <ul style={{ margin: 0, paddingLeft: 18 }} className="small">
              {plan.guardrails.map((g, i) => <li key={i} style={{ marginBottom: 4 }}>{g}</li>)}
            </ul>
          </div>

          <h3>Pravidlo na prepísanie do aplikácie</h3>
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <span className="small muted">
                Odráža tvoj aktuálny výber. Nie je to import pre konkrétnu appku — je to čo
                pravidlo robí, aby to prežilo zmenu nástroja.
              </span>
              <CopyButton text={JSON.stringify(liveRule, null, 2)} label="Kopírovať JSON" />
            </div>
            <pre>{JSON.stringify(liveRule, null, 2)}</pre>
          </div>

          <h3>Telefonát</h3>
          {plan.sales.call_script.map((b, i) => (
            <div className="card" key={i}>
              <div className="small muted">{b.beat}</div>
              <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{b.say}</div>
            </div>
          ))}

          <h3>Námietky</h3>
          <div className="card" style={{ overflowX: 'auto' }}>
            <table style={{ minWidth: 420 }}>
              <thead><tr><th style={{ width: '30%' }}>Povie</th><th>Odpovedz</th></tr></thead>
              <tbody>
                {plan.sales.objections.map((o, i) => (
                  <tr key={i}>
                    <td>„{o.says}"</td>
                    <td style={{ whiteSpace: 'pre-wrap' }}>{o.answer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Follow-upy</h3>
          {plan.sales.follow_ups.map((f, i) => (
            <div className="card" key={i}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="small muted">+{f.day} dni · {f.channel}</span>
                <CopyButton text={f.text} />
              </div>
              <div style={{ marginTop: 6 }}>{f.text}</div>
            </div>
          ))}

          <h3>Demo, 90 sekúnd</h3>
          <ul className="steps card">
            {plan.sales.demo_scenes.map((s, i) => (
              <li key={i}>
                <span className="actor">{s.t}</span>
                <span>
                  <div className="small muted">{s.on_screen}</div>
                  <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{s.say}</div>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
