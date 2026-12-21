/**
 * =====================================================================
 *  BIBLIOTECA COMPARTILHADA DAS NETLIFY FUNCTIONS (InfinitePay)
 * =====================================================================
 *  Fica fora de netlify/functions/ para NÃO virar um endpoint público.
 *  - Lê chaves apenas de variáveis de ambiente (nunca no front-end).
 *  - Valida e limpa todos os dados recebidos.
 * =====================================================================
 */

const INFINITEPAY_LINKS_URL = "https://api.checkout.infinitepay.io/links";
const INFINITEPAY_CHECK_URL = "https://api.checkout.infinitepay.io/payment_check";
const NSU_REGEX = /^[A-Za-z0-9_-]{4,80}$/;
const MAX_BODY_BYTES = 20000;

// Remove caracteres de controle e limita o tamanho
function clean(val, maxLen = 120) {
  return String(val ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function json(statusCode, data, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    },
    body: JSON.stringify(data)
  };
}

// Lê o corpo JSON do evento da Netlify com limite de tamanho
function parseBody(event) {
  let raw = event.body || "";
  if (event.isBase64Encoded) {
    raw = Buffer.from(raw, "base64").toString("utf8");
  }
  if (raw.length > MAX_BODY_BYTES) {
    const err = new Error("Requisição muito grande.");
    err.statusCode = 413;
    throw err;
  }
  try {
    const parsed = JSON.parse(raw || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch (_) {
    const err = new Error("JSON inválido.");
    err.statusCode = 400;
    throw err;
  }
}

function getHeader(event, name) {
  const headers = event.headers || {};
  return headers[name.toLowerCase()] || headers[name] || "";
}

// Bloqueia chamadas vindas de outros sites (mitigação de CSRF)
function isSameOrigin(event) {
  const origin = getHeader(event, "origin");
  if (!origin) return true; // chamadas server-to-server não enviam Origin
  const host = getHeader(event, "x-forwarded-host") || getHeader(event, "host");
  try {
    return new URL(origin).host === host;
  } catch (_) {
    return false;
  }
}

function getHandle() {
  return clean(process.env.INFINITEPAY_HANDLE, 80).replace(/^\$/, "");
}

function apiHeaders() {
  const headers = { "Content-Type": "application/json" };
  const key = clean(process.env.INFINITEPAY_API_KEY, 200);
  if (key) headers["X-Api-Key"] = key;
  return headers;
}

// URL pública do site: SITE_URL manual ou a variável URL que a Netlify cria sozinha
function getBaseUrl() {
  const candidates = [process.env.SITE_URL, process.env.URL];
  for (const c of candidates) {
    const val = clean(c, 200).replace(/\/+$/, "");
    if (/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(val)) return val;
  }
  return "";
}

// Consulta oficial: o pedido foi REALMENTE pago?
async function checkPayment({ orderNsu, transactionNsu, slug }) {
  if (!NSU_REGEX.test(orderNsu) || !NSU_REGEX.test(transactionNsu) || !NSU_REGEX.test(slug)) {
    const err = new Error("Parâmetros de verificação inválidos.");
    err.statusCode = 400;
    throw err;
  }

  const response = await fetch(INFINITEPAY_CHECK_URL, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({
      handle: getHandle(),
      order_nsu: orderNsu,
      transaction_nsu: transactionNsu,
      slug
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error("Não foi possível confirmar com a InfinitePay.");
    err.statusCode = 502;
    throw err;
  }

  return {
    paid: data.paid === true,
    amount: typeof data.amount === "number" ? data.amount : null,
    paid_amount: typeof data.paid_amount === "number" ? data.paid_amount : null,
    capture_method: clean(data.capture_method, 30) || null
  };
}

module.exports = {
  INFINITEPAY_LINKS_URL,
  clean,
  json,
  parseBody,
  isSameOrigin,
  getHandle,
  apiHeaders,
  getBaseUrl,
  checkPayment
};
