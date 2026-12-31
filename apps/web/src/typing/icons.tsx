import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Stands for a line break. */
export function EnterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 3v5.5H3.5M6.5 5.2 3.2 8.5l3.3 3.3" />
    </Icon>
  );
}

/** Stands for a space, which would otherwise be invisible. */
export function SpaceIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 9v3.2h11V9" />
    </Icon>
  );
}
