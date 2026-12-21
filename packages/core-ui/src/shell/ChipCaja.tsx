import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { bridge } from '../bridge';

// Estado de la caja en la barra superior. Antes era un texto fijo («Caja activa») que se veía aunque no
// hubiera ningún turno abierto. Lee `caja.getActiva`, que ya resuelve el caso de caja compartida (ADR-155:
// el turno abierto del negocio, no el del usuario). Se relee al cambiar de pantalla —abrir o cerrar la caja
// se ve enseguida— y cada pocos segundos, por si otro usuario abrió o cerró la caja compartida.

const CADA_MS = 5000;

type Estado = 'abierta' | 'cerrada';

export function ChipCaja() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [estado, setEstado] = useState<Estado | null>(null);

  useEffect(() => {
    let vivo = true;
    // Dentro de la promesa: un bridge sin `caja` o una sesión vencida no rompen la barra superior.
    const leer = () => Promise.resolve().then(() => bridge().caja.getActiva())
      .then((c: unknown) => { if (vivo) setEstado(c ? 'abierta' : 'cerrada'); })
      .catch(() => { if (vivo) setEstado(null); });
    void leer();
    const t = setInterval(() => { void leer(); }, CADA_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [pathname]);

  if (!estado) return null;
  const texto = estado === 'abierta' ? 'Caja abierta' : 'Caja cerrada';
  const contenido = <><span className={estado === 'abierta' ? 'dot' : 'dot dot-off'} />{texto}</>;
  if (!can('caja.operar')) {
    return <span className="chip" data-testid="chip-caja" data-estado={estado}>{contenido}</span>;
  }
  return (
    <button type="button" className="chip chip-btn" data-testid="chip-caja" data-estado={estado}
      title="Ir a Caja" onClick={() => navigate('/caja')}>
      {contenido}
    </button>
  );
}
