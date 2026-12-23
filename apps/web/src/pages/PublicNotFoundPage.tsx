import { Link } from "react-router";
import { buttonClass } from "../lib/button-class";

export default function PublicNotFoundPage() {
  return (
    <main className="tile-wall flex min-h-dvh flex-col items-start justify-center gap-5 px-6 sm:px-16">
      <title>Página não encontrada</title>
      <h1 className="text-3xl sm:text-4xl">Esta página não existe</h1>
      <p className="text-lg text-soft">O endereço pode ter mudado ou estar incompleto.</p>
      <Link to="/" className={buttonClass()}>
        Marcar horário
      </Link>
    </main>
  );
}
