'use client';

import { useEffect, useState } from 'react';
import { FROG_UPGRADE_MESSAGES, type WeeklyReview } from '@/lib/frogs';
import { logger } from '@/lib/logger';
import LockedNote from '@/components/frogs/LockedNote';
import { errorMessage, frogApi } from '@/components/frogs/frog-api';
import { META_CLASS, SECTION_TITLE_CLASS, SHEET_CLASS } from '@/components/frogs/frog-styles';

function ReviewBody({ review }: { readonly review: WeeklyReview }): React.ReactElement {
  if (review.named === 0) return <p className={META_CLASS}>Esta semana aún no has nombrado ningún sapo.</p>;
  return (
    <dl className="space-y-3 text-sm">
      <div>
        <dt className={META_CLASS}>Sapos comidos</dt>
        <dd className="tabular-nums">
          {review.eaten} de {review.named} · primer paso en {review.firstSteps}
        </dd>
      </div>
      {review.topBarrier && (
        <div>
          <dt className={META_CLASS}>Lo que más te frenó</dt>
          <dd>{review.topBarrier.label}</dd>
        </div>
      )}
      {review.bestFirstStep && (
        <div>
          <dt className={META_CLASS}>El paso de 2 minutos que mejor funcionó</dt>
          <dd className="font-reading text-reading">{review.bestFirstStep.text}</dd>
          <dd className={META_CLASS}>para «{review.bestFirstStep.frogTitle}»</dd>
        </div>
      )}
    </dl>
  );
}

interface FrogWeeklyReviewProps {
  readonly allowed: boolean;
  /** Cambia cuando el sapo de hoy cambia, para volver a pedir la revisión. */
  readonly refreshKey?: number;
}

export default function FrogWeeklyReview({ allowed, refreshKey = 0 }: FrogWeeklyReviewProps): React.ReactElement {
  const [data, setData] = useState<{ readonly review: WeeklyReview; readonly isSunday: boolean } | null>(null);

  useEffect(() => {
    if (!allowed) return;
    frogApi
      .review()
      .then(setData)
      .catch((error: unknown) => logger.warn('Could not load frog review', { detail: errorMessage(error) }));
  }, [allowed, refreshKey]);

  return (
    <section aria-labelledby="frog-review-title" className={`${SHEET_CLASS} space-y-3`}>
      <h2 id="frog-review-title" className={SECTION_TITLE_CLASS}>
        {data?.isSunday ? 'Revisión de la semana' : 'Tu semana hasta hoy'}
      </h2>
      {!allowed ? <LockedNote message={FROG_UPGRADE_MESSAGES.review} /> : data && <ReviewBody review={data.review} />}
    </section>
  );
}
