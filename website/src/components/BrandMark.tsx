export function BrandMark({
  size = 26,
  variant = 'oxblood',
}: {
  size?: number;
  variant?: 'oxblood' | 'light';
}) {
  const isLight = variant === 'light';
  const bg = isLight ? '#FFF9F1' : '#3B101B';
  const fg = isLight ? '#3B101B' : '#FFF9F1';
  const accent = isLight ? '#6E263D' : '#D9C5A5';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="4" fill={bg} />
      {/* Stylized open-book / colophon emblem */}
      <path
        d="M6.5 8.5C9.2 8.5 11.8 9.2 14 10.6C16.2 9.2 18.8 8.5 21.5 8.5V19.2C18.8 19.2 16.2 19.9 14 21.2C11.8 19.9 9.2 19.2 6.5 19.2V8.5Z"
        stroke={fg}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path d="M14 10.6V21.2" stroke={accent} strokeWidth="1.35" />
      <circle cx="14" cy="6.2" r="1.4" fill="#C47B64" />
    </svg>
  );
}
