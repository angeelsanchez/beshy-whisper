import { FOUNDERS_CAP, FOUNDERS_CLAIMED_PLACEHOLDER } from '@/lib/pricing';

/**
 * TODO(Fase 2 del plan de MVP): sustituir el placeholder por una lectura real
 * de `app_config.founders_cap` y un recuento de la tabla `founders` en cuanto
 * existan. Hasta entonces esto es solo un anuncio visual, no un contador real.
 */
export default function FoundersBanner() {
  const remaining = FOUNDERS_CAP - FOUNDERS_CLAIMED_PLACEHOLDER;

  return (
    <div className="mx-auto mb-12 max-w-2xl border-y border-ink/10 py-5 text-center">
      <p className="font-semibold">
        Fundadores: quedan <span className="tabular-nums">{remaining} de {FOUNDERS_CAP}</span> plazas
      </p>
      <p className="mt-1 text-meta text-ink/70">
        Los primeros {FOUNDERS_CAP} en activar su cuenta consiguen Pro gratis de por vida.
      </p>
    </div>
  );
}
