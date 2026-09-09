import { FOUNDERS_CAP, FOUNDERS_CLAIMED_PLACEHOLDER } from '@/lib/pricing';

/**
 * TODO(Fase 2 del plan de MVP): sustituir el placeholder por una lectura real
 * de `app_config.founders_cap` y un recuento de la tabla `founders` en cuanto
 * existan. Hasta entonces esto es solo un anuncio visual, no un contador real.
 */
export default function FoundersBanner() {
  const remaining = FOUNDERS_CAP - FOUNDERS_CLAIMED_PLACEHOLDER;

  return (
    <div className="max-w-2xl mx-auto mb-14 p-5 rounded-2xl border border-amber-400/40 bg-amber-400/10 text-center">
      <p className="font-semibold">
        🎉 Fundadores: quedan <span className="text-amber-500">{remaining} de {FOUNDERS_CAP}</span> plazas
      </p>
      <p className="text-sm opacity-70 mt-1">
        Los primeros {FOUNDERS_CAP} en activar su cuenta consiguen Pro gratis de por vida.
      </p>
    </div>
  );
}
