import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <h1 className="mb-2 text-title font-semibold">Página no encontrada</h1>
        <p className="mb-6 text-meta text-ink/70">
          La página que buscas no existe o ha sido movida.
        </p>
        <Link
          href="/"
          className="inline-block rounded-lg bg-ink px-6 py-3 text-sm font-medium text-canvas transition-opacity duration-150 hover:bg-ink-hover active:opacity-60"
        >
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
