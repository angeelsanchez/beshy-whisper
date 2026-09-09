import { AlertTriangle } from 'lucide-react';

export default function DraftBanner() {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 p-4 mb-10 rounded-xl border border-amber-400/50 bg-amber-400/10"
    >
      <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-500" strokeWidth={2} />
      <p className="text-sm">
        <strong>Borrador — pendiente de revisión legal.</strong> Este texto describe la
        intención del servicio pero todavía no ha sido revisado por un gestor/abogado
        (ver Fase 1 de <code>docs/PLAN_MVP_MONETIZACION.md</code>). No tiene validez legal
        hasta que se publique la versión definitiva.
      </p>
    </div>
  );
}
