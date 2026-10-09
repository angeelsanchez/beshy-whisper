import { CircleAlert } from 'lucide-react';

export default function DraftBanner() {
  return (
    <div
      role="alert"
      className="mb-10 flex items-start gap-3 rounded-lg border border-ink p-4"
    >
      <CircleAlert size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="text-meta">
        <strong>Borrador — pendiente de revisión legal.</strong> Este texto describe la
        intención del servicio pero todavía no ha sido revisado por un gestor/abogado
        (ver Fase 1 de <code>docs/PLAN_MVP_MONETIZACION.md</code>). No tiene validez legal
        hasta que se publique la versión definitiva.
      </p>
    </div>
  );
}
