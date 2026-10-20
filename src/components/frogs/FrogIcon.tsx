interface FrogIconProps {
  readonly size?: number;
  readonly className?: string;
}

const DEFAULT_SIZE = 20;

/** Rana a línea en tinta (lucide no tiene una). Mismo trazo 1.5 que el resto de iconos. */
export default function FrogIcon({ size = DEFAULT_SIZE, className }: FrogIconProps): React.ReactElement {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="8" cy="7" r="2.5" />
      <circle cx="16" cy="7" r="2.5" />
      <path d="M5.8 8.6C4 10 3 12 3 14c0 3.9 4 6 9 6s9-2.1 9-6c0-2-1-4-2.8-5.4" />
      <path d="M9 14.5c1.7 1.2 4.3 1.2 6 0" />
      <circle cx="8" cy="7" r="0.6" fill="currentColor" />
      <circle cx="16" cy="7" r="0.6" fill="currentColor" />
    </svg>
  );
}
