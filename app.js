/* app.js — جامع الرحمة
   يقرأ البيانات من /.netlify/functions/get-site-data (Supabase)
   ويعود إلى content/site.json إذا فشل الاتصال
*/

// ─── helpers ──────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const safeText = (v) => (v == null ? "" : String(v));

async function loadData() {
  // أولاً: حاول من Netlify Function (Supabase)
  try {
    const r = await fetch("/.netlify/functions/get-site-data", { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch (_) { /* fallback */ }

  // ثانياً: fallback إلى site.json المحلي
  const r = await fetch("content/site.json", { cache: "no-store" });
  if (!r.ok) throw new Error("Failed to load site.json");
  return await r.json();
}

// ─── progress ─────────────────────────────────────────────────
function setProgress(pct) {
  const val = Math.max(0, Math.min(100, Number(pct) || 0));
  if ($("progressValue")) $("progressValue").innerText = val + "%";
  if ($("progressFill"))  $("progressFill").style.width  = val + "%";
}

// ─── updates ──────────────────────────────────────────────────
function renderUpdates(updates) {
  const box = $("updatesList");
  if (!box) return;
  const arr = Array.isArray(updates) ? updates : [];
  if (arr.length === 0) { box.innerHTML = `<div class="muted">—</div>`; return; }

  box.innerHTML = arr.map(u => `
    <div class="update">
      <h4>${safeText(u.title)}</h4>
      <small>${safeText(u.date)}</small>
      <p>${safeText(u.text)}</p>
    </div>
  `).join("");
}

// ─── lightbox ─────────────────────────────────────────────────
function openLightbox(src, cap) {
  const lb  = $("lightbox");
  const img = $("lightboxImg");
  const c   = $("lightboxCap");
  if (!lb || !img) return;
  img.src = src;
  if (c) c.textContent = cap || "";
  lb.classList.add("show");
  lb.setAttribute("aria-hidden", "false");
}

function closeLightbox() {
  const lb = $("lightbox");
  if (!lb) return;
  lb.classList.remove("show");
  lb.setAttribute("aria-hidden", "true");
  const img = $("lightboxImg");
  if (img) img.src = "";
}

// ─── gallery (single definition) ──────────────────────────────
function renderGallery(gallery) {
  const grid = $("galleryGrid");
  if (!grid) return;
  const arr = Array.isArray(gallery) ? gallery : [];
  if (arr.length === 0) { grid.innerHTML = `<div class="muted">—</div>`; return; }

  grid.innerHTML = "";
  arr.forEach((g) => {
    const src = safeText(g.image);
    const cap = safeText(g.caption);
    const btn = document.createElement("button");
    btn.type      = "button";
    btn.className = "mediaItem mediaBtn";
    btn.innerHTML = `<img src="${src}" alt="${cap}" loading="lazy"><div class="mediaCap">${cap}</div>`;
    btn.addEventListener("click", () => openLightbox(src, cap));
    grid.appendChild(btn);
  });
}

// ─── QR ───────────────────────────────────────────────────────
function buildQRText(bank) {
  return [
    `Beneficiary: ${safeText(bank.beneficiary)}`,
    `IBAN: ${safeText(bank.iban)}`,
    `BIC: ${safeText(bank.bic)}`,
    `Reference: ${safeText(bank.reference)}`,
  ].join("\n");
}

function renderQR(text) {
  const el = $("qr");
  if (!el) return;
  el.innerHTML = "";
  if (typeof QRCode === "undefined") return;
  new QRCode(el, { text, width: 180, height: 180 });
  if ($("qrHint")) $("qrHint").innerText = text.replace(/\n/g, " • ");
}

// ─── copy buttons ─────────────────────────────────────────────
function wireCopyButtons(bank, t) {
  const iban    = safeText(bank?.iban);
  const allText = buildQRText(bank);

  if ($("copyIbanBtn")) {
    $("copyIbanBtn").onclick = async () => {
      try { await navigator.clipboard.writeText(iban); alert("✅ " + t.copiedIban); }
      catch { prompt(t.copyIbanPrompt, iban); }
    };
  }
  if ($("copyAllBtn")) {
    $("copyAllBtn").onclick = async () => {
      try { await navigator.clipboard.writeText(allText); alert("✅ " + t.copiedAll); }
      catch { prompt(t.copyAllPrompt, allText); }
    };
  }
}

// ─── amount buttons ───────────────────────────────────────────
function wireAmounts() {
  const input = $("customAmount");
  const buttons = document.querySelectorAll(".amt");
  if (!input) return;

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".amt").forEach(b => b.classList.remove("amt--active"));
      btn.classList.add("amt--active");
      input.value = btn.getAttribute("data-amount");
    });
  });
}

