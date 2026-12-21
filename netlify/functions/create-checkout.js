/**
 * =====================================================================
 *  NETLIFY FUNCTION: /api/create-checkout
 *  Cria o link de pagamento REAL na InfinitePay com preço blindado.
 * =====================================================================
 *  PROTEÇÕES:
 *  - O navegador envia só { id, qty }. Preço, cupom e frete são
 *    recalculados AQUI lendo ../../produtos.js (preço do front é ignorado).
 *  - IDs validados por allowlist, quantidades inteiras e limitadas.
 *  - Sem SQL (zero risco de SQL Injection). Se um dia usar banco,
 *    use SEMPRE queries parametrizadas ($1, $2...).
 * =====================================================================
 */

const crypto = require("crypto");
const { LOJA_CONFIG, PRODUTOS } = require("../../produtos.js");
const {
  INFINITEPAY_LINKS_URL,
  clean,
  json,
  parseBody,
  isSameOrigin,
  getHandle,
  apiHeaders,
  getBaseUrl
} = require("../lib/infinitepay.js");

const CATALOG = new Map(PRODUTOS.map((p) => [p.id, p]));
const ID_REGEX = /^[a-z0-9-]{1,40}$/;
const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,}$/;
const MAX_LINES = 20;

// Converte telefone brasileiro para E.164 (+55DDDNÚMERO) exigido pela InfinitePay.
// Retorna "" se não for válido (o campo é opcional na InfinitePay).
function normalizePhoneE164(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) {
    return `+55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    return `+${digits}`;
  }
  return "";
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Método não permitido." }, { Allow: "POST" });
  }

  if (!isSameOrigin(event)) {
    return json(403, { error: "Origem não autorizada." });
  }

  const handle = getHandle();
  if (!handle) {
    return json(503, {
      error: "Pagamento ainda não configurado. Defina INFINITEPAY_HANDLE nas variáveis de ambiente da Netlify."
    });
  }

  let body;
  try {
    body = parseBody(event);
  } catch (err) {
    return json(err.statusCode || 400, { error: err.message });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return json(400, { error: "A sacola está vazia ou inválida." });
  }
  if (body.items.length > MAX_LINES) {
    return json(400, { error: "Limite de itens excedido." });
  }

  // Agrupa itens validando SOMENTE contra o catálogo oficial
  const maxQty = Number(LOJA_CONFIG.maxUnidadesPorItem) || 10;
  const qtyById = new Map();

  for (const item of body.items) {
    if (!item || typeof item !== "object") {
      return json(400, { error: "Item inválido." });
    }
    const id = String(item.id || "").trim();
    const qty = Number(item.qty);

    if (!ID_REGEX.test(id) || !CATALOG.has(id)) {
      return json(400, { error: "Produto inexistente no catálogo oficial." });
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) {
      return json(400, { error: `Quantidade inválida (permitido: 1 a ${maxQty}).` });
    }
    const next = (qtyById.get(id) || 0) + qty;
    if (next > maxQty) {
      return json(400, { error: `Máximo de ${maxQty} unidades por perfume.` });
    }
    qtyById.set(id, next);
  }

  // Dados do cliente (somente texto limpo)
  const c = body.customer && typeof body.customer === "object" ? body.customer : {};
  const nome = clean(c.nome, 80);
  const email = clean(c.email, 120).toLowerCase();
  const telefone = normalizePhoneE164(c.telefone);
  const endereco = clean(c.endereco, 140);

  if (nome.length < 2 || !EMAIL_REGEX.test(email) || endereco.length < 4) {
    return json(400, { error: "Preencha nome, e-mail válido e endereço." });
  }

  // Recalcula TUDO em centavos no servidor
  let subtotalCents = 0;
  const lineItems = [];
  for (const [id, qty] of qtyById.entries()) {
    const prod = CATALOG.get(id);
    const unitCents = Math.round(Number(prod.preco) * 100);
    if (!Number.isInteger(unitCents) || unitCents <= 0) {
      return json(500, { error: "Preço inválido no catálogo do servidor." });
    }
    subtotalCents += unitCents * qty;
    lineItems.push({ quantity: qty, price: unitCents, description: clean(prod.nome, 80) });
  }

  // Cupom validado só contra a configuração do servidor
  const couponInput = clean(body.coupon, 24).toUpperCase();
  const activeCoupon = clean(LOJA_CONFIG.cupomCodigo, 24).toUpperCase();
  const couponPct =
    activeCoupon && couponInput === activeCoupon
      ? Math.max(0, Math.min(80, Number(LOJA_CONFIG.cupomDesconto) || 0))
      : 0;
  const discountCents = Math.round(subtotalCents * (couponPct / 100));
  const afterDiscountCents = Math.max(0, subtotalCents - discountCents);

  // Frete calculado no servidor
  const freeShippingCents = Math.round((Number(LOJA_CONFIG.freteGratisAcima) || 0) * 100);
  const shippingCents =
    afterDiscountCents >= freeShippingCents ? 0 : Math.round((Number(LOJA_CONFIG.valorFrete) || 0) * 100);

  // Com desconto, envia um item único com o valor exato já descontado
  const resumo = Array.from(qtyById.entries())
    .map(([id, q]) => `${q}x ${CATALOG.get(id).nome}`)
    .join(", ");
  const apiItems =
    discountCents > 0
      ? [{ quantity: 1, price: afterDiscountCents, description: clean(`${LOJA_CONFIG.nome}: ${resumo}`, 120) }]
      : [...lineItems];

  if (shippingCents > 0) {
    apiItems.push({ quantity: 1, price: shippingCents, description: "Frete" });
  }

  const totalCents = afterDiscountCents + shippingCents;
  if (totalCents < 100) {
    return json(400, { error: "O valor mínimo para pagamento é R$ 1,00." });
  }

  const orderNsu = `MR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const baseUrl = getBaseUrl();

  const payload = {
    handle,
    items: apiItems,
    order_nsu: orderNsu,
    customer: { name: nome, email }
  };
  if (telefone) payload.customer.phone_number = telefone;
  if (baseUrl) {
    payload.redirect_url = `${baseUrl}/?pagamento=retorno`;
    payload.webhook_url = `${baseUrl}/api/webhook`;
  }

  // Exemplo SEGURO caso conecte um banco no futuro (query parametrizada):
  // await db.query(
  //   "INSERT INTO pedidos (order_nsu, cliente_email, total_centavos, status) VALUES ($1, $2, $3, $4)",
  //   [orderNsu, email, totalCents, "pending"]
  // );

  try {
    const response = await fetch(INFINITEPAY_LINKS_URL, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));

    let checkoutUrl = "";
    try {
      const parsed = new URL(data.url);
      if (parsed.protocol === "https:") checkoutUrl = parsed.href;
    } catch (_) {}

    if (!response.ok || !checkoutUrl) {
      const detail =
        (data && (data.message || data.error || data.detail)) ||
        (Array.isArray(data?.errors) ? data.errors.map((e) => e.message || String(e)).join("; ") : "");
      console.error("[InfinitePay /links erro]", response.status, JSON.stringify(data).slice(0, 500));
      return json(502, {
        error: detail
          ? `InfinitePay (${response.status}): ${clean(detail, 180)}`
          : `InfinitePay retornou erro ${response.status}. Confira INFINITEPAY_HANDLE (sem $) e os dados do pedido.`
      });
    }

    return json(200, {
      url: checkoutUrl,
      order_nsu: orderNsu,
      total_cents: totalCents,
      discount_cents: discountCents,
      shipping_cents: shippingCents
    });
  } catch (_) {
    return json(502, { error: "Erro ao comunicar com a InfinitePay." });
  }
};
