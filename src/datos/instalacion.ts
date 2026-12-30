/** El navegador ofrece instalar la app muy pronto: hay que guardar el evento desde el arranque. */
interface EventoInstalar extends Event { prompt(): Promise<void> }
export const instalacion = { evento: null as EventoInstalar | null };
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalacion.evento = e as EventoInstalar; dispatchEvent(new Event('rc-instalable')); });
