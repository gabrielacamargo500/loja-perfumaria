/**
 * =====================================================================
 *  MAISON ROSALIE — VITRINE DO CLIENTE (SEGURA & COMPATÍVEL COM CSP)
 * =====================================================================
 *  - Catálogo lido diretamente de produtos.js (fonte única de verdade).
 *  - Nenhum preço enviado pelo navegador é usado na cobrança:
 *    /api/create-checkout (Netlify Function) recalcula tudo no servidor antes da InfinitePay.
 *  - Sem handlers inline (onerror/onclick) e com escapeHtml() contra XSS.
 * =====================================================================
 */

(() => {
  "use strict";

  const STORAGE_CART = "maison_rosalie_sacola_v3";
  const FALLBACK_IMAGE = "assets/cha-das-rosas.jpg";

  const config = { ...window.LOJA_CONFIG };
  const products = Array.isArray(window.PRODUTOS_PADRAO) ? window.PRODUTOS_PADRAO : [];
  let cart = loadCart();
  let appliedCoupon = null;
  let currentCategory = "Todos";
  let currentSearch = "";
  let currentSort = "featured";

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function loadCart() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CART));
      if (Array.isArray(saved)) return saved;
    } catch (_) {}
    return [];
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_CART, JSON.stringify(cart));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBRL(val) {
    return (Number(val) || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
  }

  function safeImage(src) {
    const val = String(src || "").trim();
    if (!val) return FALLBACK_IMAGE;
    if (/^assets\/[a-zA-Z0-9._-]+$/.test(val)) return val;
    try {
      const parsed = new URL(val);
      if (parsed.protocol === "https:") return parsed.href;
    } catch (_) {}
    return FALLBACK_IMAGE;
  }

  function safeHttpsUrl(raw) {
    try {
      const parsed = new URL(String(raw || "").trim());
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch (_) {
      return "";
    }
  }

  function bindImageFallbacks(container) {
    container.querySelectorAll("img").forEach((img) => {
      img.addEventListener(
        "error",
        () => {
          if (img.getAttribute("src") !== FALLBACK_IMAGE) {
            img.src = FALLBACK_IMAGE;
          }
        },
        { once: true }
      );
    });
  }

  function toast(message) {
    const stack = $("#toastStack");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  // ---------- Identidade & links ----------
  function renderBrandConfig() {
    document.title = `${config.nome} — ${config.slogan || "Parfumerie de Jardin"}`;
    $("#brandName").textContent = config.nome;
    $("#brandSlogan").textContent = config.slogan || "Parfumerie de Jardin";
    $("#footerBrandName").textContent = config.nome;

    const freeMin = Number(config.freteGratisAcima) || 0;
    const shipVal = Number(config.valorFrete) || 0;
    $("#perkFreteText").textContent =
      shipVal === 0 ? "Frete grátis em toda a loja" : `Acima de ${formatBRL(freeMin)}`;

    if (config.cupomCodigo && config.cupomDesconto > 0) {
      $("#heroCouponText").textContent = config.cupomCodigo;
      $("#heroCouponPct").textContent = `${config.cupomDesconto}%`;
      $("#couponInput").placeholder = `Cupom (ex: ${config.cupomCodigo})`;
    }
  }

  // ---------- Destaque em arco no hero ----------
  function renderHeroFeatured() {
    const featured = products.find((p) => p.id === "jardim-antonieta") || products[0];
    const container = $("#heroFeaturedCard");
    if (!featured) return;

    container.innerHTML = `
      <div class="featured-media">
        <img src="${escapeHtml(safeImage(featured.imagem))}" alt="${escapeHtml(featured.nome)}">
      </div>
      <div class="featured-info">
        <h3>${escapeHtml(featured.nome)}</h3>
        <p>${escapeHtml(featured.resumoNotas || featured.categoria)}</p>
        <span class="featured-price">${formatBRL(featured.preco)}</span>
        <div class="card-actions">
          <button type="button" class="btn btn-rose btn-sm" data-add="${escapeHtml(featured.id)}">Adicionar</button>
          <button type="button" class="btn btn-outline btn-sm" data-detail="${escapeHtml(featured.id)}">Notas</button>
        </div>
      </div>
    `;
    bindImageFallbacks(container);
  }

  // ---------- Catálogo ----------
  function getFilteredProducts() {
    const q = currentSearch.trim().toLowerCase();
    let list = products.filter((p) => {
      if (currentCategory !== "Todos" && p.categoria !== currentCategory) return false;
      if (!q) return true;
      const hay = [
        p.nome,
        p.categoria,
        p.resumoNotas,
        p.descricao,
        p.notas?.topo,
        p.notas?.coracao,
        p.notas?.fundo
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (currentSort === "price-asc") {
      list = [...list].sort((a, b) => Number(a.preco) - Number(b.preco));
    } else if (currentSort === "price-desc") {
      list = [...list].sort((a, b) => Number(b.preco) - Number(a.preco));
    } else if (currentSort === "name-asc") {
      list = [...list].sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
    }
    return list;
  }

  function renderCatalog() {
    const grid = $("#productGrid");
    const empty = $("#emptyState");
    const list = getFilteredProducts();

    if (list.length === 0) {
      grid.innerHTML = "";
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    grid.innerHTML = list
      .map(
        (p) => `
          <article class="product-card">
            <div class="card-media" data-detail="${escapeHtml(p.id)}">
              ${p.selo ? `<span class="card-badge">${escapeHtml(p.selo)}</span>` : ""}
              <img src="${escapeHtml(safeImage(p.imagem))}" alt="${escapeHtml(p.nome)}" loading="lazy">
            </div>
            <div class="card-meta">
              <span class="cat-label">${escapeHtml(p.categoria || "Perfume")}</span>
              <span class="volume-label">${escapeHtml(p.volume || "50 ml")}</span>
            </div>
            <h3 class="card-title" data-detail="${escapeHtml(p.id)}">${escapeHtml(p.nome)}</h3>
            <p class="card-notes">${escapeHtml(p.resumoNotas || "")}</p>
            <div class="card-price">${formatBRL(p.preco)}</div>
            <div class="card-actions">
              <button type="button" class="btn btn-rose btn-sm" data-add="${escapeHtml(p.id)}">Adicionar à sacola</button>
              <button type="button" class="btn btn-outline btn-sm" data-detail="${escapeHtml(p.id)}">Detalhes</button>
            </div>
          </article>
        `
      )
      .join("");
    bindImageFallbacks(grid);
  }

  // ---------- Sacola ----------
  function addToCart(productId, qty = 1) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const maxQty = Number(config.maxUnidadesPorItem) || 10;
    const existing = cart.find((item) => item.id === productId);
    if (existing) {
      if (existing.qty + qty > maxQty) {
        toast(`Limite de ${maxQty} unidades por perfume.`);
        return;
      }
      existing.qty += qty;
    } else {
      cart.push({ id: productId, qty: Math.min(qty, maxQty) });
    }
    saveCart();
    renderCart();
    toast(`${prod.nome} adicionado à sacola.`);
  }

  function updateCartQty(productId, delta) {
    const maxQty = Number(config.maxUnidadesPorItem) || 10;
    const item = cart.find((i) => i.id === productId);
    if (!item) return;
    item.qty += delta;
    if (item.qty > maxQty) item.qty = maxQty;
    if (item.qty <= 0) {
      cart = cart.filter((i) => i.id !== productId);
    }
    saveCart();
    renderCart();
  }

  function removeFromCart(productId) {
    cart = cart.filter((i) => i.id !== productId);
    saveCart();
    renderCart();
  }

  function getCartTotals() {
    const maxQty = Number(config.maxUnidadesPorItem) || 10;
    const validItems = cart
      .map((ci) => {
        const prod = products.find((p) => p.id === ci.id);
        return prod ? { prod, qty: Math.max(1, Math.min(maxQty, parseInt(ci.qty, 10) || 1)) } : null;
      })
      .filter(Boolean);

    const count = validItems.reduce((sum, x) => sum + x.qty, 0);
    const subtotal = validItems.reduce((sum, x) => sum + Number(x.prod.preco) * x.qty, 0);
    const discountPct = appliedCoupon ? Number(config.cupomDesconto) || 0 : 0;
    const discount = subtotal * (discountPct / 100);
    const afterDiscount = Math.max(0, subtotal - discount);
    const freeMin = Number(config.freteGratisAcima) || 0;
    const shipping = count === 0 || afterDiscount >= freeMin ? 0 : Number(config.valorFrete) || 0;
    const total = afterDiscount + shipping;
    const progress = freeMin > 0 ? Math.min(100, (afterDiscount / freeMin) * 100) : 100;
    const remaining = Math.max(0, freeMin - afterDiscount);

    return { validItems, count, subtotal, discount, shipping, total, progress, remaining };
  }

  function renderCart() {
    const t = getCartTotals();
    $("#cartCount").textContent = t.count;
    $("#cartSubtitle").textContent = t.count === 1 ? "1 frasco selecionado" : `${t.count} frascos selecionados`;

    if (Number(config.valorFrete) === 0 || (t.remaining <= 0 && t.count > 0)) {
      $("#shippingMessage").innerHTML = `Você ganhou <strong>frete de cortesia</strong>!`;
      $("#shippingBarFill").style.width = "100%";
    } else if (t.count === 0) {
      $("#shippingMessage").innerHTML = `Frete de cortesia acima de <strong>${formatBRL(config.freteGratisAcima)}</strong>.`;
      $("#shippingBarFill").style.width = "0%";
    } else {
      $("#shippingMessage").innerHTML = `Faltam <strong>${formatBRL(t.remaining)}</strong> para frete de cortesia.`;
      $("#shippingBarFill").style.width = `${t.progress}%`;
    }

    const wrap = $("#cartItems");
    if (t.validItems.length === 0) {
      wrap.innerHTML = `<div class="cart-empty"><p>Sua sacola ainda está vazia.</p><small>Escolha um perfume do nosso jardim.</small></div>`;
      $("#openCheckoutBtn").disabled = true;
    } else {
      wrap.innerHTML = t.validItems
        .map(
          ({ prod, qty }) => `
            <div class="cart-item">
              <img src="${escapeHtml(safeImage(prod.imagem))}" alt="${escapeHtml(prod.nome)}">
              <div class="cart-item-info">
                <strong>${escapeHtml(prod.nome)}</strong>
                <small>${escapeHtml(prod.volume || "50 ml")}</small>
                <div class="cart-item-price">${formatBRL(Number(prod.preco) * qty)}</div>
                <div class="qty-row">
                  <button type="button" class="qty-btn" data-qty-minus="${escapeHtml(prod.id)}" aria-label="Diminuir">−</button>
                  <span class="qty-val">${qty}</span>
                  <button type="button" class="qty-btn" data-qty-plus="${escapeHtml(prod.id)}" aria-label="Aumentar">+</button>
                </div>
              </div>
              <button type="button" class="remove-item-btn" data-remove="${escapeHtml(prod.id)}" aria-label="Remover">✕</button>
            </div>
          `
        )
        .join("");
      bindImageFallbacks(wrap);
      $("#openCheckoutBtn").disabled = false;
    }

    $("#cartSubtotal").textContent = formatBRL(t.subtotal);
    $("#discountRow").hidden = t.discount <= 0;
    $("#cartDiscount").textContent = `- ${formatBRL(t.discount)}`;
    $("#cartShipping").textContent = t.count === 0 ? "R$ 0,00" : t.shipping === 0 ? "Cortesia" : formatBRL(t.shipping);
    $("#cartTotal").textContent = formatBRL(t.total);
  }

  // ---------- Overlays ----------
  function syncBackdrop() {
    const drawerOpen = $("#cartDrawer").classList.contains("open");
    const anyModal = $$(".modal-wrap").some((m) => !m.hidden);
    $("#backdrop").hidden = !(drawerOpen || anyModal);
    document.body.style.overflow = drawerOpen || anyModal ? "hidden" : "";
  }

  function openCart() {
    $("#cartDrawer").classList.add("open");
    $("#cartDrawer").setAttribute("aria-hidden", "false");
    syncBackdrop();
  }

  function closeCart() {
    $("#cartDrawer").classList.remove("open");
    $("#cartDrawer").setAttribute("aria-hidden", "true");
    syncBackdrop();
  }

  function openModal(id) {
    closeCart();
    $$(".modal-wrap").forEach((m) => {
      if (m.id !== id) m.hidden = true;
    });
    const el = document.getElementById(id);
    if (el) el.hidden = false;
    syncBackdrop();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
    syncBackdrop();
  }

  function closeAllOverlays() {
    closeCart();
    $$(".modal-wrap").forEach((m) => (m.hidden = true));
    syncBackdrop();
  }

  // ---------- Detalhes ----------
  function openDetailModal(productId) {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    let detailQty = 1;
    const container = $("#detailContent");

    container.innerHTML = `
      <div class="detail-photo">
        <img src="${escapeHtml(safeImage(p.imagem))}" alt="${escapeHtml(p.nome)}">
      </div>
      <div class="detail-info">
        <span class="cat-label">${escapeHtml(p.categoria || "Perfume")} · ${escapeHtml(p.volume || "50 ml")}</span>
        <h2 id="detailName">${escapeHtml(p.nome)}</h2>
        <div class="card-price" style="margin:0 0 8px;">${formatBRL(p.preco)}</div>
        <p class="detail-desc">${escapeHtml(p.descricao || p.resumoNotas || "")}</p>
        <div class="notes-pyramid">
          <div class="note-tier"><strong>Topo:</strong> ${escapeHtml(p.notas?.topo || "Frescor floral")}</div>
          <div class="note-tier"><strong>Coração:</strong> ${escapeHtml(p.notas?.coracao || p.resumoNotas || "")}</div>
          <div class="note-tier"><strong>Fundo:</strong> ${escapeHtml(p.notas?.fundo || "Almíscar de seda")}</div>
        </div>
        <div class="detail-buy-row">
          <div class="qty-pill">
            <button type="button" class="qty-btn" id="detailMinus" aria-label="Diminuir">−</button>
            <strong id="detailQtyVal">1</strong>
            <button type="button" class="qty-btn" id="detailPlus" aria-label="Aumentar">+</button>
          </div>
          <button type="button" class="btn btn-rose" id="detailAddBtn">Adicionar à sacola</button>
        </div>
      </div>
    `;
    bindImageFallbacks(container);

    $("#detailMinus").addEventListener("click", () => {
      detailQty = Math.max(1, detailQty - 1);
      $("#detailQtyVal").textContent = detailQty;
    });
    $("#detailPlus").addEventListener("click", () => {
      detailQty = Math.min(Number(config.maxUnidadesPorItem) || 10, detailQty + 1);
      $("#detailQtyVal").textContent = detailQty;
    });
    $("#detailAddBtn").addEventListener("click", () => {
      addToCart(p.id, detailQty);
      closeModal("detailModal");
      openCart();
    });

    openModal("detailModal");
  }

  // ---------- Checkout Seguro (InfinitePay via /api/create-checkout) ----------
  function openCheckout() {
    const t = getCartTotals();
    if (t.validItems.length === 0) return;
    $("#checkoutForm").hidden = false;
    $("#orderResult").hidden = true;
    $("#checkoutError").hidden = true;
    $("#submitCheckoutBtn").disabled = false;
    $("#submitCheckoutBtn").textContent = "Pagar com InfinitePay";

    const lines = t.validItems
      .map(({ prod, qty }) => `<div class="total-row"><span>${qty}x ${escapeHtml(prod.nome)}</span><span>${formatBRL(Number(prod.preco) * qty)}</span></div>`)
      .join("");
    $("#checkoutSummary").innerHTML = `
      ${lines}
      ${t.discount > 0 ? `<div class="total-row discount-row"><span>Cupom (${escapeHtml(appliedCoupon)})</span><span>- ${formatBRL(t.discount)}</span></div>` : ""}
      <div class="total-row"><span>Frete</span><span>${t.shipping === 0 ? "Cortesia" : formatBRL(t.shipping)}</span></div>
      <div class="total-row grand-total"><span>Total</span><span>${formatBRL(t.total)}</span></div>
    `;
    openModal("checkoutModal");
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    const errBox = $("#checkoutError");
    errBox.hidden = true;

    const t = getCartTotals();
    if (t.validItems.length === 0) return;

    const fd = new FormData(e.target);
    const customer = {
      nome: String(fd.get("nome") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      telefone: String(fd.get("telefone") || "").trim(),
      cep: String(fd.get("cep") || "").trim(),
      endereco: String(fd.get("endereco") || "").trim()
    };

    // Envia APENAS { id, qty }. Nenhum preço sai do navegador!
    const payload = {
      items: t.validItems.map(({ prod, qty }) => ({ id: prod.id, qty })),
      coupon: appliedCoupon || "",
      customer
    };

    const btn = $("#submitCheckoutBtn");
    btn.disabled = true;
    btn.textContent = "Preparando pagamento...";

    try {
      const resp = await fetch("/api/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await resp.json().catch(() => ({}));
      const checkoutUrl = safeHttpsUrl(data.url);

      if (resp.ok && checkoutUrl) {
        const officialTotal = (Number(data.total_cents) || 0) / 100;
        $("#orderStatusIcon").textContent = "♛";
        $("#orderStatusBadge").textContent = "Aguardando pagamento";
        $("#orderStatusTitle").textContent = "Link seguro pronto";
        $("#orderCode").textContent = String(data.order_nsu || "");
        $("#orderResultBox").innerHTML = `
          <div><strong>Valor do pedido:</strong> ${formatBRL(officialTotal)}</div>
          <div style="margin-top:6px;color:#7E6268;">Conclua o pagamento (Pix ou cartão) na página segura da InfinitePay. Assim que for aprovado, seu pedido será confirmado.</div>
        `;
        $("#orderResultNote").textContent = `${customer.nome}, clique abaixo para abrir o pagamento.`;
        $("#infinitePayBtn").href = checkoutUrl;
        $("#infinitePayBtn").hidden = false;
        $("#checkoutForm").hidden = true;
        $("#orderResult").hidden = false;

        cart = [];
        appliedCoupon = null;
        saveCart();
        renderCart();
        return;
      }

      throw new Error(data.error || "Não foi possível iniciar o pagamento agora.");
    } catch (err) {
      $("#orderStatusIcon").textContent = "⏳";
      $("#orderStatusBadge").textContent = "Pagamento indisponível";
      $("#orderStatusTitle").textContent = "Não foi possível abrir o checkout";
      $("#orderCode").textContent = "AGUARDANDO";
      $("#orderResultBox").innerHTML = `<p style="margin:0;">${escapeHtml(err.message)}</p>`;
      $("#orderResultNote").textContent = "Nenhum valor foi cobrado. Tente novamente em instantes.";
      $("#infinitePayBtn").hidden = true;
      $("#checkoutForm").hidden = true;
      $("#orderResult").hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Pagar com InfinitePay";
    }
  }

  // ---------- Verificação real ao retornar da InfinitePay ----------
  async function checkPaymentReturn() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("pagamento") !== "retorno") return;

    const orderNsu = params.get("order_nsu") || "";
    const transactionNsu = params.get("transaction_nsu") || "";
    const slug = params.get("slug") || "";

    const wrap = $("#paymentReturnWrap");
    const banner = $("#paymentReturnBanner");
    wrap.hidden = false;
    banner.className = "payment-return-banner is-pending";
    $("#returnTitle").textContent = "Verificando pagamento...";
    $("#returnDesc").textContent = "Consultando diretamente a confirmação da InfinitePay.";

    if (!orderNsu || !transactionNsu || !slug) {
      $("#returnTitle").textContent = "Aguardando confirmação";
      $("#returnDesc").textContent = "Se você acabou de pagar, aguarde alguns instantes pela confirmação do banco.";
      return;
    }

    try {
      const resp = await fetch("/api/payment-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_nsu: orderNsu, transaction_nsu: transactionNsu, slug })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.paid === true) {
        banner.className = "payment-return-banner is-paid";
        $("#returnTitle").textContent = `Pagamento confirmado! (${orderNsu})`;
        $("#returnDesc").textContent = "Obrigada por escolher a Maison Rosalie! Seu pedido foi aprovado.";
      } else {
        $("#returnTitle").textContent = `Pagamento ainda pendente (${orderNsu})`;
        $("#returnDesc").textContent = "O pedido ainda não consta como pago na InfinitePay.";
      }
    } catch (_) {
      $("#returnTitle").textContent = "Não foi possível verificar agora";
      $("#returnDesc").textContent = "Tente recarregar a página em alguns instantes.";
    }
  }

  function renderAll() {
    renderBrandConfig();
    renderHeroFeatured();
    renderCatalog();
    renderCart();
  }

  function bindEvents() {
    $("#openCartBtn").addEventListener("click", openCart);
    $("#closeCartBtn").addEventListener("click", closeCart);
    $("#backdrop").addEventListener("click", closeAllOverlays);
    $("#dismissReturnBtn").addEventListener("click", () => {
      $("#paymentReturnWrap").hidden = true;
    });

    $$("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllOverlays();
    });

    $("#filterBar").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-pill");
      if (!btn) return;
      currentCategory = btn.dataset.category;
      $$(".filter-pill").forEach((p) => {
        const active = p === btn;
        p.classList.toggle("active", active);
        p.setAttribute("aria-selected", String(active));
      });
      renderCatalog();
    });

    $("#searchInput").addEventListener("input", (e) => {
      currentSearch = e.target.value;
      renderCatalog();
    });

    $("#sortSelect").addEventListener("change", (e) => {
      currentSort = e.target.value;
      renderCatalog();
    });

    $("#clearFiltersBtn").addEventListener("click", () => {
      currentCategory = "Todos";
      currentSearch = "";
      $("#searchInput").value = "";
      $$(".filter-pill").forEach((p) => p.classList.toggle("active", p.dataset.category === "Todos"));
      renderCatalog();
    });

    $$(".family-card").forEach((card) => {
      card.addEventListener("click", () => {
        const fam = card.dataset.family;
        currentCategory = fam;
        $$(".filter-pill").forEach((p) => p.classList.toggle("active", p.dataset.category === fam));
        renderCatalog();
        $("#colecao").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    document.addEventListener("click", (e) => {
      const addBtn = e.target.closest("[data-add]");
      if (addBtn) return addToCart(addBtn.dataset.add, 1);

      const detailEl = e.target.closest("[data-detail]");
      if (detailEl) return openDetailModal(detailEl.dataset.detail);
    });

    $("#cartItems").addEventListener("click", (e) => {
      const minus = e.target.closest("[data-qty-minus]");
      if (minus) return updateCartQty(minus.dataset.qtyMinus, -1);
      const plus = e.target.closest("[data-qty-plus]");
      if (plus) return updateCartQty(plus.dataset.qtyPlus, 1);
      const rem = e.target.closest("[data-remove]");
      if (rem) return removeFromCart(rem.dataset.remove);
    });

    $("#couponForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const raw = $("#couponInput").value.trim().toUpperCase();
      const fb = $("#couponFeedback");
      const active = String(config.cupomCodigo || "").trim().toUpperCase();
      if (!raw) {
        appliedCoupon = null;
        fb.textContent = "";
        return renderCart();
      }
      if (active && raw === active && config.cupomDesconto > 0) {
        appliedCoupon = active;
        fb.textContent = `Cupom ${active} aplicado (${config.cupomDesconto}% off)!`;
        fb.className = "coupon-feedback ok";
      } else {
        appliedCoupon = null;
        fb.textContent = active ? `Cupom inválido. Tente ${active}.` : "Nenhum cupom ativo.";
        fb.className = "coupon-feedback err";
      }
      renderCart();
    });

    $("#openCheckoutBtn").addEventListener("click", openCheckout);
    $("#checkoutForm").addEventListener("submit", handleCheckoutSubmit);
  }

  renderAll();
  bindEvents();
  checkPaymentReturn();
})();
