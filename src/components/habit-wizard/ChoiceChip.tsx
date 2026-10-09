interface ChoiceChipProps {
  readonly selected: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly ariaLabel?: string;
}

function ChoiceChip({ selected, onClick, children, className = '', ariaLabel }: ChoiceChipProps): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-meta transition-colors active:opacity-60 ${
        selected ? 'border-ink text-ink font-medium' : 'border-ink/20 text-ink/70'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export default ChoiceChip;
