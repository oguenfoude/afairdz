'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  CheckCircle2,
  ShoppingBag,
  Check,
  Gift,
  ChevronLeft,
  ChevronRight,
  Truck,
  RefreshCw,
  MessageCircle,
  Wallet,
  Package
} from 'lucide-react';
import {
  wilayas,
  getWilayaById,
  getAllCommunesForWilaya,
  getWilayaDisplayName,
  Commune
} from '@/data/wilayas';
import { trackFBPixel } from '@/components/FacebookPixel';
import { FALLBACK_MODELS, FALLBACK_SETTINGS, type FeeOverride } from '@/lib/fallback';
import { SITE_CONFIG, formatDzd, dzdToMetaValue, getWhatsAppUrl, getWhatsAppOrderMessage } from '@/lib/config';
import { computePricing, getQuantityPricing } from '@/lib/pricing';
import { sanitizePhoneInput, isValidAlgerianPhone, normalizeAlgerianPhone } from '@/lib/phone';
import { captureAttribution, getEventId } from '@/lib/attribution';

interface WatchModel {
  id: string | number;
  name: string;
  image: string;
  badge?: string;
  colorName?: string;
  description?: string;
  available?: boolean;
  order?: number;
}

interface OrderSuccessModel {
  modelId: string | number;
  modelName: string;
  image: string;
}

interface OrderSuccessData {
  orderId: string;
  fullName: string;
  phone: string;
  wilayaName: string;
  communeName: string;
  deliveryType: string;
  addressDetails?: string;
  quantity: number;
  productPrice?: number;
  deliveryFee?: number;
  discount?: number;
  totalPrice: number;
  selectedModels: OrderSuccessModel[];
  isDuplicate?: boolean;
}

const setHasOrderedCookie = () => {
  if (typeof document !== 'undefined') {
    document.cookie = "hasOrdered=true; max-age=86400; path=/";
  }
};

// In-page guard for the current JS context. storage guards cover reloads / new tabs.
const firedPurchaseOrderIds = new Set<string>();

const isPurchasePixelAlreadyFired = (orderId: string): boolean => {
  if (typeof window === 'undefined') return true;
  if (firedPurchaseOrderIds.has(orderId)) return true;
  const firedKey = `pixel_purchase_${orderId}`;
  try {
    if (localStorage.getItem(firedKey) === 'true' || sessionStorage.getItem(firedKey) === 'true') {
      firedPurchaseOrderIds.add(orderId);
      return true;
    }
    localStorage.setItem(firedKey, 'true');
    sessionStorage.setItem(firedKey, 'true');
  } catch {
    /* storage unavailable: the in-memory Set above still prevents duplicates on this page */
  }
  firedPurchaseOrderIds.add(orderId);
  return false;
};

