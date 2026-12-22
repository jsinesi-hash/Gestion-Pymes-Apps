// Simulador de ARCA para probar las apps en desarrollo (ADR-162). Desde la raíz:
//   npx tsx packages/core-main/scripts/simulador-arca.ts 9100
//   npx tsx packages/core-main/scripts/simulador-arca.ts certificar pedido-arca.csr certificado.crt
// y la app con GESTION_ARCA_SIMULADOR=http://127.0.0.1:9100 (una app empaquetada ignora la variable).
import fs from 'node:fs';
import { emitirCertificado } from '../src/arca/simulador/certificado';
import { iniciarSimuladorArca } from '../src/arca/simulador/servidor';

async function main([orden, pedido, salida]: string[]) {
  if (orden === 'certificar') {
    if (!pedido || !salida) throw new Error('Uso: certificar <pedido.csr> <certificado.crt>');
    fs.writeFileSync(salida, emitirCertificado(fs.readFileSync(pedido, 'utf8')));
    console.log(`Certificado de prueba en ${salida}`);
    return;
  }
  const sim = await iniciarSimuladorArca({ puerto: Number(orden ?? 9100), puntosVenta: [1, 2, 3], ventanaMs: 10 * 60_000 });
  console.log(`Simulador de ARCA: ${new URL(sim.urls.wsfe).origin} (puntos de venta 1, 2 y 3)`);
}
main(process.argv.slice(2)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
