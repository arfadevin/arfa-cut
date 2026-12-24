/*
  Arfa Cut website settings.
  Edit the values between the quotes, save this file and upload the site folder again.
*/
window.ARFA_CONFIG = {
  // 1. Payment link (ZapUPI payment page). Every "Buy Now" button uses it.
  paymentLink: "https://pay.zapupi.com/s/629F01A492",
  paymentProvider: "ZapUPI",

  // 2. Offer. Rolling 24-hour countdown that loops forever (urgency timer).
  //    Price stays at the offer price; the timer says it will rise to nextPrice when it hits zero,
  //    then automatically starts a fresh 24-hour cycle.
  urgencyHours: 24,
  nextPrice: 500,
  offerPrice: 99,
  regularPrice: 500,
  // Payment link for the regular price, used after the offer ends. Leave "" to send buyers to Contact.
  regularPaymentLink: "",

  // 3. Your details, shown on the Contact, Support and policy pages.
  businessName: "arfadev.in",      // your name or business name, same as in your payment account
  supportEmail: "arfatech.in@gmail.com",
  telegram: "https://t.me/arfadev.in",   // Telegram contact link
  instagram: "https://instagram.com/arfadev.in", // Instagram profile link
  whatsapp: "",          // with country code, numbers only, e.g. "919876543210"
  phone: "",
  address: "India",      // full address, or at least city and state
  jurisdictionCity: "",  // city whose courts handle disputes (Terms page)
  grievanceOfficer: "arfadev.in",  // optional; your business name is used when empty

  // 4. Videos: put demo.mp4 and setup.mp4 into the "videos" folder (9:16, under 25 MB each),
  //    or paste a YouTube video / Shorts ID here instead.
  demoYouTubeId: "",
  setupYouTubeId: ""
};