// ─── Stripe payment ───────────────────────────────────────────
function wireStripeButton(donationType) {
  const btn = $("stripePayBtn");
  if (!btn) return;

  btn.addEventListener("click", async () => {
    const amount = Number($("customAmount")?.value || 0);
    if (!amount || amount < 1) {
      alert("الرجاء اختيار مبلغ / Please select an amount");
      return;
    }

    btn.disabled = true;
    btn.textContent = "⏳ ...";

    try {
      const res  = await fetch("/.netlify/functions/create-checkout-session", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ amount, type: donationType }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert("خطأ: " + (data.error || "Unknown error"));
      }
    } catch (err) {
      alert("خطأ في الاتصال: " + err.message);
    } finally {
      btn.disabled = false;
    }
  });
}

// ─── PayPal ───────────────────────────────────────────────────
function wirePaypalButton(paypalUrl) {
  const btn = $("paypalPayBtn");
  if (!btn || !paypalUrl) return;
  btn.addEventListener("click", () => {
    const amount = $("customAmount")?.value || "";
    const url = amount ? `${paypalUrl}/${amount}EUR` : paypalUrl;
    window.open(url, "_blank", "noopener");
  });
}

// ─── Donate tabs ──────────────────────────────────────────────
let currentDonationType = "once";
function wireTabs() {
  const onceBtn    = $("onceBtn");
  const monthlyBtn = $("monthlyBtn");
  if (!onceBtn || !monthlyBtn) return;

  onceBtn.addEventListener("click", () => {
    currentDonationType = "once";
    onceBtn.classList.add("tab--active");
    monthlyBtn.classList.remove("tab--active");
    wireStripeButton(currentDonationType);
  });
  monthlyBtn.addEventListener("click", () => {
    currentDonationType = "monthly";
    monthlyBtn.classList.add("tab--active");
    onceBtn.classList.remove("tab--active");
    wireStripeButton(currentDonationType);
  });
}

// ══════════════════════════════════
//  TRANSLATIONS
// ══════════════════════════════════
const LANG_DIR = { ar:"rtl", fr:"ltr", en:"ltr", sq:"ltr", de:"ltr", lb:"ltr", bs:"ltr", tr:"ltr" };

