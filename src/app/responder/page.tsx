import { ResponderForm } from '@/components/responder-form';

export const dynamic = 'force-dynamic';

export default function ResponderPage() {
  return (
    <>
      <h2>Zmeškaný hovor → SMS</h2>
      <p className="sub">
        Zadaj údaje servisu a vypadne hotový plán: texty SMS na každý scenár s ich skutočnou cenou
        v SMS, čo inštaláciu blokuje, postup na telefóne s testom po každom kroku, pravidlo na
        prepísanie do aplikácie a skript na telefonát. Nič sa neposiela a nič sa neukladá.
      </p>
      <ResponderForm />
    </>
  );
}
