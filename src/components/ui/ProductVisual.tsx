import { useState } from 'react';
import { BookOpen, Compass, Gift, Palette, Sparkles, Trophy } from 'lucide-react';
import { Product } from '../../types/gigglego';

interface ProductVisualProps {
  product: Pick<Product, 'name' | 'imageUrl' | 'artworkKey' | 'category'>;
  className?: string;
}

const ARTWORK_PALETTES: Record<string, { bg: string; fg: string; accent: string }> = {
  journal: { bg: 'from-emerald-50 to-teal-100', fg: 'text-emerald-800', accent: 'text-teal-600' },
  chess: { bg: 'from-amber-50 to-stone-200', fg: 'text-amber-950', accent: 'text-amber-700' },
  origami: { bg: 'from-sky-50 to-indigo-100', fg: 'text-indigo-900', accent: 'text-sky-600' },
  jumprope: { bg: 'from-orange-50 to-amber-100', fg: 'text-orange-900', accent: 'text-orange-600' },
  watercolor: { bg: 'from-rose-50 to-amber-50', fg: 'text-stone-800', accent: 'text-amber-600' },
  rover: { bg: 'from-sky-50 to-slate-100', fg: 'text-slate-800', accent: 'text-sky-700' },
  telescope: { bg: 'from-indigo-50 to-stone-100', fg: 'text-slate-900', accent: 'text-amber-700' },
  backpack: { bg: 'from-teal-50 to-amber-50', fg: 'text-teal-900', accent: 'text-amber-700' },
};

function renderCustomSvg(artworkKey: string) {
  switch (artworkKey) {
    case 'journal':
      return (
        <svg viewBox="0 0 240 180" className="w-40 h-32" aria-hidden="true">
          <rect x="48" y="24" width="108" height="132" rx="10" fill="#1F6E57" />
          <rect x="58" y="24" width="12" height="132" fill="#154D3D" />
          <rect x="78" y="46" width="60" height="44" rx="4" fill="#F2F7F4" />
          <path d="M95 78 C95 60, 118 54, 121 72 C108 74, 102 76, 95 78 Z" fill="#2A9D8F" />
          <circle cx="176" cy="64" r="24" fill="#FFFFFF" stroke="#B45309" strokeWidth="6" />
          <line x1="194" y1="81" x2="210" y2="108" stroke="#92400E" strokeWidth="7" strokeLinecap="round" />
          <line x1="76" y1="112" x2="136" y2="112" stroke="#D1FAE5" strokeWidth="4" strokeLinecap="round" />
          <line x1="76" y1="126" x2="118" y2="126" stroke="#A7F3D0" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'chess':
      return (
        <svg viewBox="0 0 240 180" className="w-40 h-32" aria-hidden="true">
          <rect x="40" y="34" width="160" height="112" rx="8" fill="#5C3D2E" />
          <g transform="translate(56, 48)">
            <rect x="0" y="0" width="32" height="21" fill="#F3E6D3" />
            <rect x="32" y="0" width="32" height="21" fill="#7D523C" />
            <rect x="64" y="0" width="32" height="21" fill="#F3E6D3" />
            <rect x="96" y="0" width="32" height="21" fill="#7D523C" />
            <rect x="0" y="21" width="32" height="21" fill="#7D523C" />
            <rect x="32" y="21" width="32" height="21" fill="#F3E6D3" />
            <rect x="64" y="21" width="32" height="21" fill="#7D523C" />
            <rect x="96" y="21" width="32" height="21" fill="#F3E6D3" />
            <rect x="0" y="42" width="32" height="21" fill="#F3E6D3" />
            <rect x="32" y="42" width="32" height="21" fill="#7D523C" />
            <rect x="64" y="42" width="32" height="21" fill="#F3E6D3" />
            <rect x="96" y="42" width="32" height="21" fill="#7D523C" />
            <rect x="0" y="63" width="32" height="21" fill="#7D523C" />
            <rect x="32" y="63" width="32" height="21" fill="#F3E6D3" />
            <rect x="64" y="63" width="32" height="21" fill="#7D523C" />
            <rect x="96" y="63" width="32" height="21" fill="#F3E6D3" />
          </g>
          <circle cx="96" cy="70" r="10" fill="#FDE68A" stroke="#78350F" strokeWidth="2.5" />
          <circle cx="144" cy="108" r="10" fill="#292524" stroke="#F59E0B" strokeWidth="2.5" />
        </svg>
      );
    case 'origami':
      return (
        <svg viewBox="0 0 240 180" className="w-40 h-32" aria-hidden="true">
          <polygon points="56,128 118,52 132,128" fill="#3B82F6" />
          <polygon points="118,52 186,92 132,128" fill="#60A5FA" />
          <polygon points="118,52 94,30 132,68" fill="#F59E0B" />
          <polygon points="132,128 186,92 172,144" fill="#1D4ED8" />
          <polygon points="44,128 84,104 94,146" fill="#F97316" />
          <circle cx="148" cy="78" r="3.5" fill="#0F172A" />
        </svg>
      );
    case 'jumprope':
      return (
        <svg viewBox="0 0 240 180" className="w-40 h-32" aria-hidden="true">
          <path d="M72 48 C40 148, 200 148, 168 48" fill="none" stroke="#EA580C" strokeWidth="10" strokeLinecap="round" />
          <rect x="61" y="28" width="22" height="44" rx="7" fill="#B45309" />
          <rect x="157" y="28" width="22" height="44" rx="7" fill="#B45309" />
          <rect x="61" y="54" width="22" height="10" fill="#FDE68A" />
          <rect x="157" y="54" width="22" height="10" fill="#FDE68A" />
        </svg>
      );
    default:
      return null;
  }
}

export function ProductVisual({ product, className = '' }: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasRealImage = Boolean(product.imageUrl && !imgFailed && (product.imageUrl.startsWith('/') || product.imageUrl.startsWith('https://')));
  const palette = ARTWORK_PALETTES[product.artworkKey] ?? {
    bg: 'from-slate-50 to-slate-100',
    fg: 'text-slate-700',
    accent: 'text-slate-500',
  };

  if (hasRealImage) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={product.imageUrl}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const customSvg = renderCustomSvg(product.artworkKey);
  const FallbackIcon =
    product.category === 'Reading'
      ? BookOpen
      : product.category === 'Creativity'
        ? Palette
        : product.category === 'Outdoor play'
          ? Compass
          : product.category === 'Fitness'
            ? Trophy
            : product.category === 'Nature'
              ? Sparkles
              : Gift;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br ${palette.bg} ${className}`}
    >
      {customSvg ?? (
        <div className={`flex flex-col items-center gap-2 ${palette.fg}`}>
          <FallbackIcon className="h-10 w-10" strokeWidth={1.6} />
          <span className="text-xs font-medium">{product.category}</span>
        </div>
      )}
    </div>
  );
}