const T = {
  ar: {
    siteTitle:"جامع الرحمة", siteSubtitle:"متابعة المشروع • شرق حلب — سوريا",
    updatesBtn:"آخر التحديثات", donateBtn:"التبرع",
    pill:"حملة تبرعات • مشروع قائم",
    heroTitle:"من ساهم ببناء مسجدٍ بنى الله له بيتًا في الجنة — ساهم في بناء جامع الرحمة",
    heroDesc:"هذا الموقع لمتابعة مراحل بناء جامع الرحمة بالصور والتحديثات، وطرق التبرع لإتمام المشروع.",
    ctaDonate:"💛 التبرع الآن", ctaPhotos:"🖼️ الصور", ctaUpdates:"📝 التحديثات",
    verseLine:"﴿ مَنْ ذَا الَّذِي يُقْرِضُ اللَّهَ قَرْضًا حَسَنًا ﴾", verseRef:"(البقرة: 245)",
    heroImageHint:"ضع صورة الغلاف باسم cover.jpg داخل uploads",
    aboutTitle:"نبذة عن الجامع",
    aboutText:"مشروع بناء جامع الرحمة في شرق حلب — سوريا. هذا الموقع مخصص لعرض التحديثات والصور للمتابعين والمتبرعين.",
    locationLabel:"الموقع", locationValue:"شرق حلب — سوريا",
    contactLabel:"واتساب (لوكسمبورغ)",
    progressTitle:"حالة المشروع", progressLabel:"نسبة التقدم (تقريبية)", progressNote:"تُعدَّل من لوحة التحكم.",
    updatesTitle:"آخر التحديثات", updatesDesc:"تظهر التحديثات تلقائياً.",
    galleryTitle:"الصور", galleryDesc:"صور حقيقية من أرض المشروع.",
    donateTitle:"التبرع", donateDesc:"اختر مبلغاً للتبرع عبر بطاقة / PayPal، أو التحويل البنكي.",
    once:"مرة واحدة", monthly:"شهري",
    customAmount:"مبلغ آخر (€)",
    payWithCard:"الدفع بالبطاقة (Stripe)", payWithPaypal:"الدفع عبر PayPal",
    donateSafeNote:"سيتم تحويلك إلى صفحة دفع آمنة.",
    bankTitle:"التحويل البنكي (IBAN)",
    beneficiary:"اسم المستفيد:", reference:"المرجع:",
    copyIban:"📋 نسخ IBAN", copyAll:"📋 نسخ كل المعلومات",
    qrTitle:"QR Code", qrDesc:"امسح الباركود لنسخ معلومات التحويل.",
    adminLink:"لوحة التحكم (Admin)",
    copiedIban:"تم نسخ IBAN", copiedAll:"تم نسخ جميع المعلومات",
    copyIbanPrompt:"انسخ IBAN:", copyAllPrompt:"انسخ المعلومات:", waText:"واتساب",
  },
  fr: {
    siteTitle:"Mosquée Ar-Rahma", siteSubtitle:"Suivi du projet • Alep Est — Syrie",
    updatesBtn:"Mises à jour", donateBtn:"Faire un don",
    pill:"Campagne de dons • Projet en cours",
    heroTitle:"Celui qui contribue à bâtir une mosquée, Allah lui bâtit une demeure au Paradis",
    heroDesc:"Suivi du chantier avec photos et mises à jour. Faites un don pour finaliser le projet.",
    ctaDonate:"💛 Faire un don", ctaPhotos:"🖼️ Photos", ctaUpdates:"📝 Mises à jour",
    verseLine:"« Qui donc fera à Allah un prêt sincère… »", verseRef:"(Al-Baqarah 2:245)",
    heroImageHint:"Placez cover.jpg dans uploads",
    aboutTitle:"À propos", aboutText:"Construction de la mosquée Ar-Rahma à Alep Est — Syrie.",
    locationLabel:"Lieu", locationValue:"Alep Est — Syrie",
    contactLabel:"WhatsApp (Luxembourg)",
    progressTitle:"Avancement", progressLabel:"Progression (approx.)", progressNote:"Modifiable depuis l'admin.",
    updatesTitle:"Mises à jour", updatesDesc:"Mises à jour automatiques.",
    galleryTitle:"Galerie", galleryDesc:"Photos réelles du chantier.",
    donateTitle:"Don", donateDesc:"Choisissez un montant par carte / PayPal ou virement bancaire.",
    once:"Une fois", monthly:"Mensuel",
    customAmount:"Autre montant (€)",
    payWithCard:"Payer par carte (Stripe)", payWithPaypal:"Payer avec PayPal",
    donateSafeNote:"Vous serez redirigé vers une page de paiement sécurisée.",
    bankTitle:"Virement bancaire (IBAN)",
    beneficiary:"Bénéficiaire :", reference:"Référence :",
    copyIban:"📋 Copier l'IBAN", copyAll:"📋 Copier tout",
    qrTitle:"QR Code", qrDesc:"Scannez pour copier les infos.",
    adminLink:"Administration",
    copiedIban:"IBAN copié", copiedAll:"Informations copiées",
    copyIbanPrompt:"Copiez l'IBAN :", copyAllPrompt:"Copiez les informations :", waText:"WhatsApp",
  },
  en: {
    siteTitle:"Ar-Rahma Mosque", siteSubtitle:"Project updates • Eastern Aleppo — Syria",
    updatesBtn:"Latest updates", donateBtn:"Donate",
    pill:"Donation campaign • Ongoing project",
    heroTitle:"Whoever helps build a mosque, Allah builds for him a house in Paradise",
    heroDesc:"Follow the construction with photos and updates. Donate to help complete the project.",
    ctaDonate:"💛 Donate now", ctaPhotos:"🖼️ Photos", ctaUpdates:"📝 Updates",
    verseLine:""Who will lend Allah a good loan…"", verseRef:"(Al-Baqarah 2:245)",
    heroImageHint:"Put cover.jpg inside uploads",
    aboutTitle:"About the mosque", aboutText:"Ar-Rahma Mosque project in Eastern Aleppo — Syria.",
    locationLabel:"Location", locationValue:"Eastern Aleppo — Syria",
    contactLabel:"WhatsApp (Luxembourg)",
    progressTitle:"Project status", progressLabel:"Progress (approx.)", progressNote:"Editable from admin.",
    updatesTitle:"Latest updates", updatesDesc:"Updates shown automatically.",
    galleryTitle:"Gallery", galleryDesc:"Real photos from the site.",
    donateTitle:"Donate", donateDesc:"Choose an amount to donate by card / PayPal or bank transfer.",
    once:"One time", monthly:"Monthly",
    customAmount:"Custom amount (€)",
    payWithCard:"Pay by card (Stripe)", payWithPaypal:"Pay with PayPal",
    donateSafeNote:"You will be redirected to a secure payment page.",
    bankTitle:"Bank transfer (IBAN)",
    beneficiary:"Beneficiary:", reference:"Reference:",
    copyIban:"📋 Copy IBAN", copyAll:"📋 Copy all info",
    qrTitle:"QR Code", qrDesc:"Scan to copy transfer info.",
    adminLink:"Administration",
    copiedIban:"IBAN copied", copiedAll:"All info copied",
    copyIbanPrompt:"Copy IBAN:", copyAllPrompt:"Copy info:", waText:"WhatsApp",
  },
  de: {
    siteTitle:"Ar-Rahma Moschee", siteSubtitle:"Projektfortschritt • Ost-Aleppo — Syrien",
    updatesBtn:"Neuigkeiten", donateBtn:"Spenden",
    pill:"Spendenkampagne • Laufendes Projekt",
    heroTitle:"Wer beim Bau einer Moschee hilft, dem baut Allah ein Haus im Paradies",
    heroDesc:"Verfolgen Sie den Bau mit Fotos und Updates. Spenden Sie, um das Projekt abzuschließen.",
    ctaDonate:"💛 Jetzt spenden", ctaPhotos:"🖼️ Fotos", ctaUpdates:"📝 Updates",
    verseLine:"„Wer Allah ein gutes Darlehen gewährt…"", verseRef:"(Al-Baqarah 2:245)",
    heroImageHint:"Legen Sie cover.jpg in uploads ab",
    aboutTitle:"Über die Moschee", aboutText:"Ar-Rahma Moschee in Ost-Aleppo — Syrien.",
    locationLabel:"Standort", locationValue:"Ost-Aleppo — Syrien",
    contactLabel:"WhatsApp (Luxemburg)",
    progressTitle:"Projektstand", progressLabel:"Fortschritt (ca.)", progressNote:"Im Admin bearbeitbar.",
    updatesTitle:"Neuigkeiten", updatesDesc:"Automatische Updates.",
    galleryTitle:"Galerie", galleryDesc:"Echte Fotos vom Bauplatz.",
    donateTitle:"Spenden", donateDesc:"Wählen Sie einen Betrag per Karte / PayPal oder Überweisung.",
    once:"Einmalig", monthly:"Monatlich",
    customAmount:"Anderer Betrag (€)",
    payWithCard:"Per Karte zahlen (Stripe)", payWithPaypal:"Mit PayPal zahlen",
    donateSafeNote:"Sie werden zu einer sicheren Zahlungsseite weitergeleitet.",
    bankTitle:"Banküberweisung (IBAN)",
    beneficiary:"Empfänger:", reference:"Verwendungszweck:",
    copyIban:"📋 IBAN kopieren", copyAll:"📋 Alles kopieren",
    qrTitle:"QR-Code", qrDesc:"Scannen für Überweisungsdaten.",
    adminLink:"Verwaltung",
    copiedIban:"IBAN kopiert", copiedAll:"Informationen kopiert",
    copyIbanPrompt:"IBAN kopieren:", copyAllPrompt:"Informationen kopieren:", waText:"WhatsApp",
  },
  lb: {
    siteTitle:"Ar-Rahma Moschee", siteSubtitle:"Projektfortschrett • Ost-Aleppo — Syrien",
    updatesBtn:"Neiegkeeten", donateBtn:"Spenden",
    pill:"Spendenkampagne • Lafend Projet",
    heroTitle:"Wien beim Bau vun enger Moschee hëlleft, baut Allah him e Haus am Paradäis",
    heroDesc:"Follow de Bau mat Fotoen an Updates. Spend fir de Projet ofzeschléissen.",
    ctaDonate:"💛 Elo spenden", ctaPhotos:"🖼️ Fotoen", ctaUpdates:"📝 Updates",
    verseLine:"„Wien Allah en gudde Prêt gëtt…"", verseRef:"(Al-Baqarah 2:245)",
    heroImageHint:"Leet cover.jpg an uploads",
    aboutTitle:"Iwwert d'Moschee", aboutText:"Ar-Rahma Moschee zu Ost-Aleppo — Syrien.",
    locationLabel:"Standuert", locationValue:"Ost-Aleppo — Syrien",
    contactLabel:"WhatsApp (Lëtzebuerg)",
    progressTitle:"Projet-Stand", progressLabel:"Fortschrett (ca.)", progressNote:"Am Admin ännerbor.",
    updatesTitle:"Neiegkeeten", updatesDesc:"Automatesch Updates.",
    galleryTitle:"Galerie", galleryDesc:"Echt Fotoen vum Bausplaz.",
    donateTitle:"Spenden", donateDesc:"Wielt e Betrag per Kaart / PayPal oder Iwwerweisung.",
    once:"Eemol", monthly:"Méindlech",
    customAmount:"Anere Betrag (€)",
    payWithCard:"Mat Kaart bezuelen (Stripe)", payWithPaypal:"Mat PayPal bezuelen",
    donateSafeNote:"Dir gitt op eng sécher Bezuelungssäit weidergeleet.",
    bankTitle:"Bankiwwerweisung (IBAN)",
    beneficiary:"Empfänger:", reference:"Referenz:",
    copyIban:"📋 IBAN kopéieren", copyAll:"📋 Alles kopéieren",
    qrTitle:"QR-Code", qrDesc:"Scannt fir d'Donnéeën ze kopéieren.",
    adminLink:"Administratioun",
    copiedIban:"IBAN kopéiert", copiedAll:"Informatiounen kopéiert",
    copyIbanPrompt:"IBAN kopéieren:", copyAllPrompt:"Informatiounen kopéieren:", waText:"WhatsApp",
  },
  bs: {
    siteTitle:"Džamija Ar-Rahma", siteSubtitle:"Ažuriranja projekta • Istočni Alep — Sirija",
    updatesBtn:"Ažuriranja", donateBtn:"Doniraj",
    pill:"Donatorska kampanja • Projekat u toku",
    heroTitle:"Ko pomogne izgradnju džamije, Allah mu sagradi kuću u Džennetu",
    heroDesc:"Pratite gradnju sa fotografijama i objavama. Donirajte za završetak projekta.",
    ctaDonate:"💛 Doniraj sada", ctaPhotos:"🖼️ Fotografije", ctaUpdates:"📝 Objave",
    verseLine:""Ko će Allahu dati lijep zajam…"", verseRef:"(El-Bekare 2:245)",
    heroImageHint:"Stavite cover.jpg u uploads",
    aboutTitle:"O džamiji", aboutText:"Projekat izgradnje Džamije Ar-Rahma u Istočnom Alepu — Sirija.",
    locationLabel:"Lokacija", locationValue:"Istočni Alep — Sirija",
    contactLabel:"WhatsApp (Luksemburg)",
    progressTitle:"Status projekta", progressLabel:"Napredak (približno)", progressNote:"Mijenja se u adminu.",
    updatesTitle:"Najnovija ažuriranja", updatesDesc:"Automatska ažuriranja.",
    galleryTitle:"Galerija", galleryDesc:"Stvarne fotografije sa lokacije.",
    donateTitle:"Doniraj", donateDesc:"Odaberite iznos karticom / PayPal ili bankovnim transferom.",
    once:"Jednokratno", monthly:"Mjesečno",
    customAmount:"Drugi iznos (€)",
    payWithCard:"Plati karticom (Stripe)", payWithPaypal:"Plati PayPal-om",
    donateSafeNote:"Bit ćete preusmjereni na sigurnu stranicu plaćanja.",
    bankTitle:"Bankovni transfer (IBAN)",
    beneficiary:"Primalac:", reference:"Referenca:",
    copyIban:"📋 Kopiraj IBAN", copyAll:"📋 Kopiraj sve",
    qrTitle:"QR Code", qrDesc:"Skeniraj QR za podatke.",
    adminLink:"Admin panel",
    copiedIban:"IBAN kopiran", copiedAll:"Podaci kopirani",
    copyIbanPrompt:"Kopiraj IBAN:", copyAllPrompt:"Kopiraj podatke:", waText:"WhatsApp",
  },
  sq: {
    siteTitle:"Xhamia Ar-Rahma", siteSubtitle:"Përditësime të projektit • Alepo Lindore — Siri",
    updatesBtn:"Përditësimet", donateBtn:"Dhuro",
    pill:"Fushatë dhurimesh • Projekt në vazhdim",
    heroTitle:"Ai që ndihmon ndërtimin e një xhamie, Allahu i ndërton atij një shtëpi në Xhenet",
    heroDesc:"Ndiqni ndërtimin me foto dhe përditësime. Dhuroni për përfundimin e projektit.",
    ctaDonate:"💛 Dhuro tani", ctaPhotos:"🖼️ Foto", ctaUpdates:"📝 Përditësime",
    verseLine:""Kush do t'i japë Allahut hua të mirë…"", verseRef:"(El-Bekare 2:245)",
    heroImageHint:"Vendosni cover.jpg në uploads",
    aboutTitle:"Rreth xhamisë", aboutText:"Projekti i xhamisë Ar-Rahma në Alepo Lindore — Siri.",
    locationLabel:"Vendndodhja", locationValue:"Alepo Lindore — Siri",
    contactLabel:"WhatsApp (Luksemburg)",
    progressTitle:"Statusi i projektit", progressLabel:"Progresi (afërsisht)", progressNote:"Ndryshohet në panel.",
    updatesTitle:"Përditësimet", updatesDesc:"Automatike.",
    galleryTitle:"Galeria", galleryDesc:"Foto reale nga vendi.",
    donateTitle:"Dhuro", donateDesc:"Zgjidhni shumën me kartë / PayPal ose transfertë bankare.",
    once:"Njëherë", monthly:"Mujore",
    customAmount:"Shumë tjetër (€)",
    payWithCard:"Pageso me kartë (Stripe)", payWithPaypal:"Pageso me PayPal",
    donateSafeNote:"Do të ridrejtoheni në faqen e pagesës.",
    bankTitle:"Transfer bankar (IBAN)",
    beneficiary:"Përfituesi:", reference:"Referenca:",
    copyIban:"📋 Kopjo IBAN", copyAll:"📋 Kopjo gjithçka",
    qrTitle:"QR Code", qrDesc:"Skanoni QR-in.",
    adminLink:"Paneli i adminit",
    copiedIban:"IBAN kopjuar", copiedAll:"Informacioni kopjuar",
    copyIbanPrompt:"Kopjo IBAN:", copyAllPrompt:"Kopjo informacionin:", waText:"WhatsApp",
  },
};

