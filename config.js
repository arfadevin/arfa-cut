/*
  Arfa Cut website settings.
  Edit the values between the quotes, save this file and upload the site folder again.
*/
window.ARFA_CONFIG = {
  // 1. Payment link (ZapUPI payment page). Every "Buy Now" button uses it.
  paymentLink: "https://pay.zapupi.com/s/629F01A492",
  paymentProvider: "ZapUPI",

  // 2. Price. One-time payment for the app.
  //    The 24-hour launch offer countdown loops forever so it never runs out.
  urgencyHours: 24,
  nextPrice: 599,
  offerPrice: 599,
  regularPrice: 599,
  // Payment link for a later regular price. Leave "" to use paymentLink.
  regularPaymentLink: "",

  // 3. Your details, shown on the Contact, Support and policy pages.
  businessName: "arfadev.in",      // your name or business name, same as in your payment account
  supportEmail: "arfatech.in@gmail.com",
  telegram: "https://t.me/arfadev",   // Telegram contact link
  instagram: "https://instagram.com/arfadev.in", // Instagram profile link
  whatsapp: "919932022051",   // with country code, numbers only, e.g. "919876543210"
  whatsappMessage: "Mai aapke website se aaya hu Arfa Cut se", // prefilled WhatsApp message
  phone: "",
  address: "India",      // full address, or at least city and state
  jurisdictionCity: "",  // city whose courts handle disputes (Terms page)
  grievanceOfficer: "arfadev.in",  // optional; your business name is used when empty

  // 4. Videos: put demo.mp4 and setup.mp4 into the "videos" folder (9:16, under 25 MB each),
  //    or paste a YouTube video / Shorts ID here instead.
  demoYouTubeId: "",
  setupYouTubeId: ""
};
