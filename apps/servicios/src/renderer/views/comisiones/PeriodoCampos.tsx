import { esFecha, fechaDe } from '../../../common/horarios';

export type Periodo = { desde: string; hasta: string };

/** Del primer día del mes a hoy. */
export function esteMes(hoy = fechaDe(new Date())): Periodo {
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
}

/** Desde y hasta. Al pasarse una de la otra, la arrastra: el período nunca queda al revés. */
export function PeriodoCampos({ periodo, onChange }: Readonly<{ periodo: Periodo; onChange: (p: Periodo) => void }>) {
  const { desde, hasta } = periodo;
  return (
    <>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        Desde <input className="input" type="date" value={desde} style={{ width: 150 }}
          onChange={({ target: { value: v } }) => { if (esFecha(v)) onChange({ desde: v, hasta: v > hasta ? v : hasta }); }} />
      </label>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        Hasta <input className="input" type="date" value={hasta} style={{ width: 150 }}
          onChange={({ target: { value: v } }) => { if (esFecha(v)) onChange({ desde: v < desde ? v : desde, hasta: v }); }} />
      </label>
    </>
  );
}