// ─── language ─────────────────────────────────────────────────
function applyLang(lang) {
  const dict = T[lang] || T.ar;
  document.documentElement.lang = lang;
  document.documentElement.dir  = LANG_DIR[lang] || "ltr";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key && dict[key] !== undefined) el.textContent = dict[key];
  });

  if ($("copyIbanBtn") && dict.copyIban) $("copyIbanBtn").textContent = dict.copyIban;
  if ($("copyAllBtn")  && dict.copyAll)  $("copyAllBtn").textContent  = dict.copyAll;

  localStorage.setItem("lang", lang);
  return dict;
}

function makeWAHref(phone) {
  return "https://wa.me/" + safeText(phone).replace(/[^\d]/g, "");
}

// ══════════════════════════════════
//  INIT
// ══════════════════════════════════
async function init() {
  if ($("year")) $("year").innerText = new Date().getFullYear();

  // Lightbox events
  const lbClose = $("lightboxClose");
  const lb      = $("lightbox");
  if (lbClose) lbClose.addEventListener("click", closeLightbox);
  if (lb) lb.addEventListener("click", (e) => { if (e.target === lb) closeLightbox(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLightbox(); });

  // Language
  const select = $("langSelect");
  const saved  = localStorage.getItem("lang") || "ar";
  if (select) select.value = saved;
  let dict = applyLang(saved);

  if (select) {
    select.addEventListener("change", () => {
      dict = applyLang(select.value);
      wireCopyButtons(currentBank, dict);
    });
  }

  // Tabs
  wireTabs();

  // Load data
  let data;
  try {
    data = await loadData();
  } catch (e) {
    console.error("Failed to load data:", e);
    data = {};
  }

  // Progress
  setProgress(data.progress);

  // WhatsApp
  const waPhone = data.whatsapp || "+352661400511";
  if ($("waBtn"))       $("waBtn").href             = makeWAHref(waPhone);
  if ($("whatsAppText")) $("whatsAppText").innerText = waPhone;

  // Cover image
  if (data.cover && $("heroImage")) $("heroImage").src = data.cover;

  // Bank
  const bank = data.bank || {};
  window.currentBank = bank; // للغة
  if ($("beneficiaryName")) $("beneficiaryName").innerText = safeText(bank.beneficiary);
  if ($("iban"))             $("iban").innerText            = safeText(bank.iban);
  if ($("bic"))              $("bic").innerText             = safeText(bank.bic);
  if ($("referenceText"))    $("referenceText").innerText   = safeText(bank.reference);

  // QR
  renderQR(buildQRText(bank));
  wireCopyButtons(bank, dict);

  // PayPal
  wirePaypalButton(data.paypal?.paypalMe || "");

  // Stripe
  wireStripeButton(currentDonationType);

  // Content
  renderUpdates(data.updates);
  renderGallery(data.gallery);
  wireAmounts();
}

// expose for language switch
let currentBank = {};

init().catch((e) => {
  console.error("Init error:", e);
});
