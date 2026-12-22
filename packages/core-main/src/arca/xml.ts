// Lector y escritor XML mínimos para los mensajes de ARCA (ADR-162; referencia §5): elementos y texto. Los
// atributos se descartan y los prefijos se ignoran, porque ningún dato que usamos viaja ahí. Sin DOCTYPE: cierra la
// puerta a las entidades externas y a la expansión de entidades.

export interface NodoXml {
  readonly nombre: string;
  /** Texto propio, sin espacios en los extremos. */
  readonly texto: string;
  readonly hijos: readonly NodoXml[];
}

const PROFUNDIDAD_MAXIMA = 100;
const ENTIDADES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const invalido = () => new Error('XML_INVALIDO');

function decodificar(s: string): string {
  return s.replace(/&([^;&]*);?/g, (todo, cuerpo: string) => {
    if (!todo.endsWith(';')) throw invalido();
    if (Object.hasOwn(ENTIDADES, cuerpo)) return ENTIDADES[cuerpo]!;
    const m = /^#(?:x([0-9a-f]+)|(\d+))$/i.exec(cuerpo);
    const punto = m ? parseInt(m[1] ?? m[2]!, m[1] ? 16 : 10) : NaN;
    if (!(punto > 0 && punto <= 0x10ffff)) throw invalido();
    return String.fromCodePoint(punto);
  });
}

// Comentario, CDATA, instrucción, etiqueta (con atributos entre comillas) o texto.
const PIEZA = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<(\/?)([\w.:-]+)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/y;

export function leerXml(xml: string): NodoXml {
  type Abierto = { completo: string; nombre: string; texto: string; hijos: NodoXml[] };
  const pila: Abierto[] = [];
  let raiz: NodoXml | undefined;
  const cerrar = (n: Abierto) => {
    const nodo: NodoXml = { nombre: n.nombre, texto: n.texto.trim(), hijos: n.hijos };
    const padre = pila.at(-1);
    if (padre) padre.hijos.push(nodo);
    else raiz = nodo;
  };
  const entrada = xml.replace(/^\uFEFF/, '');
  PIEZA.lastIndex = 0;
  while (PIEZA.lastIndex < entrada.length) {
    const m = PIEZA.exec(entrada);
    if (!m) throw invalido();
    const [, cdata, cierre, completo, , solo, suelto] = m;
    const actual = pila.at(-1);
    if (completo !== undefined) {
      if (cierre) {
        if (actual?.completo !== completo) throw invalido();
        pila.pop();
        cerrar(actual);
      } else {
        if ((!actual && raiz) || pila.length >= PROFUNDIDAD_MAXIMA) throw invalido();
        const nuevo: Abierto = { completo, nombre: completo.slice(completo.indexOf(':') + 1), texto: '', hijos: [] };
        if (solo) cerrar(nuevo);
        else pila.push(nuevo);
      }
    } else if (cdata !== undefined || suelto !== undefined) {
      if (actual) actual.texto += cdata ?? decodificar(suelto!);
      else if (cdata !== undefined || suelto!.trim()) throw invalido();
    }
  }
  if (!raiz || pila.length > 0) throw invalido();
  return raiz;
}

/** Todos los nodos al final de la ruta (el último nombre puede repetirse). */
export function todos(nodo: NodoXml, ...ruta: string[]): NodoXml[] {
  return ruta.reduce<NodoXml[]>((ns, nombre) => ns.flatMap((n) => n.hijos.filter((h) => h.nombre === nombre)), [nodo]);
}
export const buscar = (nodo: NodoXml, ...ruta: string[]): NodoXml | undefined => todos(nodo, ...ruta)[0];
export const texto = (nodo: NodoXml, ...ruta: string[]): string | undefined => buscar(nodo, ...ruta)?.texto;

/** Fragmento ya armado: solo lo produce `elemento`, para que ningún valor se cuele sin escapar. */
export class Xml {
  constructor(private readonly crudo: string) {}
  toString(): string { return this.crudo; }
}

const escapar = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);

/** `nombre` puede traer atributos fijos del código (`ar:X xmlns="…"`); el cierre usa solo el nombre. */
export function elemento(nombre: string, ...contenido: (Xml | string | number)[]): Xml {
  const cuerpo = contenido.map((c) => (c instanceof Xml ? c.toString() : escapar(String(c)))).join('');
  return new Xml(`<${nombre}>${cuerpo}</${nombre.split(' ')[0]}>`);
}
