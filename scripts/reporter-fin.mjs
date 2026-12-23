import fs from 'node:fs';

/** Reporter de vitest que solo deja constancia de que la corrida llegó al final (ver correr-tests-electron.cjs). */
export default class ReporterFin {
  onFinished() {
    fs.writeFileSync(process.env.TEST_NODE_CONSTANCIA, '');
  }
}
