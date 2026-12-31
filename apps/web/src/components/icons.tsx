import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function CheckIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="m3 8.6 3.2 3.2L13 4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** F and J, the two keys with a bump, where both hands find their place. */
export function LogoMark(props: IconProps) {
  return (
    <svg viewBox="0 0 34 16" aria-hidden="true" focusable="false" {...props}>
      <rect width="16" height="16" rx="3.5" fill="var(--left)" />
      <rect x="18" width="16" height="16" rx="3.5" fill="var(--right)" />
      <path
        d="M5 11.75h6M23 11.75h6"
        stroke="var(--surface)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
