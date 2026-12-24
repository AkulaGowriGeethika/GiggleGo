import { useState } from 'react';
import {
  BookOpen,
  Compass,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Mountain,
  Palette,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Product, REWARD_TYPE_LABELS } from '../../types/gigglego';

interface ProductVisualProps {
  product: Pick<Product, 'name' | 'imageUrl' | 'artworkKey' | 'category' | 'rewardType'>;
  className?: string;
  showTypeTag?: boolean;
}

const ARTWORK_PALETTES: Record<string, { bg: string; fg: string; accent: string }> = {
  toys: { bg: 'from-amber-50 to-orange-100', fg: 'text-amber-900', accent: 'text-orange-600' },
  books: { bg: 'from-emerald-50 to-stone-100', fg: 'text-emerald-950', accent: 'text-emerald-700' },
  sports: { bg: 'from-lime-50 to-emerald-100', fg: 'text-emerald-900', accent: 'text-lime-700' },
  entertainment: { bg: 'from-sky-50 to-indigo-100', fg: 'text-indigo-950', accent: 'text-sky-700' },
  adventure: { bg: 'from-cyan-50 to-amber-50', fg: 'text-teal-950', accent: 'text-cyan-700' },
  learning: { bg: 'from-indigo-50 to-sky-100', fg: 'text-indigo-950', accent: 'text-indigo-700' },
  family: { bg: 'from-rose-50 to-amber-50', fg: 'text-stone-900', accent: 'text-rose-600' },
  surprise: { bg: 'from-amber-50 to-rose-100', fg: 'text-rose-950', accent: 'text-amber-600' },
  journal: { bg: 'from-emerald-50 to-teal-100', fg: 'text-emerald-800', accent: 'text-teal-600' },
  chess: { bg: 'from-amber-50 to-stone-200', fg: 'text-amber-950', accent: 'text-amber-700' },
  origami: { bg: 'from-sky-50 to-indigo-100', fg: 'text-indigo-900', accent: 'text-sky-600' },
  jumprope: { bg: 'from-orange-50 to-amber-100', fg: 'text-orange-900', accent: 'text-orange-600' },
  watercolor: { bg: 'from-rose-50 to-amber-50', fg: 'text-stone-800', accent: 'text-amber-600' },
  rover: { bg: 'from-sky-50 to-slate-100', fg: 'text-slate-800', accent: 'text-sky-700' },
  telescope: { bg: 'from-indigo-50 to-stone-100', fg: 'text-slate-900', accent: 'text-amber-700' },
  backpack: { bg: 'from-teal-50 to-amber-50', fg: 'text-teal-900', accent: 'text-amber-700' },
};

function getCategoryIcon(category: string) {
  switch (category) {
    case 'Toys & Games':
      return Sparkles;
    case 'Books & Stationery':
    case 'Reading':
      return BookOpen;
    case 'Creative Kits':
    case 'Creativity':
      return Palette;
    case 'Sports & Outdoor':
    case 'Fitness':
      return Trophy;
    case 'Outdoor play':
      return Compass;
    case 'Gaming & Entertainment':
      return Gamepad2;
    case 'Adventure & Experiences':
      return Mountain;
    case 'Learning Experiences':
      return GraduationCap;
    case 'Family Experiences':
      return Heart;
    default:
      return Gift;
  }
}

export function ProductVisual({ product, className = '', showTypeTag = false }: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasRealImage = Boolean(
    product.imageUrl &&
      !imgFailed &&
      (product.imageUrl.startsWith('/') ||
        product.imageUrl.startsWith('https://') ||
        product.imageUrl.startsWith('data:image/')),
  );
  const palette = ARTWORK_PALETTES[product.artworkKey] ?? {
    bg: 'from-stone-50 to-amber-50',
    fg: 'text-stone-700',
    accent: 'text-amber-700',
  };
  const FallbackIcon = getCategoryIcon(product.category);
  const typeLabel = product.rewardType ? REWARD_TYPE_LABELS[product.rewardType] : null;

  return (
    <div className={`relative overflow-hidden ${hasRealImage ? 'bg-stone-100' : `flex items-center justify-center bg-gradient-to-br ${palette.bg}`} ${className}`}>
      {hasRealImage ? (
        <img
          src={product.imageUrl}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className={`flex flex-col items-center gap-2 ${palette.fg}`}>
          <FallbackIcon className="h-10 w-10" strokeWidth={1.6} />
          <span className="text-xs font-medium">{product.category}</span>
        </div>
      )}
      {showTypeTag && typeLabel && (
        <span className="absolute bottom-2 left-2 rounded-md bg-stone-900/75 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white backdrop-blur-sm">
          {typeLabel}
        </span>
      )}
    </div>
  );
}
