const TOTAL_STEPS = 3;

function StepIndicator({ step }: { readonly step: number; }): React.ReactElement {
  return (
    <p className="mb-6 text-meta tabular-nums text-ink/60">
      Paso {step} de {TOTAL_STEPS}
    </p>
  );
}

export default StepIndicator;
