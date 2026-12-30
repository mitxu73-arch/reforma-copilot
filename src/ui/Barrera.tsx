import { Component, type ReactNode } from 'react';

/** Si una pantalla falla, el resto de la app sigue disponible y los datos están guardados. */
export class Barrera extends Component<{ children: ReactNode; mensaje?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: Error) { console.error(e); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="pagina" role="alert">
        <h2>Esta pantalla ha fallado</h2>
        <p>{this.props.mensaje ?? 'Tu proyecto está guardado. Vuelve a intentarlo o recarga la app.'}</p>
        <div className="fila envuelve"><button className="btn pri" onClick={() => this.setState({ error: null })}>Reintentar</button><button className="btn" onClick={() => location.reload()}>Recargar</button></div>
        <details className="peq tenue"><summary>Detalle técnico</summary>{this.state.error.message}</details>
      </div>
    );
  }
}