export default function AlgerianWatchLandingPage() {
  const [selectedModel, setSelectedModel] = useState<WatchModel | null>(null);
  const [availableModels, setAvailableModels] = useState<WatchModel[]>(FALLBACK_MODELS);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [notices, setNotices] = useState(FALLBACK_SETTINGS.notices ?? '');
  const [feeOverrides, setFeeOverrides] = useState<FeeOverride[]>([]);
  const [quantity, setQuantity] = useState<number>(1);

  // Form Inputs
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [wilayaId, setWilayaId] = useState<number | ''>('');
  const [communeName, setCommuneName] = useState<string>('');
  const [deliveryType, setDeliveryType] = useState<'domicile' | 'desk'>('domicile');
  const [addressDetails, setAddressDetails] = useState('');

  // UI States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [orderSuccess, setOrderSuccess] = useState<OrderSuccessData | null>(null);

  // Swipe State for Image Gallery
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  // Manual preview: arrows/swipe move through images only when nothing is picked.
  // No auto-slide — the viewer stays still until the user acts.
  // Preview is display-only — selection stays null until an explicit pick.
  const [previewIndex, setPreviewIndex] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch('/api/models').then(r => r.json()).catch(() => []),
      fetch('/api/settings').then(r => r.json()).catch(() => ({})),
      fetch('/api/fees').then(r => r.json()).catch(() => []),
    ]).then(([modelsData, settingsData, feesData]) => {
      const avail = (Array.isArray(modelsData) ? modelsData : [])
        .filter((m: WatchModel) => m.available !== false)
        .sort((a: WatchModel, b: WatchModel) => (a.order || 0) - (b.order || 0));
      setAvailableModels(avail);
      if (typeof settingsData?.notices === 'string') setNotices(settingsData.notices);
      if (Array.isArray(feesData)) setFeeOverrides(feesData);
      setModelsLoading(false);
    }).catch(() => setModelsLoading(false));
  }, []);

  useEffect(() => {
    captureAttribution();
  }, []);

  const displayModel = selectedModel ?? availableModels[previewIndex] ?? FALLBACK_MODELS[0];

  const handleNextImage = () => {
    if (!selectedModel) {
      setPreviewIndex((i) => (i + 1) % availableModels.length);
      return;
    }
    const currentIndex = availableModels.findIndex(m => m.id === selectedModel?.id);
    const nextIndex = (currentIndex + 1) % availableModels.length;
    setSelectedModel(availableModels[nextIndex]);
  };

  const handlePrevImage = () => {
    if (!selectedModel) {
      setPreviewIndex((i) => (i - 1 + availableModels.length) % availableModels.length);
      return;
    }
    const currentIndex = availableModels.findIndex(m => m.id === selectedModel?.id);
    const prevIndex = currentIndex === 0 ? availableModels.length - 1 : currentIndex - 1;
    setSelectedModel(availableModels[prevIndex]);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEndEvent = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;

    // In RTL, swiping left (finger moves left, distance > 0) usually goes to next
    if (distance > 50) handleNextImage();
    if (distance < -50) handlePrevImage();
  };

  // References
  const formSectionRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);
  const hasFiredPixelRef = useRef(false);
  const viewContentFiredRef = useRef(false);
  const initiateCheckoutFiredRef = useRef(false);
  const isOrderCompletedRef = useRef(false);
  const loggedLeadsRef = useRef<Set<string>>(new Set());

  // Trigger confetti celebration when FRESH Success Screen mounts only.
  // Duplicates show a call-notice instead — no celebration, no new-order wording.
  useEffect(() => {
    if (orderSuccess && !orderSuccess.isDuplicate && !hasFiredPixelRef.current) {
      hasFiredPixelRef.current = true;
      // Loaded on demand so first paint stays light
      import('canvas-confetti').then(m => m.default({ particleCount: 150, spread: 80, origin: { y: 0.5 } })).catch(() => {});
    }
  }, [orderSuccess]);

  // ViewContent once on product page load
  useEffect(() => {
    if (viewContentFiredRef.current) return;
    viewContentFiredRef.current = true;
    trackFBPixel(
      'ViewContent',
      {
        value: dzdToMetaValue(SITE_CONFIG.product.priceDzd),
        currency: SITE_CONFIG.product.metaCurrency,
        content_name: SITE_CONFIG.product.title,
        content_type: 'product',
        content_ids: [String(FALLBACK_MODELS[0]?.id ?? 'watch')],
      },
      { eventID: getEventId('ViewContent') }
    );
  }, []);

  const currentWilaya = wilayaId ? getWilayaById(Number(wilayaId)) : undefined;
  const communesList: Commune[] = wilayaId ? getAllCommunesForWilaya(Number(wilayaId)) : [];
  const currentCommune = communesList.find(c => c.commune_name === communeName);

  // Admin overrides win: commune-level first, then wilaya default, then bundled static fee
  const wilayaOverride = wilayaId ? feeOverrides.find(o => o.wilayaId === Number(wilayaId) && !o.communeId) : undefined;
  const communeOverride = wilayaId && currentCommune
    ? feeOverrides.find(o => o.wilayaId === Number(wilayaId) && o.communeId === currentCommune.commune_id)
    : undefined;

  const domicileFee = communeOverride?.home ?? wilayaOverride?.home ?? currentCommune?.domicile?.fee_da ?? 650;
  const deskFee = communeOverride?.office ?? wilayaOverride?.office ?? currentCommune?.stop_desk?.fee_da ?? 450;
  const currentDeliveryFee = deliveryType === 'desk' ? deskFee : domicileFee;

  const hasLocation = Boolean(wilayaId && communeName);
  const pricing = computePricing(
    quantity,
    SITE_CONFIG.product.priceDzd,
    hasLocation ? currentDeliveryFee : 0
  );
  const totalPrice = pricing.totalPrice;
  const quantityOptions = getQuantityPricing();

  const fireInitiateCheckout = () => {
    if (initiateCheckoutFiredRef.current) return;
    initiateCheckoutFiredRef.current = true;
    const contentIds = selectedModel
      ? [String(selectedModel.id)]
      : availableModels.slice(0, 1).map(m => String(m.id));
    trackFBPixel(
      'InitiateCheckout',
      {
        value: dzdToMetaValue(pricing.subtotal),
        currency: SITE_CONFIG.product.metaCurrency,
        num_items: quantity,
        content_name: SITE_CONFIG.product.title,
        content_type: 'product',
        content_ids: contentIds.length > 0 ? contentIds : [String(FALLBACK_MODELS[0]?.id ?? 'watch')],
      },
      { eventID: getEventId('InitiateCheckout') }
    );
  };

  const scrollToCheckout = () => {
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const focusCheckoutForm = () => {
    scrollToCheckout();
    window.setTimeout(() => {
      firstInputRef.current?.focus({ preventScroll: true });
    }, 350);
  };

  const handleHeroCta = () => {
    fireInitiateCheckout();
    scrollToCheckout();
  };

  const handleWhatsAppClick = () => {
    // Meta events are fired ONLY from the website order flow (no WhatsApp tracking).
    const url = getWhatsAppUrl(getWhatsAppOrderMessage());
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      focusCheckoutForm();
    }
  };

  const logAbandonedLead = (stage: string) => {
    if (isOrderCompletedRef.current) return;
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem('hasOrdered') === 'true' || document.cookie.includes('hasOrdered=true')) {
          return;
        }
      } catch {
        /* storage unavailable */
      }
    }

    // Strict validation: required form fields must be valid (address is optional).
    if (
      !selectedModel ||
      fullName.trim().length < 2 ||
      !isValidAlgerianPhone(phone) ||
      !wilayaId ||
      !communeName
    ) {
      return;
    }

    const normalizedPhone = normalizeAlgerianPhone(phone);
    if (loggedLeadsRef.current.has(normalizedPhone)) return;
    loggedLeadsRef.current.add(normalizedPhone);

    const payload = {
      fullName: fullName.trim(),
      phone: normalizedPhone,
      wilayaName: currentWilaya ? currentWilaya.wilaya_name : '',
      communeName: communeName || '',
      deliveryType,
      addressDetails: deliveryType === 'domicile' ? addressDetails.trim() : '',
      selectedModels: [{
        modelId: selectedModel.id,
        modelName: selectedModel.name,
        image: selectedModel.image
      }],
      estimatedTotal: totalPrice,
      stage
    };

    // Internal server notification only - zero Meta ads events fired
    const payloadStr = JSON.stringify(payload);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payloadStr], { type: 'application/json' });
        navigator.sendBeacon('/api/abandoned-lead', blob);
      } else {
        fetch('/api/abandoned-lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadStr,
          keepalive: true
        }).catch(() => {});
      }
    } catch {
      fetch('/api/abandoned-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadStr,
        keepalive: true
      }).catch(() => {});
    }
  };

  useEffect(() => {
    // Only capture when all required fields are valid and the user leaves without ordering
    const isFormFullyFilled =
      Boolean(selectedModel) &&
      fullName.trim().length >= 2 &&
      isValidAlgerianPhone(phone) &&
      Boolean(wilayaId) &&
      Boolean(communeName);

    const handleLeave = () => {
      if (isFormFullyFilled && !isOrderCompletedRef.current) {
        logAbandonedLead('page_leave');
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isFormFullyFilled && !isOrderCompletedRef.current) {
        logAbandonedLead('tab_hidden');
      }
    };

    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, fullName, wilayaId, communeName, deliveryType, selectedModel, addressDetails, quantity]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setErrorMessage('');

    if (!selectedModel) { setErrorMessage('يرجى اختيار الموديل المطلوب أولاً.'); return; }
    if (fullName.trim().length < 2) { setErrorMessage('يرجى إدخال الاسم واللقب.'); return; }
    if (!isValidAlgerianPhone(phone)) { setErrorMessage('يرجى إدخال رقم هاتف جزائري صحيح (05 / 06 / 07 أو +213).'); return; }
    if (!wilayaId) { setErrorMessage('يرجى اختيار ولاية التوصيل.'); return; }
    if (!communeName) { setErrorMessage('يرجى اختيار البلدية.'); return; }

    // Immediately stop abandoned lead tracking when order is submitted
    isOrderCompletedRef.current = true;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const model = selectedModel;
    const orderPayload = {
      fullName: fullName.trim(),
      phone: normalizeAlgerianPhone(phone),
      wilayaId: Number(wilayaId),
      wilayaName: currentWilaya ? currentWilaya.wilaya_name : '',
      communeName,
      deliveryType,
      addressDetails: deliveryType === 'domicile' ? addressDetails.trim() : '',
      // Money values are computed server-side (see POST /api/order); the browser
      // only sends what was selected, so the recorded order/Purchase value cannot drift.
      quantity: pricing.quantity,
      selectedModels: [{
        modelId: model.id,
        modelName: model.name,
        image: model.image
      }],
      attribution: captureAttribution(),
    };

    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'حدث خطأ أثناء تسجيل الطلب.');

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('hasOrdered', 'true');
        } catch {
          /* storage unavailable */
        }
        setHasOrderedCookie();
      }

      // META-SAFETY: Fire Meta Pixel Purchase EXACTLY ONCE for real, non-duplicate orders.
      // The server is the single source of truth: it returns trackPurchase=true ONLY
      // for a newly created order (never for duplicates) together with the
      // server-computed totalPrice/currency. Duplicate path MUST NEVER fire a pixel event.
      // This is the ONLY trackFBPixel('Purchase') call in the app and it is
      // blocked here + by per-orderId once-guards in isPurchasePixelAlreadyFired().
      const isDuplicateOrder = data.isDuplicate === true;
      if (data.success === true && data.trackPurchase === true && !isDuplicateOrder && data.orderId) {
        const orderId = String(data.orderId);
        if (!isPurchasePixelAlreadyFired(orderId)) {
          // Meta reports USD (Ads currency). The server sends pixelValue (server total
          // converted from DZD); fall back to converting the server DZD total locally.
          const serverTotal = Number(data.totalPrice);
          const totalDzd = Number.isFinite(serverTotal) && serverTotal > 0
            ? serverTotal
            : pricing.totalPrice;
          const serverMetaValue = Number(data.pixelValue);
          const purchaseValue = Number.isFinite(serverMetaValue) && serverMetaValue > 0
            ? serverMetaValue
            : dzdToMetaValue(totalDzd);
          const purchaseCurrency = typeof data.pixelCurrency === 'string' && /^[A-Z]{3}$/.test(data.pixelCurrency)
            ? data.pixelCurrency
            : SITE_CONFIG.product.metaCurrency;
          trackFBPixel(
            'Purchase',
            {
              value: purchaseValue,
              currency: purchaseCurrency,
              content_type: 'product',
              content_name: SITE_CONFIG.product.title,
              content_ids: orderPayload.selectedModels.map(m => String(m.modelId)),
              num_items: orderPayload.quantity,
              order_id: orderId
            },
            { eventID: orderId } // Critical Meta Deduplication Key
          );
        }
      }

      // Duplicate path: show the ORIGINAL order info returned by the API
      // (original orderId + original payload), never the just-typed draft as "new".
      if (isDuplicateOrder && data.order && typeof data.order === 'object') {
        const orig = data.order as Partial<OrderSuccessData> & {
          fullName?: string; phone?: string; wilayaName?: string; communeName?: string;
          deliveryType?: string; addressDetails?: string; totalPrice?: number;
          quantity?: number; productPrice?: number; deliveryFee?: number; discount?: number;
          selectedModels?: OrderSuccessData['selectedModels'];
        };
        setOrderSuccess({
          orderId: String(data.orderId),
          fullName: typeof orig.fullName === 'string' && orig.fullName ? orig.fullName : orderPayload.fullName,
          phone: typeof orig.phone === 'string' && orig.phone ? orig.phone : orderPayload.phone,
          wilayaName: typeof orig.wilayaName === 'string' && orig.wilayaName ? orig.wilayaName : orderPayload.wilayaName,
          communeName: typeof orig.communeName === 'string' && orig.communeName ? orig.communeName : orderPayload.communeName,
          deliveryType: typeof orig.deliveryType === 'string' && orig.deliveryType ? orig.deliveryType : orderPayload.deliveryType,
          addressDetails: typeof orig.addressDetails === 'string' ? orig.addressDetails : orderPayload.addressDetails,
          quantity: typeof orig.quantity === 'number' && orig.quantity > 0 ? orig.quantity : orderPayload.quantity,
          productPrice: typeof orig.productPrice === 'number' ? orig.productPrice : pricing.subtotal,
          deliveryFee: typeof orig.deliveryFee === 'number' ? orig.deliveryFee : pricing.deliveryFee,
          discount: typeof orig.discount === 'number' ? orig.discount : pricing.discount,
          totalPrice: typeof orig.totalPrice === 'number' ? orig.totalPrice : pricing.totalPrice,
          selectedModels: Array.isArray(orig.selectedModels) && orig.selectedModels.length > 0
            ? orig.selectedModels
            : orderPayload.selectedModels,
          isDuplicate: true
        });
      } else {
        setOrderSuccess({
          orderId: String(data.orderId),
          fullName: orderPayload.fullName,
          phone: orderPayload.phone,
          wilayaName: orderPayload.wilayaName,
          communeName: orderPayload.communeName,
          deliveryType: orderPayload.deliveryType,
          addressDetails: orderPayload.addressDetails,
          quantity: orderPayload.quantity,
          productPrice: pricing.subtotal,
          deliveryFee: pricing.deliveryFee,
          discount: pricing.discount,
          totalPrice: typeof data.totalPrice === 'number' && data.totalPrice > 0 ? data.totalPrice : pricing.totalPrice,
          selectedModels: orderPayload.selectedModels,
          isDuplicate: false
        });
      }
    } catch (err: unknown) {
      const e = err as Error;
      setErrorMessage(e.message || 'حدث خطأ غير متوقع.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (orderSuccess) {
    const deliveryLabel = orderSuccess.deliveryType === 'desk' ? 'استلام من مكتب التوصيل' : 'توصيل لباب المنزل';
    const successWhatsAppUrl = getWhatsAppUrl(
      `مرحباً ${SITE_CONFIG.brandName}، أريد تأكيد طلبي رقم ${orderSuccess.orderId}`
    );

    // Duplicate path: prominent call notice, original order details, original order id.
    // No "new order" wording, no Meta Purchase (blocked in handleSubmitOrder).
    if (orderSuccess.isDuplicate) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 py-12" dir="rtl">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-6 sm:p-8 text-center border-t-8 border-amber-500">
            <div className="bg-amber-50 text-amber-900 rounded-xl p-4 mb-5 text-sm font-black border border-amber-300 leading-relaxed shadow-sm">
              ⚠️ طلبك مسجّل مسبقاً — سنتصل بك قريباً على <span className="font-black" dir="ltr">{orderSuccess.phone}</span> لتأكيد الشحن.
              <br />
              <span className="font-bold">لا حاجة لإعادة الطلب، فريقنا سيتصل بك هاتفياً.</span>
            </div>
            <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-10 h-10 text-amber-600" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 mb-2">طلبك موجود عندنا ✅</h1>
            <div className="bg-slate-100 rounded-xl px-4 py-3 mb-6">
              <p className="text-xs font-bold text-slate-500 mb-1">رقم الطلب الأصلي</p>
              <p className="text-xl font-black text-[#222355]" dir="ltr">{orderSuccess.orderId}</p>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 mb-4 text-right border border-slate-100">
              <h3 className="font-black text-slate-800 border-b border-slate-200 pb-2 mb-3">تفاصيل طلبك المسجّل:</h3>

              {/* Product Details */}
              <div className="flex gap-4 items-center bg-white p-3 rounded-xl border border-slate-100 mb-4 shadow-sm">
                <div className="relative w-16 h-16 shrink-0 bg-slate-50 rounded-lg overflow-hidden border border-slate-100">
                  <Image
                    src={orderSuccess.selectedModels[0]?.image || '/logo.png'}
                    alt={`${SITE_CONFIG.product.title} — ${orderSuccess.selectedModels[0]?.modelName || ''}`}
                    fill
                    sizes="64px"
                    className="object-contain p-1"
                  />
                </div>
                <div>
                  <p className="font-bold text-sm text-[#222355] mb-1">{orderSuccess.selectedModels[0]?.modelName}</p>
                  <p className="text-xs font-bold text-slate-500">الكمية: {orderSuccess.quantity} • {deliveryLabel}</p>
                </div>
              </div>

              {/* Customer Details */}
              <div className="text-sm text-slate-700 space-y-2.5">
                <p className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">الاسم:</span>
                  <strong className="text-slate-900">{orderSuccess.fullName}</strong>
                </p>
                <p className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">الهاتف:</span>
                  <strong className="text-[#222355] font-black" dir="ltr">{orderSuccess.phone}</strong>
                </p>
                <p className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">العنوان:</span>
                  <strong className="text-slate-900">{orderSuccess.wilayaName}، {orderSuccess.communeName}</strong>
                </p>
                <p className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">طريقة التوصيل:</span>
                  <strong className="text-slate-900">{deliveryLabel}</strong>
                </p>
                <p className="flex justify-between pt-1">
                  <span className="font-bold text-slate-800">المبلغ الإجمالي:</span>
                  <span className="font-black text-[#DC2626] text-lg">{formatDzd(orderSuccess.totalPrice)}</span>
                </p>
              </div>
            </div>

            <div className="bg-green-50 text-green-800 rounded-xl p-4 mb-4 text-sm font-bold border border-green-200 leading-relaxed shadow-sm">
              سنتصل بك هاتفياً قريباً جداً على رقم هاتفك لتأكيد الطلب وشحنه إليك.
            </div>

            {successWhatsAppUrl && (
              <a
                href={successWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 mb-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-black shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-5 h-5" />
                متابعة الطلب عبر واتساب
              </a>
            )}

            <button onClick={() => window.location.reload()} className="w-full py-4 bg-[#222355] hover:bg-[#1a1b40] text-white rounded-xl font-bold shadow-md transition-all active:scale-95">
              العودة للرئيسية
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 py-12" dir="rtl">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-6 sm:p-8 text-center border-t-8 border-[#222355]">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-2">تم تأكيد طلبك بنجاح!</h1>
          <div className="bg-slate-100 rounded-xl px-4 py-3 mb-6">
            <p className="text-xs font-bold text-slate-500 mb-1">رقم الطلب</p>
            <p className="text-xl font-black text-[#222355]" dir="ltr">{orderSuccess.orderId}</p>
          </div>

          <div className="bg-slate-50 rounded-xl p-4 mb-4 text-right border border-slate-100">
            <h3 className="font-black text-slate-800 border-b border-slate-200 pb-2 mb-3">تفاصيل الطلب:</h3>

            {/* Product Details */}
            <div className="flex gap-4 items-center bg-white p-3 rounded-xl border border-slate-100 mb-4 shadow-sm">
              <div className="relative w-16 h-16 shrink-0 bg-slate-50 rounded-lg overflow-hidden border border-slate-100">
                <Image
                  src={orderSuccess.selectedModels[0]?.image || '/logo.png'}
                  alt={`${SITE_CONFIG.product.title} — ${orderSuccess.selectedModels[0]?.modelName || ''}`}
                  fill
                  sizes="64px"
                  className="object-contain p-1"
                />
              </div>
              <div>
                <p className="font-bold text-sm text-[#222355] mb-1">{orderSuccess.selectedModels[0]?.modelName}</p>
                <p className="text-xs font-bold text-slate-500">الكمية: {orderSuccess.quantity} • {deliveryLabel}</p>
              </div>
            </div>

            {/* Customer Details */}
            <div className="text-sm text-slate-700 space-y-2.5">
              <p className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-500">الاسم:</span>
                <strong className="text-slate-900">{orderSuccess.fullName}</strong>
              </p>
              <p className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-500">الهاتف:</span>
                <strong className="text-[#222355] font-black" dir="ltr">{orderSuccess.phone}</strong>
              </p>
              <p className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-500">العنوان:</span>
                <strong className="text-slate-900">{orderSuccess.wilayaName}، {orderSuccess.communeName}</strong>
              </p>
              <p className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-500">طريقة التوصيل:</span>
                <strong className="text-slate-900">{deliveryLabel}</strong>
              </p>
              <p className="flex justify-between pt-1">
                <span className="font-bold text-slate-800">المبلغ الإجمالي:</span>
                <span className="font-black text-[#DC2626] text-lg">{formatDzd(orderSuccess.totalPrice)}</span>
              </p>
            </div>
          </div>

          <div className="bg-green-50 text-green-800 rounded-xl p-4 mb-4 text-sm font-bold border border-green-200 leading-relaxed shadow-sm">
            شكرًا لثقتك بنا! 🎉<br/>سيتصل بك فريقنا قريباً جداً على رقم هاتفك لتأكيد الطلب وشحنه إليك.
          </div>

          {successWhatsAppUrl && (
            <a
              href={successWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 mb-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-black shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-5 h-5" />
              متابعة الطلب عبر واتساب
            </a>
          )}

          <button onClick={() => window.location.reload()} className="w-full py-4 bg-[#222355] hover:bg-[#1a1b40] text-white rounded-xl font-bold shadow-md transition-all active:scale-95">
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-32 lg:pb-0" dir="rtl">
      {/* Notice Bar — admin notices win, default fallback */}
      <aside className="bg-[#DC2626] text-white text-sm font-bold py-2 px-4 text-center sticky top-0 z-50">
        {notices.trim() ? notices.trim() : 'توصيل 58 ولاية و الدفع عند الاستلام'}
      </aside>

      {/* Header */}
      <header className="bg-white border-b border-slate-200 py-3 px-4 flex justify-center sticky top-[36px] z-40">
        <Image src="/logo.png" alt={SITE_CONFIG.brandName} width={140} height={40} priority className="h-10" style={{ width: 'auto', height: 'auto' }} />
      </header>

      {/* Main Container - Narrow width for YouCan style */}
      <main className="max-w-2xl mx-auto bg-white min-h-screen shadow-sm pb-10">

        {/* Hero — above the fold */}
        <section className="px-4 pt-5 pb-5 border-b border-slate-100">
          <p className="text-xs font-bold text-[#DC2626] mb-2">عرض خاص — الدفع عند الاستلام</p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-snug mb-3">
            {SITE_CONFIG.product.title}
          </h1>

          {/* Single prominent price in DZD (small struck original allowed) */}
          <div className="flex items-end gap-3 mb-4">
            <div className="text-4xl font-black text-[#DC2626]">{formatDzd(SITE_CONFIG.product.priceDzd)}</div>
            {SITE_CONFIG.product.originalPriceDzd > SITE_CONFIG.product.priceDzd && (
              <div className="text-base text-slate-400 line-through font-bold pb-1">
                {formatDzd(SITE_CONFIG.product.originalPriceDzd)}
              </div>
            )}
          </div>

          {/* Trust badges from config */}
          <ul className="space-y-2 mb-5">
            {SITE_CONFIG.trustBadges.map((badge, idx) => (
              <li key={badge} className="flex items-center gap-2.5 text-sm font-bold text-slate-700">
                <span className="w-6 h-6 rounded-full bg-[#222355]/10 flex items-center justify-center text-[#222355] shrink-0">
                  {idx === 0 ? <Wallet className="w-3.5 h-3.5" /> : idx === 1 ? <Truck className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
                </span>
                {badge}
              </li>
            ))}
          </ul>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleHeroCta}
              className="w-full py-4 bg-[#DC2626] hover:bg-red-700 text-white rounded-xl font-black text-lg shadow-lg shadow-red-500/30 transition-all transform active:scale-95 flex justify-center items-center gap-2"
            >
              <ShoppingBag className="w-5 h-5" />
              اطلب الآن — الدفع عند الاستلام
            </button>
            <button
              type="button"
              onClick={handleWhatsAppClick}
              className="w-full py-3.5 bg-green-600 hover:bg-green-700 text-white rounded-xl font-black text-base shadow-md transition-all transform active:scale-95 flex justify-center items-center gap-2"
            >
              <MessageCircle className="w-5 h-5" />
              اطلب عبر واتساب
            </button>
          </div>
        </section>

        {/* Main Product Image + Gallery — after hero */}
        <div
          className="w-full aspect-square bg-slate-50 relative border-b border-slate-100 overflow-hidden touch-pan-y group"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEndEvent}
        >
          {/* Navigation Arrows (Visible on Desktop / Easier tapping) */}
          <button onClick={handleNextImage} type="button" aria-label="الصورة التالية" className="absolute left-2 top-1/2 -translate-y-1/2 z-20 bg-white/70 hover:bg-white p-2.5 rounded-full shadow-md text-[#222355] transition-all opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button onClick={handlePrevImage} type="button" aria-label="الصورة السابقة" className="absolute right-2 top-1/2 -translate-y-1/2 z-20 bg-white/70 hover:bg-white p-2.5 rounded-full shadow-md text-[#222355] transition-all opacity-100 lg:opacity-0 lg:group-hover:opacity-100">
            <ChevronRight className="w-6 h-6" />
          </button>

          {/* Model Number Badge Floating on Top */}
          <div className="absolute top-4 right-4 z-10 bg-[#222355] text-white px-4 py-1.5 rounded-full text-sm font-black shadow-lg border border-white/20">
            {selectedModel ? selectedModel.name : `${displayModel.name} — للعرض`}
          </div>
          <Image
            key={displayModel.id}
            src={displayModel.image}
            alt={`${SITE_CONFIG.product.title} — ${displayModel.name}`}
            fill
            sizes="(max-width: 768px) 100vw, 800px"
            priority
            fetchPriority="high"
            loading="eager"
            className="object-contain"
          />
          {!selectedModel && (
            <div className="absolute bottom-4 inset-x-0 z-10 flex justify-center pointer-events-none">
              <span className="bg-white/85 text-[#222355] px-4 py-1.5 rounded-full text-xs font-black shadow">
                الصور للعرض — اختر موديلك من الأسفل 👇
              </span>
            </div>
          )}
        </div>

        {/* Image Gallery Thumbnails */}
        <div className="px-4 py-4 border-b border-slate-100 bg-white">
          {modelsLoading ? (
            <div className="flex items-center justify-center py-6">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#222355] border-t-transparent" />
              <span className="mr-3 text-sm font-bold text-slate-500">جاري تحميل الموديلات...</span>
            </div>
          ) : availableModels.length === 0 ? (
            <p className="text-center text-sm font-bold text-slate-500 py-6">لا توجد موديلات متاحة حالياً — عد قريباً</p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide snap-x">
              {availableModels.map((model) => (
                <button
                  key={model.id}
                  onClick={() => setSelectedModel(model)}
                  type="button"
                  className={`relative w-16 h-16 shrink-0 rounded-xl overflow-hidden border-2 snap-start bg-slate-50 transition-all ${
                    selectedModel?.id === model.id ? 'border-[#222355] ring-2 ring-[#222355]/20' : 'border-slate-200 opacity-70'
                  }`}
                >
                  <Image
                    src={model.image}
                    alt={`${SITE_CONFIG.product.title} — ${model.name}`}
                    fill
                    sizes="64px"
                    loading="lazy"
                    decoding="async"
                    className="object-cover p-1"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-[#222355]/85 text-white text-[10px] font-bold py-0.5 text-center leading-tight">
                    {model.name}
                  </span>
                </button>
              ))}
            </div>
          )}
          <p className="pt-2 text-center text-xs font-bold text-slate-500">
            📸 ملاحظة: كل الصور حقيقية مصورة من طرفنا
          </p>
        </div>

        {/* What's inside the box */}
        <section className="px-4 py-6 border-b border-slate-100">
          <h2 className="text-lg font-black text-slate-900 mb-3">ماذا يوجد داخل العلبة؟</h2>
          <ul className="space-y-3">
            <li className="flex items-center gap-3 text-sm font-bold text-slate-700">
              <span className="w-8 h-8 rounded-full bg-[#222355]/10 flex items-center justify-center text-[#222355] shrink-0"><Check className="w-4 h-4" /></span>
              ساعة كوارتز أنيقة
            </li>
            <li className="flex items-center gap-3 text-sm font-bold text-slate-700">
              <span className="w-8 h-8 rounded-full bg-[#222355]/10 flex items-center justify-center text-[#222355] shrink-0"><Check className="w-4 h-4" /></span>
              خاتم ستانلس ستيل
            </li>
            <li className="flex items-center gap-3 text-sm font-bold text-slate-700">
              <span className="w-8 h-8 rounded-full bg-[#222355]/10 flex items-center justify-center text-[#222355] shrink-0"><Check className="w-4 h-4" /></span>
              براسلي كلاسيكي
            </li>
            <li className="flex items-center gap-3 text-sm font-bold text-slate-700">
              <span className="w-8 h-8 rounded-full bg-[#222355]/10 flex items-center justify-center text-[#222355] shrink-0"><Gift className="w-4 h-4" /></span>
              علبة هدايا مجانية
            </li>
          </ul>
        </section>

        {/* Materials & specs — repo-claimed facts only */}
        <section className="px-4 py-6 border-b border-slate-100">
          <h2 className="text-lg font-black text-slate-900 mb-3">المواصفات والمواد</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm font-bold text-slate-700">
            <li className="flex items-center gap-2.5 bg-slate-50 rounded-xl border border-slate-100 p-3">
              <Package className="w-4 h-4 text-[#222355] shrink-0" />
              ساعة كوارتز (Quartz)
            </li>
            <li className="flex items-center gap-2.5 bg-slate-50 rounded-xl border border-slate-100 p-3">
              <Check className="w-4 h-4 text-[#222355] shrink-0" />
              خاتم ستانلس ستيل
            </li>
            <li className="flex items-center gap-2.5 bg-slate-50 rounded-xl border border-slate-100 p-3">
              <Check className="w-4 h-4 text-[#222355] shrink-0" />
              براسلي كلاسيكي
            </li>
            <li className="flex items-center gap-2.5 bg-slate-50 rounded-xl border border-slate-100 p-3">
              <Gift className="w-4 h-4 text-[#222355] shrink-0" />
              علبة هدايا مجانية
            </li>
          </ul>
        </section>

        {/* Checkout Form Section */}
        <div ref={formSectionRef} className="px-4 py-8 bg-white scroll-mt-24" id="checkout">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-black text-slate-900 mb-2">للطلب، يرجى ملء هذه الاستمارة</h2>
            <p className="text-sm text-slate-500">الدفع يكون بعد استلام المنتج ومعاينته</p>
          </div>

          <form onSubmit={handleSubmitOrder} onFocusCapture={fireInitiateCheckout} className="space-y-4">

            {/* Model Selection Dropdown (Always Visible) */}
            <div className="mb-2">
              <label htmlFor="modelSelectForm" className="block text-sm font-bold text-slate-900 mb-1.5">اختر الموديل (اللون) المطلوب <span className="text-[#DC2626]">*</span></label>
              <div className="relative">
                <select
                  id="modelSelectForm"
                  value={selectedModel?.id ?? ''}
                  onChange={(e) => {
                    const model = availableModels.find(m => String(m.id) === e.target.value);
                    setSelectedModel(model ?? null);
                  }}
                  className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none appearance-none pr-4 pl-10"
                >
                  <option value="">-- اختر الموديل --</option>
                  {availableModels.map(model => (
                    <option key={model.id} value={model.id}>{model.name}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-500">
                  ▼
                </div>
              </div>
            </div>

            {/* Quantity selector — bundle totals */}
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1.5">الكمية <span className="text-[#DC2626]">*</span></label>
              <div className="grid grid-cols-3 gap-2">
                {quantityOptions.map((option) => (
                  <button
                    key={option.quantity}
                    type="button"
                    aria-pressed={quantity === option.quantity}
                    onClick={() => setQuantity(option.quantity)}
                    className={`p-3 rounded-xl border-2 text-center transition-all ${
                      quantity === option.quantity
                        ? 'border-[#222355] bg-[#222355]/5'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs sm:text-sm font-black text-slate-900 leading-tight">
                      {option.quantity === 1 ? '1 قطعة' : `${option.quantity} قطع`} — {formatDzd(option.subtotal)}
                    </span>
                    {option.discount > 0 && (
                      <span className="block text-[10px] font-bold text-slate-400 line-through mt-0.5">
                        {formatDzd(option.originalTotal)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
                قطعتان بـ 3,000 دج · 3 قطع بـ 4,500 دج — نفس رسوم التوصيل
              </p>
            </div>

            <div>
              <label htmlFor="fullName" className="block text-sm font-bold text-slate-900 mb-1.5">الاسم الكامل <span className="text-[#DC2626]">*</span></label>
              <input
                id="fullName"
                ref={firstInputRef}
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none"
                placeholder="الاسم واللقب"
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-bold text-slate-900 mb-1.5">رقم الهاتف <span className="text-[#DC2626]">*</span></label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                dir="ltr"
                maxLength={14}
                value={phone}
                onChange={e => setPhone(sanitizePhoneInput(e.target.value))}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none text-left"
                placeholder="05 / 06 / 07 XX XX XX XX"
              />
              <p className="mt-1.5 text-xs text-slate-500">أدخل الرقم محلياً (0…) أو بصيغة +213…</p>
            </div>

            <div>
              <label htmlFor="wilaya" className="block text-sm font-bold text-slate-900 mb-1.5">الولاية <span className="text-[#DC2626]">*</span></label>
              <select
                id="wilaya"
                required
                value={wilayaId}
                onChange={e => { setWilayaId(Number(e.target.value) || ''); setCommuneName(''); }}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none"
              >
                <option value="">-- اختر الولاية --</option>
                {wilayas.map(w => <option key={w.wilaya_id} value={w.wilaya_id}>{getWilayaDisplayName(w)}</option>)}
              </select>
              <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                رسمياً أصبحت الجزائر 69 ولاية؛ قائمة التوصيل تعتمد 58 رمز ولاية أم لدى شركة التوصيل، والولايات الجديدة (59–69) تُخدم تحت رمز ولايتها الأم.
              </p>
            </div>

            {wilayaId && (
              <div className="animate-fade-in">
                <label htmlFor="commune" className="block text-sm font-bold text-slate-900 mb-1.5">البلدية <span className="text-[#DC2626]">*</span></label>
                <select
                  id="commune"
                  required
                  value={communeName}
                  onChange={e => {
                    const selected = e.target.value;
                    setCommuneName(selected);
                    const comm = communesList.find(c => c.commune_name === selected);
                    if (comm) {
                      if (deliveryType === 'domicile' && !comm.domicile.available && comm.stop_desk.available) {
                        setDeliveryType('desk');
                      } else if (deliveryType === 'desk' && !comm.stop_desk.available && comm.domicile.available) {
                        setDeliveryType('domicile');
                      }
                    }
                  }}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none"
                >
                  <option value="">-- اختر البلدية --</option>
                  {communesList.map(c => (
                    <option key={c.commune_id} value={c.commune_name}>
                      {c.commune_name} {c.stop_desk.available ? '(متوفر مكتب توصيل)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasLocation && currentCommune && (
              <div className="animate-fade-in space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-2">طريقة التوصيل <span className="text-[#DC2626]">*</span></label>
                  <div className="space-y-2">
                    <button type="button" onClick={() => currentCommune.domicile.available && setDeliveryType('domicile')} disabled={!currentCommune.domicile.available} className={`w-full flex items-center justify-between p-3 rounded-xl border-2 transition-colors ${!currentCommune.domicile.available ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer'} ${deliveryType === 'domicile' ? 'border-[#222355] bg-[#222355]/5' : 'border-slate-200'}`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${deliveryType === 'domicile' ? 'border-[#222355]' : 'border-slate-300'}`}>
                          {deliveryType === 'domicile' && <div className="w-2.5 h-2.5 rounded-full bg-[#222355]" />}
                        </div>
                        <span className={`font-bold text-sm ${currentCommune.domicile.available ? 'text-slate-900' : 'text-slate-500'}`}>توصيل لباب المنزل</span>
                      </div>
                      {currentCommune.domicile.available ? (
                        <span className="font-black text-slate-600 text-sm">{formatDzd(domicileFee)}</span>
                      ) : (
                        <span className="font-bold text-red-500 text-xs bg-red-50 px-2 py-1 rounded-md">غير متوفر</span>
                      )}
                    </button>

                    <button type="button" onClick={() => currentCommune.stop_desk.available && setDeliveryType('desk')} disabled={!currentCommune.stop_desk.available} className={`w-full flex items-center justify-between p-3 rounded-xl border-2 transition-colors ${!currentCommune.stop_desk.available ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer'} ${deliveryType === 'desk' ? 'border-[#222355] bg-[#222355]/5' : 'border-slate-200'}`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${deliveryType === 'desk' ? 'border-[#222355]' : 'border-slate-300'}`}>
                          {deliveryType === 'desk' && <div className="w-2.5 h-2.5 rounded-full bg-[#222355]" />}
                        </div>
                        <span className={`font-bold text-sm ${currentCommune.stop_desk.available ? 'text-slate-900' : 'text-slate-500'}`}>استلام من مكتب التوصيل</span>
                      </div>
                      {currentCommune.stop_desk.available ? (
                        <span className="font-black text-slate-600 text-sm">{formatDzd(deskFee)}</span>
                      ) : (
                        <span className="font-bold text-red-500 text-xs bg-red-50 px-2 py-1 rounded-md">غير متوفر</span>
                      )}
                    </button>
                  </div>
                </div>

                {deliveryType === 'domicile' && (
                  <div>
                    <label htmlFor="addressDetails" className="block text-sm font-bold text-slate-900 mb-1.5">العنوان / أقرب معلم (اختياري)</label>
                    <input
                      id="addressDetails"
                      type="text"
                      value={addressDetails}
                      onChange={e => setAddressDetails(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-medium focus:ring-2 focus:ring-[#222355] focus:border-transparent outline-none"
                      placeholder="اسم الحي أو الشارع أو أقرب معلم"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Live order summary — always visible before submit */}
            <div className="bg-[#222355]/5 rounded-xl p-4 border border-[#222355]/20">
              <h3 className="font-black text-slate-900 mb-3 text-sm">ملخص الطلب</h3>
              <div className="space-y-2 text-sm text-slate-700">
                <div className="flex justify-between gap-3">
                  <span className="shrink-0">المنتج:</span>
                  <span className="font-bold text-left">{SITE_CONFIG.product.title} × {quantity}</span>
                </div>
                <div className="flex justify-between">
                  <span>سعر المنتجات:</span>
                  <span className="font-bold">{formatDzd(pricing.subtotal)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="shrink-0">مصاريف التوصيل:</span>
                  <span className="font-bold text-left">
                    {hasLocation ? formatDzd(currentDeliveryFee) : 'يُحدد بعد اختيار الولاية والبلدية'}
                  </span>
                </div>
                <div className="flex justify-between items-center border-t border-slate-200 pt-2 mt-2">
                  <span className="font-black text-slate-900 text-base">المجموع الإجمالي:</span>
                  <span className="font-black text-[#DC2626] text-xl">{formatDzd(totalPrice)}</span>
                </div>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-50 text-red-600 rounded-xl text-sm font-bold border border-red-200 text-center">
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 bg-[#DC2626] hover:bg-red-700 text-white rounded-xl font-black text-lg shadow-lg shadow-red-500/30 transition-all transform active:scale-95 disabled:opacity-70 flex justify-center items-center gap-2 mt-4"
            >
              {isSubmitting ? (
                <span className="animate-pulse">جاري تسجيل الطلب...</span>
              ) : (
                <>
                  <ShoppingBag className="w-5 h-5" />
                  تأكيد الطلب الآن
                </>
              )}
            </button>
          </form>
        </div>

        {/* Delivery & exchange */}
        <section className="px-4 py-6 border-t border-slate-100 bg-white">
          <h2 className="text-lg font-black text-slate-900 mb-3">التوصيل والتبديل</h2>
          <ul className="space-y-2.5 text-sm font-bold text-slate-700">
            <li className="flex items-start gap-2.5">
              <Wallet className="w-4 h-4 text-[#222355] shrink-0 mt-0.5" />
              الدفع عند الاستلام بعد المعاينة
            </li>
            <li className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#222355] shrink-0 mt-0.5" />
              توصيل لجميع الولايات خلال 24–48 ساعة (تختلف المدة حسب الولاية)
            </li>
            <li className="flex items-start gap-2.5">
              <RefreshCw className="w-4 h-4 text-[#222355] shrink-0 mt-0.5" />
              ضمان التبديل في حالة وجود عيب في المنتج أو استلام منتج غير مطابق
            </li>
            <li className="flex items-start gap-2.5">
              <Package className="w-4 h-4 text-[#222355] shrink-0 mt-0.5" />
              رسوم التوصيل تظهر حسب الولاية والبلدية وطريقة الاستلام
            </li>
          </ul>
        </section>

        {/* FAQ */}
        <section className="px-4 py-6 border-t border-slate-100 bg-white">
          <h2 className="text-lg font-black text-slate-900 mb-3">الأسئلة الشائعة</h2>
          <div className="space-y-2">
            <details className="group bg-slate-50 border border-slate-200 rounded-xl p-3">
              <summary className="font-bold text-sm text-slate-900 cursor-pointer">هل أدفع قبل الاستلام؟</summary>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">لا، الدفع عند الاستلام بعد معاينة المنتج.</p>
            </details>
            <details className="group bg-slate-50 border border-slate-200 rounded-xl p-3">
              <summary className="font-bold text-sm text-slate-900 cursor-pointer">كم تستغرق مدة التوصيل؟</summary>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">من 24 إلى 48 ساعة، وتختلف المدة حسب الولاية.</p>
            </details>
            <details className="group bg-slate-50 border border-slate-200 rounded-xl p-3">
              <summary className="font-bold text-sm text-slate-900 cursor-pointer">هل يمكنني التبديل؟</summary>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">نعم، يمكنك التبديل في حال وجود عيب في المنتج أو استلام منتج غير مطابق.</p>
            </details>
            <details className="group bg-slate-50 border border-slate-200 rounded-xl p-3">
              <summary className="font-bold text-sm text-slate-900 cursor-pointer">هل الخاتم والعلبة مجاناً؟</summary>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">نعم، الخاتم والبراسلي وعلبة الهدايا مرفقة مجاناً مع الساعة.</p>
            </details>
          </div>
        </section>
      </main>

      {/* Sticky mobile CTA bar — hidden on success/duplicate screens (early returns above) */}
      <div
        className="fixed bottom-0 inset-x-0 z-50 lg:hidden bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] px-4 pt-3"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-slate-500 leading-none mb-1">الدفع عند الاستلام</p>
            <p className="text-lg font-black text-[#DC2626] leading-none">{formatDzd(SITE_CONFIG.product.priceDzd)}</p>
          </div>
          <button
            type="button"
            onClick={handleHeroCta}
            className="flex-1 py-3 bg-[#DC2626] hover:bg-red-700 text-white rounded-xl font-black text-base shadow-md transition-all active:scale-95"
          >
            اطلب الآن
          </button>
          <button
            type="button"
            onClick={handleWhatsAppClick}
            aria-label="اطلب عبر واتساب"
            className="w-12 h-12 shrink-0 rounded-xl bg-green-600 hover:bg-green-700 text-white flex items-center justify-center shadow-md transition-all active:scale-95"
          >
            <MessageCircle className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
