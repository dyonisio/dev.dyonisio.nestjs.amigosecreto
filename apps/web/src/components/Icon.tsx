/**
 * Ícones de contorno, 16px, traço 1.5 (um só conjunto, sempre em cinza ao lado de um texto).
 * Desenhados aqui para não depender de biblioteca; acrescente um caminho novo em PATHS.
 */
const PATHS = {
  card: 'M2.5 4h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-1 3h13M4 9.5h2.5',
  home: 'M3 7.5 8 3l5 4.5V13a.5.5 0 0 1-.5.5h-3v-4h-3v4h-3A.5.5 0 0 1 3 13Z',
  user: 'M8 8a2.75 2.75 0 1 0 0-5.5A2.75 2.75 0 0 0 8 8Zm-5 5.5c.4-2.4 2.5-4 5-4s4.6 1.6 5 4',
  shield: 'M8 2 3 4v3.6c0 3 2.1 5.5 5 6.4 2.9-.9 5-3.4 5-6.4V4Z',
  lock: 'M4.5 7.5h7a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Zm1.5 0V5.5a2 2 0 1 1 4 0v2',
  users:
    'M6 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm-4 5.5c.3-2 1.9-3.3 4-3.3s3.7 1.3 4 3.3m1-9.4a2.25 2.25 0 0 1 0 4.4m1 1.5c1.2.4 2 1.4 2.2 2.8',
  list: 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01',
  logout: 'M6 13.5H3.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1H6m4 9 3-3-3-3m3 3H6',
  menu: 'M2.5 4h11M2.5 8h11M2.5 12h11',
  close: 'm4 4 8 8m0-8-8 8',
  back: 'M10 3.5 5.5 8l4.5 4.5',
  check: 'm3.5 8.5 3 3 6-7',
  dash: 'M4 8h8',
  search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm6.5 1.5-3-3',
  gift: 'M2.5 7h11v6.5a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V7Zm0 0V5.5a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 .5.5V7M8 5v9M8 5H5.8a1.5 1.5 0 1 1 0-3C7.2 2 8 3.6 8 5Zm0 0h2.2a1.5 1.5 0 1 0 0-3C8.8 2 8 3.6 8 5Z',
  copy: 'M5.5 5.5h7a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Zm-2 5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v.5',
  share:
    'M11.5 5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Zm-7 4.75a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Zm7 4.75a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM6 7.1l4-2.2M6 8.9l4 2.2',
  eye: 'M1.5 8s2.5-4.25 6.5-4.25S14.5 8 14.5 8 12 12.25 8 12.25 1.5 8 1.5 8Zm6.5 1.75a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z',
  eyeOff:
    'M2 2l12 12M6.7 6.8A1.75 1.75 0 0 0 9.2 9.3M3.9 4.7C2.4 5.9 1.5 8 1.5 8s2.5 4.25 6.5 4.25c1.3 0 2.5-.4 3.5-1M6.4 3.9c.5-.1 1-.15 1.6-.15 4 0 6.5 4.25 6.5 4.25s-.7 1.2-1.9 2.2',
  message:
    'M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H6.5L3 14v-2.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z',
  plus: 'M8 3v10M3 8h10',
  trash: 'M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.5',
  key: 'M6 9.5a3.5 3.5 0 1 1 3.1-5.1L14 4.5v2h-1.5V8H11v1.5H9.1A3.5 3.5 0 0 1 6 9.5Zm-.5-3h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Marca do produto Papelzin: papelzinho pop-art amarelo com dobra rosa e contorno em tinta preta. */
export function ProductMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="mark">
      <path d="M7 5h11l5 5v15H7V5Z" fill="#111111" />
      <path
        d="M4.5 2.5h11l5 5v15h-16v-20Z"
        fill="var(--comic-yellow, #ffd426)"
        stroke="#111111"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 2.5v5h5Z"
        fill="var(--comic-pink, #ff4d8d)"
        stroke="#111111"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 17.5v-7h3.2a2.2 2.2 0 1 1 0 4.4H9.5"
        fill="none"
        stroke="#111111"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
