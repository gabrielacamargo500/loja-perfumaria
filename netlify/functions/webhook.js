/**
 * =====================================================================
 *  NETLIFY FUNCTION: /api/webhook
 *  Recebe o aviso da InfinitePay e REVALIDA via payment_check.
 * =====================================================================
 *  A InfinitePay não assina o webhook (sem HMAC). Por isso o aviso é
 *  tratado só como "gatilho": o pagamento é sempre reconsultado na API
 *  oficial antes de ser considerado pago (protege contra avisos falsos).
 * =====================================================================
 */

const { clean, json, parseBody, getHandle, checkPayment } = require("../lib/infinitepay.js");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Método não permitido." }, { Allow: "POST" });
  }
  if (!getHandle()) {
    return json(503, { error: "INFINITEPAY_HANDLE não configurado." });
  }

  let body;
  try {
    body = parseBody(event);
  } catch (err) {
    return json(err.statusCode || 400, { error: err.message });
  }

  const orderNsu = clean(body.order_nsu, 80);

  try {
    const result = await checkPayment({
      orderNsu,
      transactionNsu: clean(body.transaction_nsu, 80),
      slug: clean(body.invoice_slug || body.slug, 80)
    });

    if (result.paid) {
      // Se conectar um banco no futuro, use query parametrizada:
      // await db.query(
      //   "UPDATE pedidos SET status = $1, paid_amount = $2 WHERE order_nsu = $3 AND status = 'pending'",
      //   ["paid", result.paid_amount, orderNsu]
      // );
      console.log("[InfinitePay] Pagamento confirmado:", orderNsu);
    } else {
      console.log("[InfinitePay] Aviso recebido, mas pagamento não confirmado:", orderNsu);
    }

    return json(200, { received: true });
  } catch (err) {
    if (err.statusCode === 400) {
      return json(400, { error: err.message });
    }
    // 502 faz a InfinitePay tentar reenviar o aviso mais tarde
    return json(502, { received: false });
  }
};
