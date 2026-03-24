// netlify/functions/create-checkout-session.js
// ينشئ Stripe Checkout Session ويعيد الـ URL

const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

async function savePendingDonation(sessionId, amount, type) {
  await fetch(`${SUPABASE_URL}/rest/v1/donations`, {
    method: "POST",
    headers: {
      "apikey":        SUPABASE_KEY,
      "Authorization": `Bearer ${SUPABASE_KEY}`,
      "Content-Type":  "application/json",
      "Prefer":        "return=minimal",
    },
    body: JSON.stringify({
      amount_eur:        amount,
      type:              type,
      method:            "stripe",
      stripe_session_id: sessionId,
      status:            "pending",
    }),
  });
}

exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin":  "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { amount, type = "once" } = JSON.parse(event.body || "{}");

    if (!amount || isNaN(amount) || Number(amount) < 1) {
      return { statusCode: 400, body: JSON.stringify({ error: "Invalid amount" }) };
    }

    const amountCents = Math.round(Number(amount) * 100);
    const origin      = event.headers.origin || event.headers.referer || "https://alrahma.mosque.io";

    const sessionParams = {
      payment_method_types: ["card"],
      mode:                 type === "monthly" ? "subscription" : "payment",
      line_items: [{
        price_data: type === "monthly"
          ? undefined
          : {
              currency:     "eur",
              unit_amount:  amountCents,
              product_data: {
                name:        "تبرع لجامع الرحمة / Don Mosquée Ar-Rahma",
                description: "مشروع بناء جامع الرحمة - شرق حلب، سوريا",
              },
            },
        // للاشتراك الشهري نستخدم price ID
        ...(type === "monthly" ? { price: process.env.STRIPE_MONTHLY_PRICE_ID, quantity: 1 } : { quantity: 1 }),
      }],
      success_url: `${origin}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${origin}/#donate`,
      metadata: {
        project: "ar-rahma-mosque",
        type:    type,
      },
    };

    // للتبرع المرة الواحدة لا نحتاج price_data لـ subscription
    if (type !== "monthly") {
      // تأكيد الـ line_item صح
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    // احفظ التبرع كـ pending في قاعدة البيانات
    await savePendingDonation(session.id, Number(amount), type);

    return {
      statusCode: 200,
      headers: {
        "Content-Type":                "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({ url: session.url }),
    };
  } catch (err) {
    console.error("Stripe error:", err);
    return {
      statusCode: 500,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: err.message }),
    };
  }
};
