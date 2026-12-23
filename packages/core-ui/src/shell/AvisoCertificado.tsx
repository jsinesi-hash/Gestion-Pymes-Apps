import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { bridge } from '../bridge';

// ADR-162: en una caja que factura, avisa en la barra superior cuántas facturas esperan su CAE y hace cuánto, cuántas se rechazaron, y que el certificado de ARCA
// está por vencer, venció o falta.
// Renovarlo lleva trámites en ARCA: por eso avisa con un mes.

/** Días de anticipación, para la barra y para la pantalla de configuración. */
export const AVISAR_CERTIFICADO_DIAS = 30;
const CADA_MS = 30_000;

export function AvisoCertificado() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [aviso, setAviso] = useState<{ dias: number | null; pendientes: number; desde: number | null; rechazados: number } | null>(null);

  useEffect(() => {
    let vivo = true;
    // Dentro de la promesa: un bridge sin `arca` o una sesión vencida no rompen la barra superior.
    const leer = () => Promise.resolve().then(() => bridge().arca.aviso()).then((a) => { if (vivo) setAviso(a); }).catch(() => undefined);
    void leer();
    const t = setInterval(() => { void leer(); }, CADA_MS);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  if (!aviso) return null;
  const { dias, pendientes, desde, rechazados } = aviso;
  const espera = desde ? Math.floor((Date.now() - desde) / 86_400_000) : 0;
  const chip = (id: string, tono: string, texto: string, title: string) => (can('comprobante.emitir')
    ? <button type="button" className="chip chip-btn" data-testid={id} title={title} aria-label={`${texto}. ${title}`} onClick={() => navigate('/comprobantes')}><span className={`dot dot-${tono}`} />{texto}</button>
    : <span className="chip" data-testid={id} title={title}><span className={`dot dot-${tono}`} />{texto}</span>);
  const facturas = <>
    {pendientes > 0 && chip('aviso-facturas', espera > 0 ? 'danger' : 'warn',
      `${pendientes === 1 ? '1 comprobante pendiente' : `${pendientes} comprobantes pendientes`}${espera > 0 ? ` hace ${espera} ${espera === 1 ? 'día' : 'días'}` : ''}`,
      'Facturas y notas que todavía no tienen su CAE. Se piden solas cuando ARCA responde.')}
    {rechazados > 0 && chip('aviso-rechazados', 'danger', rechazados === 1 ? '1 comprobante rechazado' : `${rechazados} comprobantes rechazados`,
      'No se piden solos: hay que corregir el dato y volver a pedirlos desde Comprobantes.')}
  </>;
  if (dias !== null && dias > AVISAR_CERTIFICADO_DIAS) return facturas;
  const texto = dias === null ? 'Sin certificado' : dias <= 0 ? 'Certificado vencido' : `Certificado: ${dias} ${dias === 1 ? 'día' : 'días'}`;
  const detalle = dias !== null && dias > 0
    ? 'El certificado de ARCA está por vencer. Renovalo desde Sistema → Facturación ARCA.'
    : 'Esta caja no puede facturar sin un certificado de ARCA vigente. Cargalo desde Sistema → Facturación ARCA.';
  const contenido = <><span className={dias !== null && dias > 0 ? 'dot dot-warn' : 'dot dot-danger'} />{texto}</>;
  if (!can('config.fiscal')) return <>{facturas}<span className="chip" data-testid="aviso-certificado" title={detalle}>{contenido}</span></>;
  return (
    <>{facturas}<button type="button" className="chip chip-btn" data-testid="aviso-certificado" title={detalle} aria-label={`${texto}. ${detalle}`}
      onClick={() => navigate('/config/facturacion')}>
      {contenido}
    </button></>
  );
}
