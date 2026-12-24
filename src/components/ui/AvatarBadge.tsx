import { AvatarKey, GENERATED_ASSETS } from '../../types/gigglego';

interface AvatarBadgeProps {
  avatarKey: AvatarKey | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

export const AVATAR_OPTIONS: Array<{ key: AvatarKey; label: string }> = [
  { key: 'panda', label: 'Red Panda' },
  { key: 'fox', label: 'Trail Fox' },
  { key: 'owl', label: 'Night Owl' },
  { key: 'astronaut', label: 'Star Cadet' },
  { key: 'hiker', label: 'Camp Hiker' },
  { key: 'spark', label: 'Bolt Scout' },
];

export function AvatarBadge({ avatarKey, size = 'md', className = '' }: AvatarBadgeProps) {
  const dim = SIZE_CLASSES[size];

  if (avatarKey === 'panda') {
    return (
      <div className={`${dim} shrink-0 overflow-hidden rounded-full bg-emerald-50 ring-2 ring-white shadow-sm ${className}`}>
        <img
          src={GENERATED_ASSETS.mascot}
          alt="Red panda explorer avatar"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const renderSvg = () => {
    switch (avatarKey) {
      case 'fox':
        return (
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <rect width="64" height="64" fill="#FEF3C7" />
            <polygon points="16,28 22,10 30,24" fill="#EA580C" />
            <polygon points="48,28 42,10 34,24" fill="#EA580C" />
            <ellipse cx="32" cy="36" rx="18" ry="15" fill="#F97316" />
            <path d="M14 36 C20 46, 28 48, 32 48 C36 48, 44 46, 50 36 L44 33 L32 41 L20 33 Z" fill="#FFFBEB" />
            <circle cx="25" cy="33" r="2.6" fill="#1C1917" />
            <circle cx="39" cy="33" r="2.6" fill="#1C1917" />
            <circle cx="32" cy="40" r="3" fill="#1C1917" />
          </svg>
        );
      case 'owl':
        return (
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <rect width="64" height="64" fill="#E0F2FE" />
            <ellipse cx="32" cy="38" rx="18" ry="19" fill="#334155" />
            <circle cx="24" cy="30" r="8" fill="#FFFFFF" />
            <circle cx="40" cy="30" r="8" fill="#FFFFFF" />
            <circle cx="24" cy="30" r="3.4" fill="#0F172A" />
            <circle cx="40" cy="30" r="3.4" fill="#0F172A" />
            <polygon points="28,36 36,36 32,43" fill="#F59E0B" />
            <ellipse cx="32" cy="49" rx="9" ry="6" fill="#CBD5E1" />
          </svg>
        );
      case 'astronaut':
        return (
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <rect width="64" height="64" fill="#E0E7FF" />
            <circle cx="32" cy="32" r="20" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.5" />
            <rect x="17" y="21" width="30" height="22" rx="11" fill="#0F172A" />
            <circle cx="25" cy="28" r="2.5" fill="#7DD3FC" />
            <circle cx="39" cy="28" r="2.5" fill="#7DD3FC" />
            <path d="M27 36 Q32 40 37 36" fill="none" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        );
      case 'hiker':
        return (
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <rect width="64" height="64" fill="#DCFCE7" />
            <path d="M12 52 L32 22 L52 52 Z" fill="#15803D" />
            <path d="M26 31 L32 22 L38 31 L34 29 L32 33 L30 29 Z" fill="#F8FAFC" />
            <circle cx="46" cy="18" r="6" fill="#FBBF24" />
            <path d="M24 52 C28 42, 36 42, 40 52" fill="#D97706" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <rect width="64" height="64" fill="#F1F5F9" />
            <circle cx="32" cy="32" r="20" fill="#0F766E" />
            <polygon points="34,15 21,35 31,35 28,49 43,29 33,29" fill="#FDE047" />
          </svg>
        );
    }
  };

  return (
    <div className={`${dim} shrink-0 overflow-hidden rounded-full ring-2 ring-white shadow-sm ${className}`}>
      {renderSvg()}
    </div>
  );
}
