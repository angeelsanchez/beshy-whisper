export default function AppLoading() {
  return (
    <div
      role="status"
      aria-label="Cargando"
      className="mx-auto w-full max-w-[600px] space-y-6 px-4 py-6"
    >
      <div className="h-5 w-32 animate-pulse rounded bg-ink/5" />
      <div className="space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-ink/5" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-ink/5" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-ink/5" />
      </div>
    </div>
  );
}
