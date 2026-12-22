// setupFiles de los dos runners: ningún test sale a internet (ADR-162: la suite no le pega a ARCA). Corta en el
// socket, así que vale para http, https, fetch y SMTP.
import net from 'node:net';

const LOCALES = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);
const marca = Symbol.for('testing.sin-red');
const proto = net.Socket.prototype as unknown as { connect: ((...a: unknown[]) => unknown) & { [marca]?: true } };

if (!proto.connect[marca]) {
  const original = proto.connect;
  const connect = function (this: net.Socket, ...args: unknown[]) {
    const primero = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0];
    const host = typeof primero === 'object' && primero !== null
      ? ((primero as net.TcpNetConnectOpts & net.IpcNetConnectOpts).path ? 'localhost' : (primero as net.TcpNetConnectOpts).host)
      : typeof args[1] === 'string' ? args[1] : undefined;
    if (host && !LOCALES.has(host)) throw new Error(`TEST_SIN_RED: ${host}`);
    return original.apply(this, args);
  };
  proto.connect = Object.assign(connect, { [marca]: true as const });
}
