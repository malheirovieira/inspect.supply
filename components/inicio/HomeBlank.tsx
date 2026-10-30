// Início: fundo vazio com a palavra "Supply" centralizada, decorativa. É o
// "fundo" quando não há abas abertas.
export function HomeBlank() {
  return (
    <div className="shell-home">
      <span aria-hidden="true" className="shell-home__word">
        Supply
      </span>
      <h1 className="sr-only">Início</h1>
    </div>
  );
}
