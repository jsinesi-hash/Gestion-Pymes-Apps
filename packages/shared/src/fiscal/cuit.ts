const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** CUIT en 11 dígitos, sin guiones ni espacios, o `null` si está mal escrito (controla el dígito verificador). */
export function normalizarCuit(valor: string): string | null {
  const cuit = valor.replace(/[-\s]/g, '');
  if (!/^\d{11}$/.test(cuit) || /^0+$/.test(cuit)) return null;
  const digito = (11 - (PESOS.reduce((s, p, i) => s + p * Number(cuit[i]), 0) % 11)) % 11;
  return digito === Number(cuit[10]) ? cuit : null; // un 10 no coincide con ningún dígito
}
