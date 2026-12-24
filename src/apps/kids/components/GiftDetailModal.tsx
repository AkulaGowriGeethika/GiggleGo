import { useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coins,
  Heart,
  Info,
  Package,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import {
  AGE_GROUP_LABELS,
  Product,
  REWARD_TYPE_LABELS,
} from '../../../types/gigglego';
import { ProductVisual } from '../../../components/ui/ProductVisual';

interface GiftDetailModalProps {
  product: Product;
  coinBalance: number;
  wishlisted: boolean;
  requesting: boolean;
  accentBtnClass: string;
  onClose: () => void;
  onToggleWishlist: (product: Product) => void;
  onRequestGift: (product: Product) => void;
}

export function GiftDetailModal({
  product,
  coinBalance,
  wishlisted,
  requesting,
  accentBtnClass,
  onClose,
  onToggleWishlist,
  onRequestGift,
}: GiftDetailModalProps) {
  const images = (product.imageUrls && product.imageUrls.length > 0
    ? product.imageUrls
    : product.imageUrl
      ? [product.imageUrl]
      : []
  ).filter(Boolean);

  const [activeIdx, setActiveIdx] = useState(0);
  const currentUrl = images[activeIdx] ?? product.imageUrl;

  const today = new Date().toISOString().slice(0, 10);
  const isExpired = Boolean(product.expiryDate && product.expiryDate < today);
  const outOfStock = product.stockQuantity < 1;
  const canAfford = coinBalance >= product.priceCoins;
  const disabled = outOfStock || isExpired || !canAfford || requesting;
  const rewardType = product.rewardType ?? 'PHYSICAL';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gift-detail-title"
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white border border-stone-200 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-700 border border-stone-200 hover:bg-stone-100"
          aria-label="Close gift details"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid md:grid-cols-12">
          {/* Gallery Column */}
          <div className="md:col-span-6 bg-stone-50 p-4 sm:p-5 flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl border border-stone-200 aspect-[4/3]">
              <ProductVisual
                product={{ ...product, imageUrl: currentUrl }}
                className="h-full w-full"
                showTypeTag
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i - 1 + images.length) % images.length)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-stone-800 border border-stone-200 hover:bg-white"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => (i + 1) % images.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-stone-800 border border-stone-200 hover:bg-white"
                    aria-label="Next image"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((url, idx) => (
                  <button
                    key={`${product.productId}_img_${idx}`}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`h-14 w-18 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                      idx === activeIdx ? 'border-teal-600' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${product.name} preview ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details Column */}
          <div className="md:col-span-6 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  {product.category}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {REWARD_TYPE_LABELS[rewardType]}
                </p>
                <h2
                  id="gift-detail-title"
                  className="font-display text-2xl font-bold text-stone-900 mt-1 pr-6"
                >
                  {product.name}
                </h2>
              </div>

              <div className="flex items-center justify-between border-y border-stone-100 py-3">
                <div className="flex items-center gap-1.5">
                  <Coins className="h-5 w-5 text-amber-600" />
                  <span className="font-mono text-xl font-bold text-amber-800 tabular-nums">
                    {product.priceCoins}
                  </span>
                  <span className="text-xs text-stone-500">GiggleCoins</span>
                </div>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    isExpired
                      ? 'text-rose-700'
                      : outOfStock
                        ? 'text-rose-700'
                        : product.stockQuantity <= 5
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                  }`}
                >
                  {isExpired
                    ? 'Expired'
                    : outOfStock
                      ? 'Out of stock'
                      : `${product.stockQuantity} available`}
                </span>
              </div>

              <p className="text-sm text-stone-700 leading-relaxed">{product.description}</p>

              <div className="space-y-2.5 text-xs text-stone-600 bg-stone-50 rounded-xl p-4 border border-stone-100">
                <div className="flex items-start gap-2">
                  <Info className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-stone-800">Ages:</strong>{' '}
                    {product.ageSuitability.map((g) => AGE_GROUP_LABELS[g]).join(', ')}
                  </span>
                </div>

                {product.fulfillmentDetails && (
                  <div className="flex items-start gap-2">
                    {rewardType === 'PHYSICAL' ? (
                      <Package className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    ) : (
                      <Ticket className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong className="text-stone-800">
                        {rewardType === 'PHYSICAL' ? 'Delivery:' : 'Experience details:'}
                      </strong>{' '}
                      {product.fulfillmentDetails}
                    </span>
                  </div>
                )}

                {product.voucherProvider && (
                  <div className="flex items-start gap-2">
                    <Ticket className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-800">Provider:</strong> {product.voucherProvider}
                    </span>
                  </div>
                )}

                {product.expiryDate && (
                  <div className="flex items-start gap-2">
                    <CalendarClock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span className="tabular-nums">
                      <strong className="text-stone-800">Valid until:</strong> {product.expiryDate}
                    </span>
                  </div>
                )}

                {product.redemptionConditions && (
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 text-stone-500 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-stone-800">Conditions:</strong> {product.redemptionConditions}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    wishlisted
                      ? 'border-rose-300 bg-rose-50 text-rose-600'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                >
                  <Heart className={`h-5 w-5 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRequestGift(product)}
                  className={`flex-1 h-11 rounded-xl px-5 text-sm font-bold transition-colors disabled:opacity-45 ${accentBtnClass}`}
                >
                  {isExpired
                    ? 'Reward expired'
                    : outOfStock
                      ? 'Out of stock'
                      : !canAfford
                        ? `Need ${product.priceCoins - coinBalance} more GiggleCoins`
                        : requesting
                          ? 'Sending request...'
                          : 'Request gift (Parent approves)'}
                </button>
              </div>
              <p className="text-[11px] text-stone-500 text-center">
                Your parent must approve every redemption before coins are spent or stock is reserved.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
