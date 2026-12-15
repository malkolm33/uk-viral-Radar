// The exact wording shown next to the newsletter sign-up button. It is stored
// with every sign-up as the record of what the person agreed to (PECR / UK
// GDPR). If you change the wording, bump the version so old and new consents
// can be told apart.
export const NEWSLETTER_CONSENT_VERSION = "2026-12-14";
export const NEWSLETTER_CONSENT_TEXT =
  "By subscribing you agree to receive the UK Viral Radar weekly email. Unsubscribe at any time.";
export const NEWSLETTER_SOURCES = ["home", "blog", "post", "weekly"] as const;
