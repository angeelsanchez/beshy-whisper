'use client';

interface HabitCheckProps {
  readonly checked: boolean;
  readonly onToggle: () => void;
  readonly disabled?: boolean;
  readonly checkedLabel?: string;
  readonly uncheckedLabel?: string;
}

export function HabitCheckCircle({ checked }: { readonly checked: boolean }): React.ReactElement {
  return (
    <span
      className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-200 motion-reduce:transition-none ${
        checked ? 'border-ink bg-ink' : 'border-ink/40 bg-transparent'
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="text-canvas"
      >
        <path
          d="M20 6 9 17l-5-5"
          pathLength={1}
          style={{ strokeDasharray: 1, strokeDashoffset: checked ? 0 : 1, opacity: checked ? 1 : 0 }}
          className="transition-[stroke-dashoffset,opacity] duration-200 motion-reduce:transition-none"
        />
      </svg>
    </span>
  );
}

export default function HabitCheck({
  checked,
  onToggle,
  disabled = false,
  checkedLabel = 'Desmarcar hábito',
  uncheckedLabel = 'Completar hábito',
}: HabitCheckProps): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={checked}
      aria-label={checked ? checkedLabel : uncheckedLabel}
      className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-opacity active:opacity-60 disabled:opacity-40 motion-reduce:transition-none"
    >
      <HabitCheckCircle checked={checked} />
    </button>
  );
}
