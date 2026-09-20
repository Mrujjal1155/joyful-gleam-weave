/* Site-wide editable content. Every value is stored in the `bot_settings`
   key/value table under a `site_*` key, so admins can edit everything. */

export const SITE_DEFAULTS: Record<string, string> = {
  site_brand_name: "Lovable Credit",
  site_brand_suffix: ".shop",
  site_tagline: "Premium digital products and subscriptions at unbeatable prices.",

  // Header
  site_nav: "Home|/\nProducts|/store\nAbout Us|/about\nBlog|/blog\nFAQ|/faq",

  // Footer columns — one item per line: Label|href
  site_footer_categories_title: "Categories",
  site_footer_categories:
    "AI & Education Tools|/store\nDating & Lifestyle|/store\nGaming & Top-Up|/store\nGift Cards|/store\nMusic & Audio|/store",
  site_footer_categories_more: "View All|/store",

  site_footer_quick_title: "Quick Links",
  site_footer_quick: "Home|/\nProducts|/store\nAbout Us|/about\nBlog|/blog\nTrack Order|/track",

  site_footer_support_title: "Support",
  site_footer_support: "FAQ|/faq\nRefund Policy|/refund\nTerms of Service|/terms\nPrivacy Policy|/privacy",


  site_footer_contact_title: "Contact",
  site_contact_email: "support@lovablecredit.com",
  site_contact_phone: "+8801860036852",
  site_contact_address: "Chattogram, Bangladesh",
  // one per line: Label|Value|link(optional)|icon(mail|phone|whatsapp|map|telegram|clock)
  // empty → built automatically from the email/phone/address fields above
  site_footer_contact_items: "",

  // Socials — one per line: Name|url  (facebook / instagram / telegram / twitter / whatsapp)
  site_socials:
    "facebook|https://facebook.com\ninstagram|https://instagram.com\ntelegram|https://t.me/vibexAcademybd\ntwitter|https://twitter.com",

  // Payment chips — one per line: Label|#bgColor|#textColor|imageURL(image optional)
  site_payments:
    "bKash|#e2136e\nNagad|#f60\nBINANCE|#0b0e11|#f0b90b\nUddoktaPay|#00a8ff\nNOWPayments|#0b1b2b\nskrill|#862165\nRocket|#8c3494\nUBA|#111\neasypay|#f5820b\nUPI|#1b1b1b",
  site_payments_label: "We accept:",

  site_copyright: "© {year} lovableCredit.com. All rights reserved. Made with ❤️ in Bangladesh.",

  // Floating buttons
  site_whatsapp: "https://wa.me/8801860036852",
  site_whatsapp_icon: "", // optional image URL for the floating WhatsApp button
  site_brand_logo: "", // optional uploaded logo (empty = bundled Lovable Credit logo)
  site_favicon: "", // browser tab icon (empty = bundled Lovable Credit favicon)
  site_apple_icon: "", // iOS home-screen icon (empty = favicon)
  site_og_image: "", // social share image (empty = bundled Lovable Credit share image)
  site_show_scrolltop: "1",

  // ── Maintenance mode ──────────────────────────────────────────────
  site_maintenance: "0", // "1" = storefront closed, maintenance screen shown
  site_maintenance_title: "We’ll be back very soon",
  site_maintenance_message:
    "Our store is taking a short break while we polish things up and make checkout even faster. Nothing is lost — your orders, deliveries and warranties are all safe. Thank you for your patience, and see you in a few minutes!",
  site_maintenance_eta: "Expected back online: within a few hours",
  site_maintenance_image: "", // optional custom banner (empty = bundled artwork)

  // ── Popup notification (first visit) ──────────────────────────────
  site_popup_enabled: "0",
  site_popup_title: "Welcome! Here is your coupon",
  site_popup_message: "Use this code at checkout and join our community for daily deals and instant support.",
  site_popup_coupon: "",
  site_popup_coupon_note: "Apply the code on the checkout page before paying.",
  site_popup_groups_title: "Join our community",
  // one per line: Label|https://link|iconImageURL(optional)|Button text(optional)
  site_popup_groups: "Telegram Channel|https://t.me/vibexAcademybd||Join now\nWhatsApp Group|https://wa.me/8801860036852||Join now",
  site_popup_image: "",
  site_popup_dismiss: "Continue shopping",
  site_popup_frequency: "session", // session | daily | always

  // ── Pages (all editable from /admin/site) ─────────────────────────
  site_page_about_title: "About {brand}",
  site_page_about_body:
    "We are a digital goods store focused on premium AI tools, creative apps, streaming and productivity subscriptions. Order from the website or straight from our Telegram bot — the catalogue, prices and delivery are the same everywhere.",
  // one per line: Title|Text
  site_page_about_points:
    "Genuine products|Every subscription is sourced legitimately and tested before delivery.\nInstant delivery|Automatic stock is delivered the moment your payment is verified.\nWarranty included|Replacement warranty on every eligible order — no questions asked.\n24/7 support|Real humans on Telegram, ready whenever you need help.",

  site_page_faq_title: "Frequently asked questions",
  site_page_faq_sub: "Payment, delivery, warranty and support — answered.",
  // one per line: Question|Answer
  site_page_faq_items:
    "How do I pay?|We accept Binance Pay and USDT (BEP-20 / TRC-20). Pick a method at checkout, send the exact amount and paste the transaction ID.\nHow fast is delivery?|Automatic products are delivered instantly after the payment is verified. Manual products are delivered by our team, usually within a few hours.\nWhere do I get my credentials?|On the tracking page, in your account order history, and on Telegram if you ordered through the bot.\nIs there a warranty?|Yes. Each product shows its own warranty period on the product page. Contact support inside that period for a replacement.\nA product is out of stock — what now?|Tap “Notify Me When Available” on the product in our Telegram bot and we will message you the moment it is restocked.\nCan I get a refund?|If we cannot deliver a product you paid for, you get a full refund. Delivered credentials are non-refundable but are covered by the warranty.",

  site_page_contact_title: "Contact us",
  site_page_contact_sub: "The fastest way to reach us is Telegram — we reply around the clock.",
  // one per line: Title|Text|link(optional)|icon(telegram|chat|clock|track)
  site_page_contact_cards:
    "Telegram support|@vibexAcademybd — orders, delivery and warranty.|https://t.me/vibexAcademybd|telegram\nOrder bot|Buy and manage orders directly inside Telegram.|https://t.me/QORIX3_bot|chat\nSupport hours|24/7 — average reply time under 30 minutes.||clock\nOrder status|Check delivery anytime on the Track Order page.|/track|track",

  site_page_terms_title: "Terms of Service",
  site_page_terms_body:
    "These Terms of Service govern your use of {brand} and every purchase you make through our website or Telegram bot. By placing an order you confirm that you have read, understood and accepted these terms.\n\n1. About our products\nWe sell digital goods — subscriptions, licence keys, activation codes and pre-made accounts. Every product page states exactly what is included, the duration of the plan and the warranty period that applies. Products are delivered digitally; nothing is shipped physically.\n\n2. Orders and eligibility\nYou must be at least 18 years old, or have the consent of a parent or guardian, to place an order. You are responsible for providing a correct email address and, where relevant, a valid Telegram ID — delivery is sent to the details supplied at checkout.\n\n3. Prices and payments\nAll prices are shown before you pay and may be displayed in your selected currency using the exchange rate active at that moment. We accept the payment methods listed at checkout, including card, mobile financial services, Binance Pay and USDT (BEP-20 / TRC-20). An order is processed only after the payment has been verified by our system or by our payment partner. We never ask for your card PIN, wallet password or recovery phrase.\n\n4. Delivery\nProducts marked as automatic are delivered within seconds of a verified payment. Manually fulfilled products are delivered by our team, normally within a few hours. Your credentials are always available on the Track Order page, in your account order history and in the confirmation email.\n\n5. Acceptable use\nAccounts and keys are licensed for your personal use only. Reselling, sharing, changing the recovery details of a delivered account, or any attempt to abuse a provider's free trial or refund system voids the warranty and may result in your order being cancelled without a refund.\n\n6. Warranty and support\nEach product page shows its own warranty period. During that period we will repair or replace a product that stops working through no fault of your own. Warranty claims are handled through our support channels and require your order number.\n\n7. Service availability\nWe work hard to keep the store online at all times, but we may suspend access temporarily for maintenance, upgrades or reasons outside our control. Stock levels and prices can change at any time without prior notice.\n\n8. Limitation of liability\nOur responsibility for any order is limited to the amount you paid for that order. We are not liable for any indirect loss, loss of data or loss of profit arising from the use of a product purchased from us.\n\n9. Changes to these terms\nWe may update these terms as our service evolves. The version published on this page is always the current one, and continued use of the store after an update means you accept the revised terms.\n\n10. Contact\nIf anything here is unclear, contact our support team before ordering — we are happy to explain.",

  site_page_privacy_title: "Privacy Policy",
  site_page_privacy_body:
    "Your privacy matters to us. This policy explains what information {brand} collects, why we collect it, how long we keep it and the choices you have.\n\n1. Information we collect\nWe collect only what we need to complete your order: your name, email address, optional WhatsApp or Telegram contact, the products you purchase, the payment method used and the transaction reference. Support conversations and any screenshots you send us are stored with your ticket.\n\n2. How we use your information\nWe use your details to process payments, deliver products, send order confirmations and delivery emails, provide warranty support, prevent fraud and comply with our legal obligations. We may also use anonymised, aggregated statistics to improve the store.\n\n3. Payment data\nWe never see or store your full card number, banking credentials or wallet keys. Card and mobile payments are processed by our licensed payment partner; crypto payments are verified using only the public transaction ID you provide.\n\n4. Sharing\nWe do not sell or rent your personal data. We share information only with the service providers required to run the store — our payment gateway, email delivery provider and hosting/database provider — and only to the extent needed to perform their service, or when required by law.\n\n5. Cookies and local storage\nThe website stores small pieces of data in your browser to keep you signed in, remember your cart, currency and language, and to remember that you have closed a popup. No advertising trackers are used.\n\n6. Data retention\nOrder records are retained for as long as needed for accounting, warranty and dispute-resolution purposes. Support messages are kept while your ticket remains relevant.\n\n7. Security\nData is transmitted over encrypted connections and stored with access controls that restrict it to authorised staff. Sensitive credentials such as API and gateway keys are held server-side only and are never exposed in the browser.\n\n8. Your rights\nYou may ask us at any time to review, correct or delete the personal data we hold about you. We will action reasonable requests, except where we are legally required to keep a record of a transaction.\n\n9. Contact\nMessage our support team with any privacy question or request and we will respond as quickly as we can.",

  site_page_refund_title: "Refund Policy",
  site_page_refund_body:
    "We want every order placed with {brand} to be risk-free. This policy explains exactly when you receive a refund and when a replacement applies instead.\n\n1. Non-delivery — full refund\nIf we are unable to deliver a product you have paid for, you receive a 100% refund through the same payment method you used, normally within 1–3 business days of the decision.\n\n2. Faulty or incorrect product\nIf the product delivered does not match the description, or stops working within its stated warranty period through no fault of your own, we will replace it free of charge. If a replacement is not available, we refund the amount you paid.\n\n3. Delivered and working products\nBecause digital goods cannot be returned, an order that has been delivered and is working as described is not refundable. It remains fully covered by the warranty shown on the product page.\n\n4. Situations not covered\nRefunds and warranty claims cannot be accepted where the credentials have been shared or resold, where the recovery email, password or linked details of a delivered account were changed by the customer, where the product was used against the provider's own terms, or where the customer simply changed their mind after delivery.\n\n5. Duplicate or failed payments\nIf you are charged twice, or a payment is taken for an order that never completed, contact us with the transaction ID and we will refund the extra amount in full.\n\n6. How to claim\nContact support with your order number and a short description of the problem, including a screenshot where possible. We review every claim within 24 hours and keep you updated until it is resolved.\n\n7. Processing time\nApproved refunds are issued to the original payment method. Card and mobile refunds may take a few additional business days to appear, depending on your bank or wallet provider.",

};

