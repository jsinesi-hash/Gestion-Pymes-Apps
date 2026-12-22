import { describe, it, expect } from 'vitest';
import { buscar, elemento, leerXml, texto, todos } from './xml';

describe('XML de ARCA', () => {
  it('lee ignorando prefijos, atributos, comentarios y espacios entre etiquetas', () => {
    const r = leerXml('<?xml version="1.0"?>\n<!-- x --><a:Uno xmlns:a="u" n="1 > 0">\n  <Dos/> <a:Tres>hola</a:Tres>\n</a:Uno>');
    expect(r.nombre).toBe('Uno');
    expect(r.hijos.map((h) => h.nombre)).toEqual(['Dos', 'Tres']);
    expect(texto(r, 'Tres')).toBe('hola');
    expect(texto(r, 'Dos')).toBe('');
    expect(texto(r, 'Cuatro')).toBeUndefined();
  });

  it('decodifica entidades y CDATA, sin decodificar dos veces', () => {
    expect(leerXml('<a>&lt;b&gt; &amp;lt; &#241;&#xF1; <![CDATA[<c>&amp;]]></a>').texto).toBe('<b> &lt; ññ <c>&amp;');
  });

  it('recorre rutas y listas', () => {
    const r = leerXml('<r><E><Err><Code>1</Code></Err><Err><Code>2</Code></Err></E></r>');
    expect(todos(r, 'E', 'Err').map((e) => texto(e, 'Code'))).toEqual(['1', '2']);
    expect(todos(r, 'No', 'Err')).toEqual([]);
    expect(buscar(r, 'E', 'Err', 'Code')!.texto).toBe('1');
  });

  it.each([
    ['cortado', '<a><b>1</b>'], ['mal cerrado', '<a><b></a></b>'], ['vacío', ''], ['no es XML', 'Service Unavailable'],
    ['dos raíces', '<a/><b/>'], ['texto suelto', '<a/>x'], ['entidad desconocida', '<a>&xx;</a>'], ['entidad del prototipo', '<a>&constructor;</a>'],
    ['DOCTYPE', '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'], ['demasiado profundo', '<a>'.repeat(200) + '</a>'.repeat(200)],
  ])('rechaza lo que no es XML completo: %s', (_n, xml) => {
    expect(() => leerXml(xml)).toThrow('XML_INVALIDO');
  });

  it('escribe escapando los valores', () => {
    expect(String(elemento('a', elemento('b', 'x<&>"ñ'), elemento('c', 5)))).toBe('<a><b>x&lt;&amp;&gt;&quot;ñ</b><c>5</c></a>');
    expect(leerXml(elemento('a', 'x<&>"').toString()).texto).toBe('x<&>"');
  });
});
