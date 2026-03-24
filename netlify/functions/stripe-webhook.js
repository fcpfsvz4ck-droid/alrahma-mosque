// netlify/functions/stripe-webhook.js
// يستقبل إشعارات من Stripe ويحدّث حالة التبرع في قاعدة البيانات

const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

async function updateDonation(sessionId, status, email, name) {
  const body = { status };
  if (email) body.donor_email = email;
  if (name)  body.donor_name  = name;

  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/donations?stripe_session_id=eq.${encodeURIComponent(sessionId)}`,
    {
      method:  "PATCH",
      headers: {
        "apikey":        SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Content-Type":  "application/json",
        "Prefer":        "return=minimal",
      },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) throw new Error(`Supabase PATCH failed: ${res.status}`);
}

exports.handler = async (event) => {
  const sig     = event.headers["stripe-signature"];
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;
  let stripeEvent;

  try {
    stripeEvent = stripe.webhooks.constructEvent(event.body, sig, secret);
  } catch (err) {
    console.error("Webhook signature error:", err.message);
    return { statusCode: 400, body: `Webhook Error: ${err.message}` };
  }

  try {
    if (stripeEvent.type === "checkout.session.completed") {
      const session = stripeEvent.data.object;
      await updateDonation(
        session.id,
        "completed",
        session.customer_details?.email || "",
        session.customer_details?.name  || ""
      );
    }

    if (stripeEvent.type === "checkout.session.expired") {
      const session = stripeEvent.data.object;
      await updateDonation(session.id, "failed", "", "");
    }

    return { statusCode: 200, body: JSON.stringify({ received: true }) };
  } catch (err) {
    console.error("Webhook handler error:", err);
    return { statusCode: 500, body: `Handler error: ${err.message}` };
  }
};
