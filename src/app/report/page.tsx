import { ReportForm } from '@/components/report-form';

export const dynamic = 'force-dynamic';

export default function ReportPage() {
  return (
    <>
      <h2>Čo hovorí ich telefón</h2>
      <p className="sub">
        Nahraj výpis hovorov zo servisu a vypadne, koľko hovorov im ušlo a koľkým z nich nikdy
        nezavolali naspäť. Pred predajom je to dôkaz, že problém majú — na ich vlastných dátach.
        Po spustení služby je to mesačný report, vďaka ktorému vidia, že to funguje.
        Všetko sa počíta priamo v prehliadači; súbor sa nikam neodosiela.
      </p>
      <ReportForm />
    </>
  );
}
