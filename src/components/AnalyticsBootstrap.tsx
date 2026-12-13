import {
  ANALYTICS_AW_ID,
  ANALYTICS_GA_ID,
  ANALYTICS_META_PIXEL_ID,
} from '@/lib/analyticsEager'
import { CONSENT_ACCEPTED, CONSENT_COOKIE, NO_BANNER_LP_HOST_RE } from '@/lib/privacyConsent'

const AW_ID = ANALYTICS_AW_ID
const GA_ID = ANALYTICS_GA_ID
const PIXEL_ID = ANALYTICS_META_PIXEL_ID

/**
 * Head bootstrap: `gtag` stub, consent defaults and the UTM snapshot. Nothing is requested from Google or Meta
 * here — Consent Mode «denied» still sends cookieless pings with the page URL (PIT-197). AnalyticsLoader calls
 * `__erythroLoadAnalyticsScripts` after Accept (or on load, if accepted earlier).
 * `event` commands without Accept are dropped, so nothing done before the choice is sent later.
 * Exception: AI-audit landings (`ai-audit-*`) have no banner — consent defaults to granted and events pass
 * (PIT-202); scripts still load from AnalyticsLoader after hydration, not from this head script.
 */
export const BOOTSTRAP_JS = `
(function(){
var AW='${AW_ID}';
var GA='${GA_ID}';
var PIXEL='${PIXEL_ID}';
window.dataLayer = window.dataLayer || [];
var host = (window.location && window.location.hostname || '').toLowerCase();
var q = window.location && window.location.search || '';
var prod = host === 'erythro.ai' || host.slice(-11) === '.erythro.ai';
window.__ERYTHRO_ANALYTICS_DISABLED__ = !prod;
// AI-audit landings: no cookie banner, tags run from the first page view (PIT-202).
var noBanner = ${NO_BANNER_LP_HOST_RE}.test(host);
function accepted(){
  return noBanner || ('; ' + document.cookie + ';').indexOf('; ${CONSENT_COOKIE}=${CONSENT_ACCEPTED};') !== -1;
}
function gtag(){
  if (!prod || (arguments[0] === 'event' && !accepted())) return;
  dataLayer.push(arguments);
}
window.gtag = gtag;
var consentDefault = noBanner ? 'granted' : 'denied';
gtag('consent', 'default', {
  ad_storage: consentDefault,
  ad_user_data: consentDefault,
  ad_personalization: consentDefault,
  analytics_storage: consentDefault,
  functionality_storage: 'granted',
  security_storage: 'granted'
});
gtag('set', 'url_passthrough', true);
gtag('js', new Date());
window.__ERYTHRO_GA_ID__ = GA;
window.__ERYTHRO_AW_ID__ = AW;
window.__ERYTHRO_META_PIXEL_ID__ = PIXEL;
try {
  var sp = new URLSearchParams(q);
  var fbclid = sp.get('fbclid');
  var gclid = sp.get('gclid') || sp.get('gbraid') || sp.get('wbraid');
  var utmCampaign = sp.get('utm_campaign');
  var utmSource = sp.get('utm_source') || (fbclid ? 'fb' : gclid ? 'google' : null);
  var utmMedium = sp.get('utm_medium') || (fbclid ? 'paid' : gclid ? 'cpc' : null);
  if (utmCampaign || utmSource || utmMedium) {
    window.__ERYTHRO_INITIAL_UTM__ = {
      campaign_name: utmCampaign || undefined,
      campaign_source: utmSource || undefined,
      campaign_medium: utmMedium || undefined,
      campaign_content: sp.get('utm_content') || undefined,
      campaign_term: sp.get('utm_term') || undefined
    };
  }
} catch (e) {}

function injectGtag(){
  if (!prod) return;
  var s=document.createElement('script');
  s.async=true;
  s.src='https://www.googletagmanager.com/gtag/js?id='+AW;
  var first=document.getElementsByTagName('script')[0];
  if(first&&first.parentNode) first.parentNode.insertBefore(s, first);
  else (document.head||document.documentElement).appendChild(s);
  gtag('config', AW);
}

function injectMeta(){
  if (!prod) {
    window.fbq = window.fbq || function(){};
    return;
  }
  // Official snippet no-ops if fbq already exists — do not stub before this runs.
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window,document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  // No 'consent revoke' here: queued before fbevents.js loads, it locks the queue and the later 'grant'
  // in that same queue never runs (PIT-197). PageView is sent by AnalyticsLoader.
  fbq('init', PIXEL);
}

window.__erythroLoadAnalyticsScripts = function(){
  if (!prod) return;
  if (window.__ERYTHRO_ANALYTICS_SCRIPTS_REQUESTED__) return;
  window.__ERYTHRO_ANALYTICS_SCRIPTS_REQUESTED__ = true;
  injectGtag();
  injectMeta();
};
})();
`.trim()

export default function AnalyticsBootstrap() {
  return <script id="google-tag-bootstrap" dangerouslySetInnerHTML={{ __html: BOOTSTRAP_JS }} />
}
