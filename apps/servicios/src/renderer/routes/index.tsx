import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import {
  Login,
  ProtectedRoute,
  InicioRedirect,
  CajaView,
  CajaCierreView,
  ClientesListado,
  ClienteDetalle,
  ClienteForm,
  CtaCteListado,
  CtaCteDetalle,
  ConfigMiCuenta,
  ConfigUsuarios,
  RolesPermisosView,
  ConfigBackupRestore,
  ConfigSmtp,
  ConfigFacturacion,
  ComprobantesView,
  ErrorDeRuta,
} from '@core/ui';
import { AgendaView } from '../views/agenda/AgendaView';
import { ClientePestanas, FichaView } from '../views/ficha/ClientePestanas';
import { ConfigRecordatorios } from '../views/recordatorios/ConfigRecordatorios';
import { EmpleadosView } from '../views/equipo/EmpleadosView';
import { FeriadosView } from '../views/equipo/FeriadosView';
import { RecursosView } from '../views/equipo/RecursosView';
import { CobrarView } from '../views/cobrar/CobrarView';
import { VentaTicket } from '../views/cobrar/VentaTicket';
import { ComisionesView } from '../views/comisiones/ComisionesView';
import { ReportesView } from '../views/reportes/ReportesView';
import { CategoriasView } from '../views/servicios/CategoriasView';
import { ServiciosView } from '../views/servicios/ServiciosView';
import { StockView } from '../views/stock/StockView';
import { ServiciosShell } from '../shell/ServiciosShell';

const AVISO_BACKUP = 'Los backups no llevan contraseña y guardan también las fichas de los clientes, que son datos de salud. Elegí una carpeta a la que entre solo quien puede ver las fichas. Si la carpeta se copia a la nube, las fichas también.';

// Árbol central de rutas: nunca se declaran dentro de un componente. Sincronización no tiene pantalla
// todavía: la 1.0 es de una sola PC (ADR-163).
export const routes: RouteObject[] = [
  { path: '/login', element: <Login /> },
  {
    path: '/',
    // Revisión 2026-10-20 (P1): sin esto un error del shell muestra la pantalla por defecto
    // de react-router; los errores de una pantalla los contiene el ErrorBoundary de AppShell.
    errorElement: <ErrorDeRuta />,
    element: (
      <ProtectedRoute>
        <ServiciosShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <InicioRedirect /> },
      { path: 'agenda', element: <AgendaView /> },
      { path: 'ficha/:clienteId', element: <FichaView /> },
      { path: 'cobrar', element: <CobrarView /> },
      { path: 'caja', element: <CajaView renderVentaDetalle={(id, onClose) => <VentaTicket ventaId={id} textoCerrar="Cerrar" onClose={onClose} />} /> },
      { path: 'caja/cerrar', element: <CajaCierreView /> },
      { path: 'comprobantes', element: <ComprobantesView renderVentaDetalle={(id, onClose) => <VentaTicket ventaId={id} textoCerrar="Cerrar" onClose={onClose} />} /> },
      { path: 'clientes', element: <ClientesListado /> },
      { path: 'clientes/nuevo', element: <ClienteForm documentoOpcional /> },
      { path: 'clientes/:id', element: <ClienteDetalle renderAbajo={(id) => <ClientePestanas key={id} clienteId={id} />} /> },
      { path: 'clientes/:id/editar', element: <ClienteForm documentoOpcional /> },
      { path: 'credito', element: <CtaCteListado /> },
      { path: 'credito/:clienteId', element: <CtaCteDetalle /> },
      { path: 'servicios/catalogo', element: <ServiciosView /> },
      { path: 'servicios/categorias', element: <CategoriasView /> },
      { path: 'stock', element: <StockView /> },
      { path: 'equipo/empleados', element: <EmpleadosView /> },
      { path: 'equipo/recursos', element: <RecursosView /> },
      { path: 'equipo/feriados', element: <FeriadosView /> },
      { path: 'equipo/comisiones', element: <ComisionesView /> },
      { path: 'reportes', element: <ReportesView /> },
      { path: 'config/mi-cuenta', element: <ConfigMiCuenta /> },
      { path: 'config/usuarios', element: <ConfigUsuarios /> },
      { path: 'config/roles-permisos', element: <RolesPermisosView /> },
      { path: 'config/backup-restore', element: <ConfigBackupRestore aviso={AVISO_BACKUP} /> },
      { path: 'config/smtp', element: <ConfigSmtp /> },
      { path: 'config/facturacion', element: <ConfigFacturacion /> },
      { path: 'config/recordatorios', element: <ConfigRecordatorios /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
