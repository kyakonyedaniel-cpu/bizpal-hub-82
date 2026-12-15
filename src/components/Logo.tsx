import { useId } from 'react';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
}

/**
 * SmartBiz mark: an emerald gradient squircle holding a hand-drawn "S"
 * ribbon finished with an amber spark.
 */
export const Logo = ({ className }: LogoProps) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradientId = `sb-logo-${uid}`;

  return (
    <svg
      viewBox="0 0 40 40"
      className={cn('h-8 w-8', className)}
      role="img"
      aria-label="SmartBiz"
    >
      <defs>
        <linearGradient id={gradientId} x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="0.55" stopColor="#34D399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="12" fill={`url(#${gradientId})`} />
      <rect
        x="1.75"
        y="1.75"
        width="36.5"
        height="36.5"
        rx="11.25"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.28"
        strokeWidth="0.75"
      />
      <text
        x="21"
        y="28.6"
        textAnchor="middle"
        fontFamily="'Fraunces', 'Space Grotesk', Georgia, serif"
        fontStyle="italic"
        fontWeight={560}
        fontSize="25"
        fill="#06120C"
      >
        S
      </text>
      <circle cx="30.4" cy="9.6" r="2.4" fill="#FCD34D" />
    </svg>
  );
};

export default Logo;
