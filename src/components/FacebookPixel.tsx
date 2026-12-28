'use client';

import { useEffect } from 'react';
import Script from 'next/script';
import { SITE_CONFIG, getPixelHostPolicy, isPixelHostAllowed } from '@/lib/config';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fbq?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _fbq?: any;
  }
}

interface QueuedPixelEvent {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: Record<string, any>;
  event: string;
  options?: { eventID?: string };
}

const queuedEvents: QueuedPixelEvent[] = [];
let pageViewFired = false;
// Build-time host policy (NEXT_PUBLIC_* values are inlined); stable across renders.
const PIXEL_HOST_POLICY = getPixelHostPolicy();

function getSafePixelId(): string {
  return SITE_CONFIG.pixelId.replace(/[^0-9]/g, '');
}

/**
 * The pixel is only live when an ID is configured AND the page is served from
 * this storefront's own host (canonical host + its Vercel aliases + optional
 * NEXT_PUBLIC_PIXEL_ALLOWED_HOSTS). Prevents another site that inherits the
 * same pixel ID from writing into this dataset.
 */
function isPixelActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (!getSafePixelId()) return false;
  return isPixelHostAllowed(window.location.hostname);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function dispatchPixelEvent(event: string, data?: Record<string, any>, options?: { eventID?: string }): boolean {
  if (!isPixelActive() || typeof window.fbq !== 'function') {
    return false;
  }
  if (data && options) {
    window.fbq('track', event, data, options);
  } else if (data) {
    window.fbq('track', event, data);
  } else {
    window.fbq('track', event);
  }
  return true;
}

/**
 * Standard Facebook Pixel event dispatcher with eventID deduplication support.
 * No-ops when no pixel ID is configured or the current host is not allowed;
 * queues calls until fbq is ready.
 */
export const trackFBPixel = (
  event: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: Record<string, any>,
  options?: { eventID?: string }
) => {
  if (!isPixelActive()) return;
  if (dispatchPixelEvent(event, data, options)) return;
  queuedEvents.push({ event, data, options });
};

export function flushFBPixelQueue() {
  if (!isPixelActive() || typeof window === 'undefined') return;
  if (typeof window.fbq !== 'function') return;

  while (queuedEvents.length > 0) {
    const next = queuedEvents.shift();
    if (next) dispatchPixelEvent(next.event, next.data, next.options);
  }

  if (!pageViewFired) {
    pageViewFired = true;
    dispatchPixelEvent('PageView');
  }
}

export default function FacebookPixel() {
  const safePixelId = getSafePixelId();
  const hostPolicy = PIXEL_HOST_POLICY;

  useEffect(() => {
    // Host gate is evaluated in the browser: disallowed hosts never fired anything.
    if (!safePixelId || !isPixelHostAllowed(window.location.hostname, hostPolicy)) return;

    const handleReady = () => {
      flushFBPixelQueue();
    };

    window.addEventListener('afairdz:fbq-ready', handleReady);
    if (typeof window.fbq === 'function') handleReady();

    const interval = window.setInterval(() => {
      if (typeof window.fbq === 'function') {
        handleReady();
        window.clearInterval(interval);
      }
    }, 100);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 15000);

    return () => {
      window.removeEventListener('afairdz:fbq-ready', handleReady);
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [safePixelId, hostPolicy]);

  if (!safePixelId) {
    // No pixel ID configured: render nothing (no script, no shim).
    return null;
  }

  const hostPolicyJson = JSON.stringify(hostPolicy);
  const initScript = `
    (function(){
      var policy = ${hostPolicyJson};
      var host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
      if (host.slice(-1) === '.') host = host.slice(0, -1);
      function allowed(h){
        if(!h) return false;
        if(policy.exact.indexOf(h) !== -1) return true;
        if(policy.vercelAliasPrefix && h.indexOf(policy.vercelAliasPrefix) === 0 && h.slice(-'.vercel.app'.length) === '.vercel.app') return true;
        for(var i=0;i<policy.wildcards.length;i++){ var suffix=policy.wildcards[i]; if(h.length > suffix.length && h.slice(-suffix.length) === suffix) return true; }
        return false;
      }
      if(!allowed(host)) return;
      !function(f,b,e,v,n,t,s)
      {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)}(window, document,'script',
      'https://connect.facebook.net/en_US/fbevents.js');
      fbq('set', 'autoConfig', false, '${safePixelId}');
      fbq('init', '${safePixelId}');
      try { window.dispatchEvent(new Event('afairdz:fbq-ready')); } catch (e) {}
    })();
  `;

  return (
    <Script
      id="fb-pixel"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{ __html: initScript }}
    />
  );
}
