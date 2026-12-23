import type { DefinicionExport } from '../types';
import { datosCbteTipo } from '../../fiscal/codigos';
import { ars, fecha } from '../helpers';

type FilaComprobante = {
  fecha: number;
  estado: string;
  cbte_tipo: number | null;
};

const CLASE = { factura: 'Factura', nota_credito: 'Nota de crédito', nota_debito: 'Nota de débito' } as const;
const ESTADO: Record<string, string> = {
  pendiente_cae: 'Pendiente', autorizado: 'Autorizado', rechazado: 'Rechazado', anulado: 'Anulado', sin_factura: 'Sin factura',
};
const texto = (v: unknown) => (v == null ? '' : String(v));
const importe = (campo: string, label: string) => ({
  campo, label,
  formato: (v: number | null) => (v == null ? '' : ars(v / 100)),
  formatoXlsx: (v: number | null) => (v == null ? '' : v / 100),
});
const dia = (campo: string, label: string) => ({
  campo, label,
  formato: (v: number | null) => (v == null ? '' : fecha(new Date(v))),
  formatoXlsx: (v: number | null) => (v == null ? '' : new Date(v)),
});

/** Los importes van en positivo, como en ARCA: una nota de crédito resta y se reconoce por su tipo. */
export const exportComprobantes: DefinicionExport<FilaComprobante> = {
  entidad: 'comprobantes',
  label: 'Comprobantes',
  permiso: 'export.supervisor',
  perfiles: [
    {
      id: 'comprobantes',
      label: 'Facturas y notas',
      permiso: 'export.supervisor',
      columnas: [
        dia('fecha', 'Fecha'),
        { campo: 'cbte_tipo', label: 'Tipo', formato: (v) => {
          if (v == null) return '';
          const { clase, letra } = datosCbteTipo(v);
          return `${CLASE[clase]} ${letra}`;
        } },
        { campo: 'punto_venta', label: 'Punto de venta', formato: texto },
        { campo: 'numero', label: 'Número', formato: texto },
        { campo: 'receptor_nombre', label: 'Cliente', formato: texto },
        { campo: 'receptor_documento', label: 'Documento', formato: texto },
        { campo: 'receptor_condicion', label: 'Condición IVA', formato: texto },
        importe('importe_neto_centavos', 'Neto gravado'),
        importe('importe_no_gravado_centavos', 'No gravado'),
        importe('importe_exento_centavos', 'Exento'),
        importe('importe_iva_centavos', 'IVA'),
        importe('importe_total_centavos', 'Total'),
        { campo: 'cae', label: 'CAE', formato: texto },
        dia('cae_vencimiento', 'Vencimiento CAE'),
        { campo: 'estado', label: 'Estado', formato: (v) => ESTADO[v] ?? v },
        { campo: 'numero_interno', label: 'Venta', formato: texto },
        { campo: 'motivo', label: 'Motivo', formato: texto },
        { campo: 'de_prueba', label: 'De prueba', formato: (v) => (v ? 'Sí' : '') },
      ],
    },
  ],
};
