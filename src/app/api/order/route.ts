import { NextRequest, NextResponse } from 'next/server';
import { sendOrderNotification, OrderData, getAdminRecipients } from '@/lib/mailer';
import { syncOrderToGoogleSheet, updateOrderEmailStatus, findExistingOrderByPhone } from '@/lib/googleSheet';
import { getPhoneHistory, isBlocked, recordOrderPhone, blockPhone, BLOCKED_MESSAGE } from '@/lib/phoneGuard';
import { isValidAlgerianPhone, normalizeAlgerianPhone } from '@/lib/phone';
import { sanitizeAttribution } from '@/lib/attribution';
import { computeServerOrderPricing } from '@/lib/orderPricing';

export const dynamic = 'force-dynamic';
export const maxDuration = 30; // Max execution duration for external APIs (Google Sheets + SMTP)

// In-memory cache for Rate Limiting / Anti-Spam
// Stores the last order payload per phone so duplicates return REAL order info.
const orderCache = new Map<string, { timestamp: number; order: OrderData }>();
const DOUBLE_CLICK_MS = 60 * 1000; // 60 seconds double-click guard
const SAME_PHONE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h same-phone notice window

function logDuplicateAttempt(cleanPhone: string, original: OrderData) {
  // Best-effort local log only — never throws, never affects the response.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const csvFile = path.join(dataDir, 'duplicates.csv');
    const fileExists = fs.existsSync(csvFile);
    const modelNames = original.selectedModels.map(m => m.modelName).join(' + ') || 'غير محدد';
    const row = [
      `"${new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Algiers' })}"`,
      `"${original.orderId}"`,
      `"${original.fullName}"`,
      `"${cleanPhone}"`,
      `"${original.wilayaName} (${original.wilayaId})"`,
      `"${original.communeName}"`,
      `"${modelNames}"`,
      original.totalPrice,
      `"مكرر — سنتصل بالزبون"`
    ].join(',');
    if (!fileExists) {
      const header = '"تاريخ المحاولة المكررة","رقم الطلب الأصلي","الاسم","الهاتف","الولاية","البلدية","الموديل","المجموع (دج)","الحالة"\n';
      fs.writeFileSync(csvFile, '\uFEFF' + header + row + '\n', 'utf8');
    } else {
      fs.appendFileSync(csvFile, row + '\n', 'utf8');
    }
  } catch (e) {
    console.warn('⚠️ [Duplicate Log Error]', e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const rawPhone = typeof body.phone === 'string' ? body.phone : '';
    const wilayaId = Number(body.wilayaId);
    const communeName = typeof body.communeName === 'string' ? body.communeName.trim() : '';

    if (!fullName || !isValidAlgerianPhone(rawPhone) || !wilayaId || !communeName) {
      return NextResponse.json(
        { error: 'يرجى إدخال الاسم الكامل، رقم هاتف جزائري صحيح، الولاية، والبلدية.' },
        { status: 400 }
      );
    }

    // Anti-Spam: 60s double-click guard + PERMANENT block on repeat orders.
    // - Double-click (<60s): same order, returns ORIGINAL orderId (accidental, no penalty).
    // - Any repeat order with the same phone beyond that: PERMANENTLY BLOCKED (403),
    //   persisted in Blob phone-history so it survives restarts/redeploys forever.
    // - Blocked phones can never order again and their leads are silently dropped.
    // Always normalize to local 0[567]XXXXXXXX before guard/sheet/email.
    const cleanPhone = normalizeAlgerianPhone(rawPhone);
    const phoneKey = `phone_${cleanPhone}`;
    const now = Date.now();

    // Clean cache if large
    if (orderCache.size > 10000) {
      orderCache.clear();
    }

    // Persistent history first (survives restarts; memory cache is only a fast path)
    let historyRec = undefined;
    try {
      historyRec = (await getPhoneHistory())[cleanPhone];
    } catch { /* fall back to memory cache only */ }

    if (historyRec && isBlocked(historyRec)) {
      console.log(`[AntiSpam] BLOCKED phone attempt: ${cleanPhone}`);
      return NextResponse.json({ error: BLOCKED_MESSAGE }, { status: 403 });
    }

    const cached = orderCache.get(phoneKey);
    if (cached && (now - cached.timestamp) < SAME_PHONE_WINDOW_MS) {
      const isDoubleClick = (now - cached.timestamp) < DOUBLE_CLICK_MS;
      if (isDoubleClick) {
        console.log(`[AntiSpam] Double-click for Phone: ${cleanPhone}, original: ${cached.order.orderId}`);
        try {
          logDuplicateAttempt(cleanPhone, cached.order);
        } catch { /* never fail */ }
        return NextResponse.json({
          success: true,
          trackPurchase: false,
          isDuplicate: true,
          orderId: cached.order.orderId,
          order: cached.order,
          message: 'طلبك مسجّل مسبقاً — سنتصل بك هاتفياً لتأكيد الشحن.'
        });
      }
      // Repeat order beyond double-click window => permanent block, forever.
      console.log(`[AntiSpam] Repeat order => PERMANENT BLOCK for Phone: ${cleanPhone}, original: ${cached.order.orderId}`);
      try {
        logDuplicateAttempt(cleanPhone, cached.order);
      } catch { /* never fail */ }
      await blockPhone(cleanPhone, cached.order.orderId, 'repeat-order');
      return NextResponse.json({ error: BLOCKED_MESSAGE }, { status: 403 });
    }

    // Memory cache lost (restart/redeploy) but history shows a prior order => block too.
    if (historyRec) {
      console.log(`[AntiSpam] Repeat order (from history) => PERMANENT BLOCK for Phone: ${cleanPhone}, original: ${historyRec.orderId}`);
      await blockPhone(cleanPhone, historyRec.orderId, 'repeat-order');
      return NextResponse.json({ error: BLOCKED_MESSAGE }, { status: 403 });
    }

    // Persistent duplicate guard: the in-memory guard above resets across serverless
    // instances/restarts, so also check the authoritative Google Sheet before creating
    // a new order. A phone number that already ordered cannot create another order,
    // another row, another email or another Meta Purchase.
    // Fail closed: if the sheet cannot be read, reject the order (503) instead of
    // risking a duplicate row / duplicate Purchase.
    let existingSheetOrder = null;
    try {
      existingSheetOrder = await findExistingOrderByPhone(cleanPhone);
    } catch (lookupErr) {
      console.error('[Order Flow] Sheet duplicate lookup failed — order rejected:', lookupErr);
      return NextResponse.json(
        {
          success: false,
          trackPurchase: false,
          error: 'تعذر التحقق من قاعدة البيانات حالياً. لم يتم تسجيل الطلب — يرجى المحاولة مرة أخرى.'
        },
        { status: 503 }
      );
    }
    if (existingSheetOrder) {
      console.log(`[AntiSpam] Repeat order (from Google Sheet) for Phone: ${cleanPhone}, original: ${existingSheetOrder.orderId}`);
      return NextResponse.json({
        success: true,
        trackPurchase: false,
        isDuplicate: true,
        orderId: existingSheetOrder.orderId,
        order: existingSheetOrder,
        message: 'طلبك مسجّل مسبقاً — سنتصل بك هاتفياً لتأكيد الشحن.'
      });
    }

    const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    const createdAt = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Algiers' });

    // Sanity guard: quantity 1–3. All money values are computed HERE from
    // SITE_CONFIG + the same wilaya/commune fee data the storefront shows;
    // amounts sent by the browser (unitPrice/productPrice/deliveryFee/discount/
    // totalPrice) are ignored so the sheet row, the response and the Meta
    // Purchase value can never disagree.
    const quantityInput = Number(body.quantity);
    const quantity = Number.isFinite(quantityInput) && quantityInput > 0
      ? Math.min(3, Math.max(1, Math.round(quantityInput)))
      : 1;
    const deliveryType: 'desk' | 'domicile' = body.deliveryType === 'desk' ? 'desk' : 'domicile';
    const pricing = await computeServerOrderPricing({
      wilayaId,
      communeName,
      deliveryType,
      quantity,
    });
    const unitPrice = pricing.unitPrice;
    const productPrice = pricing.subtotal;
    const deliveryFee = pricing.deliveryFee;
    const discount = pricing.discount;
    const totalPrice = pricing.totalPrice;

    // Sanitized attribution + compact notes (sheet column O only; existing notes preserved).
    const attribution = sanitizeAttribution(body.attribution);
    const existingNotes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const attrParts: string[] = [];
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'landing_url', 'referrer'] as const) {
      const value = attribution[key];
      if (value) attrParts.push(`${key}=${value}`);
    }
    const noteParts: string[] = [];
    if (existingNotes) noteParts.push(existingNotes);
    if (attrParts.length > 0) noteParts.push(`UTM: ${attrParts.join(' | ')}`);
    noteParts.push(`الكمية: ${quantity} | سعر الوحدة: ${unitPrice} | الخصم: ${discount}`);
    const notes = noteParts.join(' | ').slice(0, 1500);

    const phone2 = typeof body.phone2 === 'string' && isValidAlgerianPhone(body.phone2)
      ? normalizeAlgerianPhone(body.phone2)
      : undefined;

    const orderData: OrderData = {
      orderId,
      fullName,
      phone: cleanPhone,
      phone2,
      wilayaId,
      wilayaName: typeof body.wilayaName === 'string' ? body.wilayaName : '',
      communeName,
      deliveryType,
      addressDetails: typeof body.addressDetails === 'string' && body.addressDetails.trim()
        ? body.addressDetails.trim()
        : undefined,
      selectedModels: body.selectedModels || [],
      quantity,
      productPrice,
      deliveryFee,
      totalPrice,
      discount,
      unitPrice,
      attribution,
      notes: notes || undefined,
      createdAt
    };

    // Register in-flight order immediately so rapid double-clicks during
    // the Sheets/email round-trip also resolve to this ORIGINAL orderId.
    orderCache.set(phoneKey, { timestamp: now, order: orderData });

    // =========================================================================
    // STEP 1: STORE IN GOOGLE SHEETS & LOCAL CSV FIRST
    // =========================================================================
    console.log(`[Order Flow] 1/3 Storing order ${orderId} in Google Sheets & CSV...`);
    const sheetSyncResult = await syncOrderToGoogleSheet(orderData);

    // META/PURCHASE GATE: the order is NOT placed unless the row is confirmed in
    // Google Sheets. On failure: drop the in-flight cache entry (so the customer
    // can retry cleanly), send no email, do NOT record the phone, and return 503
    // with trackPurchase:false so the browser can never fire a Purchase event.
    if (!sheetSyncResult.success) {
      orderCache.delete(phoneKey);
      console.error(`❌ [Order Flow] Order ${orderId} NOT persisted in Google Sheets — aborting (no email, no Purchase)`);
      return NextResponse.json(
        {
          success: false,
          trackPurchase: false,
          error: 'تعذر حفظ الطلب في قاعدة البيانات. لم يتم تسجيل الطلب — يرجى إعادة المحاولة.'
        },
        { status: 503 }
      );
    }

    // =========================================================================
    // STEP 2: DISPATCH EMAIL NOTIFICATION TO STORE ADMINS
    // =========================================================================
    console.log(`[Order Flow] 2/3 Dispatching email notification for order ${orderId}...`);
    let emailSent = false;
    try {
      const emailResult = await sendOrderNotification(orderData);
      if (
        emailResult &&
        (('accepted' in emailResult && Array.isArray(emailResult.accepted) && emailResult.accepted.length > 0) ||
         ('messageId' in emailResult && Boolean(emailResult.messageId)) ||
         ('simulated' in emailResult && emailResult.simulated))
      ) {
        emailSent = true;
        const recipients = ('accepted' in emailResult && Array.isArray(emailResult.accepted)) 
          ? emailResult.accepted.map(String).join(', ') 
          : getAdminRecipients().join(', ');
        console.log(`✅ [Order Flow] Email delivered successfully to:`, recipients);
      } else {
        console.warn(`⚠️ [Order Flow] Email dispatched but acceptance unconfirmed:`, emailResult);
        emailSent = false;
      }
    } catch (mailErr) {
      console.error(`❌ [Order Flow] Email sending failed:`, mailErr);
      emailSent = false;
    }

    // =========================================================================
    // STEP 3: IF EMAIL SENT, MARK AS "تم الإرسال" IN GOOGLE SHEETS & LOCAL CSV
    // =========================================================================
    const finalEmailStatus = emailSent ? '✅ تم الإرسال' : '❌ فشل الإرسال';
    console.log(`[Order Flow] 3/3 Updating email status to "${finalEmailStatus}"...`);
    await updateOrderEmailStatus(orderData.orderId, finalEmailStatus, sheetSyncResult?.rowNumber);

    // Refresh the successful order in the AntiSpam cache with final payload
    orderCache.set(phoneKey, { timestamp: now, order: orderData });
    // Persist phone so repeat orders are blocked forever (survives restarts)
    await recordOrderPhone(cleanPhone, orderId);

    // The client fires Meta Pixel Purchase only when trackPurchase === true.
    // Reaching this line means the order row is confirmed in Google Sheets
    // (sheetSyncResult.success === true above). totalPrice is the DZD amount
    // stored in the sheet and shown on the success screen. No price/value is
    // sent to Meta.
    return NextResponse.json({
      success: true,
      trackPurchase: true,
      orderId,
      totalPrice,
      emailSent,
      message: 'تم تأكيد طلبك بنجاح! سنتصل بك هاتفياً في أقرب وقت لتأكيد الشحن.'
    });
  } catch (error: unknown) {
    const e = error as Error;
    console.error('Error submitting order:', e);
    return NextResponse.json(
      { error: 'حدث خطأ أثناء معالجة الطلب. يرجى المحاولة مرة أخرى.' },
      { status: 500 }
    );
  }
}
