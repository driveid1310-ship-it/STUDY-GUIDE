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
      {/* Sharp geometric diamond/prism mark inspired by studio precision */}
      <rect width="28" height="28" fill="#090909" stroke="#30272A" strokeWidth="1" />
      <path d="M14 4L24 14L14 24L4 14L14 4Z" fill="#B00020" />
      <path d="M14 9L19 14L14 19L9 14L14 9Z" fill="#090909" />
      <rect x="12.5" y="12.5" width="3" height="3" fill="#D7263D" />
    </svg>
  );
}
