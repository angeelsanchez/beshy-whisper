import Link from 'next/link';

function LogoW() {
  return (
    <svg viewBox="0 0 152 140" className="h-20 w-20 md:h-24 md:w-24" aria-hidden="true">
      <g transform="translate(0,140) scale(0.1,-0.1)" fill="rgb(var(--ink-rgb))">
        <path d="M72 1088 c-19 -19 -14 -46 23 -122 33 -68 52 -135 108 -382 51 -223 114 -333 200 -349 80 -15 166 45 221 154 14 27 46 122 71 211 46 163 75 240 101 261 19 16 29 -14 43 -136 15 -130 43 -265 71 -338 39 -104 91 -144 176 -134 102 11 165 110 239 372 25 88 66 213 91 277 39 98 45 120 34 133 -28 33 -107 5 -145 -53 -33 -50 -84 -194 -125 -352 -48 -186 -78 -233 -119 -189 -28 30 -57 149 -86 352 -28 193 -44 247 -83 277 -40 32 -103 27 -147 -12 -54 -47 -126 -204 -185 -407 -28 -96 -60 -187 -71 -203 -39 -55 -101 -28 -128 55 -6 18 -29 124 -51 237 -57 286 -95 360 -184 360 -23 0 -47 -5 -54 -12z" />
      </g>
    </svg>
  );
}

export default function HeroSection() {
  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="flex min-h-[100svh] items-center bg-canvas text-ink"
    >
      <div className="mx-auto flex w-full max-w-[65ch] flex-col items-center px-6 py-16 text-center">
        <LogoW />
        <h1
          id="hero-title"
          className="mt-8 text-4xl font-semibold tracking-tight md:text-6xl"
        >
          Beshy Whisper
        </h1>
        <p className="mt-6 font-reading text-reading text-ink/70">
          La red social productiva, sin dopamina: un whisper por franja, sin scroll infinito y
          sin puntos. Escribe, construye hábitos y conecta con una comunidad respaldada por
          ciencia del comportamiento.
        </p>
        <div className="mt-10 flex flex-col items-center gap-4">
          <Link
            href="/login"
            className="rounded-full bg-ink px-8 py-3 font-medium text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 active:opacity-60"
          >
            Comenzar gratis
          </Link>
          <Link
            href="/guest"
            className="text-meta text-ink/70 underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            Probar como invitado
          </Link>
        </div>
        <p className="mt-10 text-meta text-ink/70">
          Sin tarjeta de crédito · Gratis para siempre en lo esencial · Empieza en 30 segundos
        </p>
      </div>
    </section>
  );
}
