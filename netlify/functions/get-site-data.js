// netlify/functions/get-site-data.js
// يجلب كل بيانات الموقع من Supabase ويرسلها للفرونت

const SUPABASE_URL  = process.env.SUPABASE_URL;
const SUPABASE_KEY  = process.env.SUPABASE_SERVICE_KEY; // service_role key (سري، فقط في Netlify env)

async function query(table, params = "") {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${params}`, {
    headers: {
      "apikey":        SUPABASE_KEY,
      "Authorization": `Bearer ${SUPABASE_KEY}`,
      "Content-Type":  "application/json",
    },
  });
  if (!res.ok) throw new Error(`Supabase error on ${table}: ${res.status}`);
  return res.json();
}

exports.handler = async () => {
  try {
    const [settingsArr, updates, gallery] = await Promise.all([
      query("settings", "?id=eq.1"),
      query("updates",  "?order=update_date.desc"),
      query("gallery",  "?order=sort_order.asc"),
    ]);

    const s = settingsArr[0] || {};

    const payload = {
      progress:  s.progress  || 0,
      whatsapp:  s.whatsapp  || "",
      cover:     s.cover_image || "uploads/cover.jpg",
      bank: {
        beneficiary: s.beneficiary || "",
        iban:        s.iban        || "",
        bic:         s.bic         || "",
        reference:   s.reference   || "",
      },
      paypal: { paypalMe: s.paypal_url || "" },
      updates: updates.map(u => ({
        title: u.title,
        date:  u.update_date,
        text:  u.body,
      })),
      gallery: gallery.map(g => ({
        image:   g.image_url,
        caption: g.caption,
      })),
    };

    return {
      statusCode: 200,
      headers: {
        "Content-Type":                "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control":               "public, max-age=60", // cache دقيقة واحدة
      },
      body: JSON.stringify(payload),
    };
  } catch (err) {
    console.error("get-site-data error:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
