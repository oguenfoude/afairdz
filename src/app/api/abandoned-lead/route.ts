import { NextRequest, NextResponse } from 'next/server';
import { sendAbandonedLeadNotification, AbandonedLeadData } from '@/lib/mailer';
import { syncLeadToGoogleSheet } from '@/lib/googleSheet';
import { getPhoneHistory, isBlocked } from '@/lib/phoneGuard';
import { isValidAlgerianPhone, normalizeAlgerianPhone } from '@/lib/phone';
import { SITE_CONFIG } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Cache to prevent duplicate abandoned lead notifications for the same phone within 24h
const leadCache = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const rawPhone = typeof body.phone === 'string' ? body.phone : '';
    const cleanPhone = normalizeAlgerianPhone(rawPhone);
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';

    const wilayaName = typeof body.wilayaName === 'string' ? body.wilayaName.trim() : '';
    const communeName = typeof body.communeName === 'string' ? body.communeName.trim() : '';
    const addressDetails = typeof body.addressDetails === 'string' ? body.addressDetails.trim() : '';

    // Required fields: name, valid Algerian phone (0… or +213…), wilaya, commune.
    // Address is optional (domicile only).
    if (
      fullName.length < 2 ||
      !isValidAlgerianPhone(rawPhone) ||
      !wilayaName ||
      !communeName
    ) {
      return NextResponse.json(
        { error: 'بيانات غير مكتملة. لا يتم تسجيل السلة المتروكة إلا بعد إكمال الحقول المطلوبة.' },
        { status: 400 }
      );
    }

    // Blocked phones: silently drop all activity (no Sheets, no email, no trace for abusers)
    try {
      const rec = (await getPhoneHistory())[cleanPhone];
      if (isBlocked(rec)) {
        console.log(`[AntiSpam] Dropped lead from BLOCKED phone: ${cleanPhone}`);
        return NextResponse.json({ success: true });
      }
    } catch { /* fall through to normal flow */ }

    const now = Date.now();
    const twentyFourHours = 24 * 60 * 60 * 1000;

    // Clean cache if large
    if (leadCache.size > 5000) leadCache.clear();

    // If this phone was already captured in the last 24h, skip silently
    if (leadCache.has(cleanPhone) && (now - leadCache.get(cleanPhone)!) < twentyFourHours) {
      return NextResponse.json({ success: true, duplicate: true });
    }

    leadCache.set(cleanPhone, now);

    const leadId = 'LEAD-' + Math.floor(10000 + Math.random() * 90000);
    const abandonedAt = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Algiers' });

    const leadData: AbandonedLeadData = {
      leadId,
      fullName,
      phone: cleanPhone,
      wilayaName,
      communeName,
      deliveryType: body.deliveryType === 'desk' ? 'desk' : 'domicile',
      addressDetails: addressDetails || undefined,
      selectedModels: body.selectedModels || [],
      estimatedTotal: Number(body.estimatedTotal) || SITE_CONFIG.product.priceDzd,
      abandonedAt,
      stage: body.stage || 'page_leave'
    };

    // 1. Sync to Google Sheets 'السلات المتروكة'
    await syncLeadToGoogleSheet(leadData);

    // 2. Send email notification to the env-driven admin recipient list
    await sendAbandonedLeadNotification(leadData);

    return NextResponse.json({ success: true, leadId });
  } catch (error: unknown) {
    console.error('Error recording abandoned lead:', error);
    return NextResponse.json({ error: 'حدث خطأ أثناء حفظ السلة المتروكة.' }, { status: 500 });
  }
}
