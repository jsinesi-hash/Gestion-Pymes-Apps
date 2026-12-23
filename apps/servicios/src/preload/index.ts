import { contextBridge, ipcRenderer } from 'electron';
import { createBridge } from '@core/preload';
import { canalesServicios } from './canales';

// `createBridge` mezcla los canales propios con los universales y hace la única llamada a `exposeInMainWorld`.
createBridge({
  exposeAs: 'servicios',
  app: (invoke) => canalesServicios(invoke),
}, { contextBridge, ipcRenderer });
