import { useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarUsuarios, type Empleado } from './api';

const COLORES = ['#2f6fde', '#1f9d61', '#c2410c', '#9333ea', '#be185d', '#0e7490', '#a16207', '#475569'];

export function EmpleadoModal({ empleado, usados, onClose, onGuardado }: Readonly<{
  empleado: Empleado | null;
  /** Empleados activos: sus usuarios no se ofrecen y sus colores no se proponen. */
  usados: Empleado[];
  onClose: () => void;
  onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const { datos: usuarios, error: errorUsuarios } = useCarga(listarUsuarios);
  const [nombre, setNombre] = useState(empleado?.nombre ?? '');
  const [apellido, setApellido] = useState(empleado?.apellido ?? '');
  const [telefono, setTelefono] = useState(empleado?.telefono ?? '');
  const [color, setColor] = useState(empleado?.color ?? COLORES.find((c) => !usados.some((e) => e.color === c)) ?? COLORES[0]!);
  const [usuarioId, setUsuarioId] = useState(empleado?.usuario_id ?? '');
  const [comision, setComision] = useState(String(empleado?.comision_pct ?? 0));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tomados = new Set(usados.filter((e) => e.id !== empleado?.id).map((e) => e.usuario_id));
  const libres = (usuarios ?? []).filter((u) => !tomados.has(u.id));
  // El usuario asignado puede no venir en la lista (todavía cargando o desactivado): sin esta opción se vería «Sin usuario».
  const falta = !!usuarioId && !libres.some((u) => u.id === usuarioId);
  const incompleto = !nombre.trim() || !apellido.trim() || comision === '';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setGuardando(true); setError(null);
    try {
      await bridge().empleado.guardar({
        ...(empleado ? { id: empleado.id } : {}),
        nombre, apellido, telefono, color, usuario_id: usuarioId || null, comision_pct: Number(comision),
      });
      toast.success(empleado ? 'Empleado actualizado' : 'Empleado creado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={empleado ? 'Editar empleado' : 'Nuevo empleado'} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="emp-nombre">Nombre *</label>
          <input id="emp-nombre" className="input" value={nombre} maxLength={60} autoFocus onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="emp-apellido">Apellido *</label>
          <input id="emp-apellido" className="input" value={apellido} maxLength={60} onChange={(e) => setApellido(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="emp-tel">Teléfono</label>
          <input id="emp-tel" className="input" value={telefono} maxLength={40} onChange={(e) => setTelefono(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="emp-comision">Comisión (%)</label>
          <input id="emp-comision" className="input" type="number" min={0} max={100} step="any" value={comision} onChange={(e) => setComision(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="emp-usuario">Usuario del sistema</label>
          <select id="emp-usuario" className="input" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
            <option value="">Sin usuario</option>
            {falta && <option value={usuarioId}>{empleado?.usuario_nombre ?? 'Usuario asignado'}</option>}
            {libres.map((u) => <option key={u.id} value={u.id}>{u.nombre_completo} ({u.nombre_usuario})</option>)}
          </select>
          <small>Solo si va a entrar a la aplicación con su propia clave.</small>
        </div>
        <div className="field">
          <label htmlFor="emp-color">Color en la agenda</label>
          <input id="emp-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 64, height: 32, padding: 0 }} />
        </div>
        {(error ?? errorUsuarios) && <div className="alert-danger" role="alert">{error ?? errorUsuarios}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