export type SiteContent = Record<string, string>;

export function siteValue(site: SiteContent | undefined, key: string): string {
  const v = site?.[key];
  return v == null || v === "" ? (SITE_DEFAULTS[key] ?? "") : v;
}

export type SiteLink = { label: string; href: string; extra?: string };

export function parseLinks(raw: string): SiteLink[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = "", href = "", extra = ""] = line.split("|").map((p) => p.trim());
      return { label, href: href || "#", extra };
    })
    .filter((l) => l.label);
}

export function siteLinks(site: SiteContent | undefined, key: string): SiteLink[] {
  return parseLinks(siteValue(site, key));
}

/* Payment badges: one per line → Label|#bgColor|#textColor|imageURL(optional) */
export type SitePayment = { label: string; bg: string; color: string; image: string };

export function sitePayments(site: SiteContent | undefined): SitePayment[] {
  return siteValue(site, "site_payments")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = "", bg = "", color = "", image = ""] = line.split("|").map((p) => p.trim());
      return { label, bg, color, image };
    })
    .filter((p) => p.label || p.image);
}

/* Page "cards"/"points" lists: one per line → Title|Text|link(optional)|icon(optional) */
export type SiteCard = { title: string; text: string; link: string; icon: string };

export function siteCards(site: SiteContent | undefined, key: string): SiteCard[] {
  return siteValue(site, key)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [title = "", text = "", link = "", icon = ""] = line.split("|").map((p) => p.trim());
      return { title, text, link, icon };
    })
    .filter((c) => c.title);
}

/* Footer contact rows: one per line → Label|Value|link(optional)|icon(optional).
   Falls back to the legacy email/phone/address keys when the list is empty. */
export type SiteContact = { label: string; value: string; link: string; icon: string };

export function siteContacts(site: SiteContent | undefined): SiteContact[] {
  const raw = siteValue(site, "site_footer_contact_items");
  if (raw.trim()) {
    return raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [label = "", value = "", link = "", icon = ""] = line.split("|").map((p) => p.trim());
        return { label, value, link, icon: icon || "mail" };
      })
      .filter((c) => c.value || c.label);
  }
  const out: SiteContact[] = [];
  const email = siteValue(site, "site_contact_email");
  const phone = siteValue(site, "site_contact_phone");
  const address = siteValue(site, "site_contact_address");
  if (email) out.push({ label: "Email Support", value: email, link: `mailto:${email}`, icon: "mail" });
  if (phone)
    out.push({
      label: "WhatsApp",
      value: phone,
      link: `https://wa.me/${phone.replace(/[^0-9]/g, "")}`,
      icon: "whatsapp",
    });
  if (address) out.push({ label: "Address", value: address, link: "", icon: "map" });
  return out;
}
