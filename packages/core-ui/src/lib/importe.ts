/** «10.000,50» → 1000050. `null` si está vacío, `NaN` si no se entiende. */
export function aCentavos(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t.replaceAll('.', '').replace(',', '.')) * 100);
}
