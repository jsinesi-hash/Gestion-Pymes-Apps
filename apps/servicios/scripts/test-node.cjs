'use strict';
// Tests del main process bajo el binario de Electron. Uso: node scripts/test-node.cjs [--serial] [args de vitest]
const path = require('path');
const correrTestsElectron = require('../../../scripts/correr-tests-electron.cjs');

correrTestsElectron(path.resolve(__dirname, '..'), process.argv.slice(2));
