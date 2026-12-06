import { useEffect, useState } from "react";
import { analyticsConfigured, getAnalyticsConsent, onAnalyticsConsentChange, setAnalyticsConsent, type AnalyticsConsent as Consent } from "../lib/analytics";

/** POPIA-aligned opt-in for analytics cookies. Renders nothing unless GA4 is configured. */
export default function AnalyticsConsent() {
  const [consent, setConsent] = useState<Consent>(() => getAnalyticsConsent());
  useEffect(() => onAnalyticsConsentChange(setConsent), []);
  if (!analyticsConfigured || consent) return null;
  return (
    <aside className="tem-consent" role="dialog" aria-live="polite" aria-label="Analytics cookie preferences">
      <p>
        <b>Your privacy at TEM.</b> With your permission, we use Google Analytics cookies to understand how visitors use this website so we can improve it.
        We do not use advertising cookies, and your choice can be changed at any time from the footer.
      </p>
      <div>
        <button type="button" className="tem-consent-decline" onClick={() => setAnalyticsConsent("denied")}>Decline</button>
        <button type="button" className="tem-consent-accept" onClick={() => setAnalyticsConsent("granted")}>Accept analytics</button>
      </div>
    </aside>
  );
}

export function CookiePreferencesLink() {
  if (!analyticsConfigured) return null;
  return <button type="button" className="tem-cookie-preferences" onClick={() => setAnalyticsConsent(null)}>COOKIE PREFERENCES</button>;
}
