# Maison Rosalie — Guia de Deploy na Netlify & Edição

## 1. Como editar nomes, preços e imagens

Abra `produtos.js` e altere os campos de cada perfume:
- `nome`: nome exibido na vitrine
- `preco`: preço em reais com **ponto** (ex.: `189.90` = R$ 189,90)
- `imagem`: caminho da foto em `assets/` (ex.: `"assets/cha-das-rosas.jpg"`)

> **Modo teste atual:** todos os perfumes estão em `1.0` (R$ 1,00) e o frete em `0.0` (R$ 0,00) para testar na InfinitePay. Depois de testar, restaure os preços reais e o frete (`freteGratisAcima: 299.0`, `valorFrete: 19.9`).

---

## 2. Como publicar na Netlify

1. Suba toda a pasta do projeto para um repositório no **GitHub** (incluindo `netlify/`, `assets/`, `netlify.toml`, `produtos.js`, `index.html`, `styles.css` e `app.js`).
2. Entre na **Netlify** → **Add new site → Import an existing project** → escolha o repositório.
3. Deixe **Build command** em branco e **Publish directory** como `.` (o `netlify.toml` já configura tudo automaticamente).
4. Em **Site configuration → Environment variables**, adicione:
   - `INFINITEPAY_HANDLE` → sua InfiniteTag **sem** o `$` (ex.: `maisonrosalie`)
   - `INFINITEPAY_API_KEY` → sua chave `inchk_...` *(opcional, se usar chave na InfinitePay)*
   - `SITE_URL` → endereço do site (ex.: `https://maison-rosalie.netlify.app`) *(opcional; a Netlify também define `URL` automaticamente)*
5. Faça **Trigger deploy** (novo deploy).

Os endpoints `/api/create-checkout`, `/api/payment-check` e `/api/webhook` são redirecionados automaticamente para `/.netlify/functions/*` pelo `netlify.toml`.

---

## 3. Proteções de segurança incluídas

- **Preços blindados no servidor:** o navegador envia só `{ id, qty }`; o servidor (`netlify/functions/create-checkout.js`) recalcula subtotal, cupom e frete em centavos usando `produtos.js`.
- **Anti-SQL Injection:** não há SQL concatenado; IDs e NSUs passam por validação *allowlist* regex. Comentários mostram como usar queries parametrizadas (`$1, $2`) se um banco for conectado no futuro.
- **Anti-spoofing de pagamento:** tanto `webhook.js` quanto `payment-check.js` consultam diretamente a API oficial da InfinitePay (`/payment_check`).
- **Anti-XSS e CSP:** `app.js` escapa saídas dinâmicas (`escapeHtml`), não usa handlers inline e `netlify.toml` aplica `Content-Security-Policy`.
- **Anti-CSRF básico:** `create-checkout.js` e `payment-check.js` conferem o cabeçalho `Origin` contra o `Host`.
