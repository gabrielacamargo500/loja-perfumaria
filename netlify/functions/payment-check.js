/**
 * =====================================================================
 *  NETLIFY FUNCTION: /api/payment-check
 *  Confirma direto na InfinitePay se o pedido foi REALMENTE pago.
 *  Nunca confie em "?paid=true" na URL — sempre pergunte à API oficial.
 * =====================================================================
 */

const { clean, json, parseBody, isSameOrigin, getHandle, checkPayment } = require("../lib/infinitepay.js");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Método não permitido." }, { Allow: "POST" });
  }
  if (!isSameOrigin(event)) {
    return json(403, { error: "Origem não autorizada." });
  }
  if (!getHandle()) {
    return json(503, { error: "INFINITEPAY_HANDLE não configurado." });
  }

  try {
    const body = parseBody(event);
    const orderNsu = clean(body.order_nsu, 80);
    const result = await checkPayment({
      orderNsu,
      transactionNsu: clean(body.transaction_nsu, 80),
      slug: clean(body.slug, 80)
    });
    return json(200, { ...result, order_nsu: orderNsu });
  } catch (err) {
    return json(err.statusCode || 502, { paid: false, error: err.message || "Erro ao consultar a InfinitePay." });
  }
};
