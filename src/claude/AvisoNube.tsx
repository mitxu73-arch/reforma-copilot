/** Dice si los cambios están a salvo en la cuenta. Solo ocupa sitio cuando hay algo que contar. */
import { Nota } from '../ui/componentes';
import { reintentar, useNube } from './nube';

export function AvisoNube() {
  const { fase, detalle } = useNube();
  if (!detalle) return <span className="oculto" role="status">{fase === 'ok' ? 'Guardado en tu cuenta' : ''}</span>;
  return <Nota tipo={fase === 'ok' ? 'info' : 'aviso'}><span>{detalle}</span>{fase === 'error' && <> <button className="btn" onClick={() => void reintentar()}>Reintentar</button></>}</Nota>;
}
