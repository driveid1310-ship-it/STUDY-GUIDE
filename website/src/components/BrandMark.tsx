export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="6" fill="#141A1F" stroke="rgba(73, 227, 163, 0.45)" strokeWidth="1.25" />
      <path
        d="M7.5 9.5L14 6.5L20.5 9.5V18.5L14 21.5L7.5 18.5V9.5Z"
        stroke="#49E3A3"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M14 6.5V21.5" stroke="#49E3A3" strokeOpacity="0.45" strokeWidth="1.25" />
      <circle cx="14" cy="14" r="2.2" fill="#49E3A3" />
    </svg>
  );
}
