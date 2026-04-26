const AUTH_REDIRECT = "__auth_redirect__";
const THEME_KEY = "fd_v2_theme";

function readStoredTheme() {
  const s = localStorage.getItem(THEME_KEY);
  if (s === "dark" || s === "light") return s;
  return "light";
}

function applyTheme(theme) {
  const t = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem(THEME_KEY, t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "dark" ? "#0f172a" : "#faf8f5");
  const btn = document.getElementById("themeToggle");
  if (btn) {
    btn.textContent = t === "dark" ? "☀️" : "🌙";
    btn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(cur === "dark" ? "light" : "dark");
}

function notifyRequestError(err) {
  if (!err?.message || err.message === AUTH_REDIRECT) return;
  setAlert(err.message, "error");
}

const state = {
  token: localStorage.getItem("fd_token"),
  user: null,
  menu: [],
  orders: [],
  adminOrders: [],
  cart: [],
  tab: "home",
  loading: 0,
  modalItemId: null,
};

/** Mirrors backend OrderService.ALLOWED_TRANSITIONS for quick actions. */
const ORDER_NEXT_STATUSES = {
  NEW: ["PAID", "CANCELLED"],
  PAID: ["COOKING", "CANCELLED"],
  COOKING: ["DELIVERING", "CANCELLED"],
  DELIVERING: ["DONE", "CANCELLED"],
  DONE: [],
  CANCELLED: [],
};

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPaymentStatus(status) {
  if (status === "SUCCESS") return "completed successfully";
  if (status === "FAILED") return "declined — try another card or contact your bank";
  return String(status).toLowerCase();
}

/** FastAPI may return `detail` as a string, object, or list of validation errors. */
function formatApiDetail(detail) {
  if (detail == null) return null;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((entry) => {
        if (entry && typeof entry === "object" && "msg" in entry) return String(entry.msg);
        try {
          return JSON.stringify(entry);
        } catch {
          return String(entry);
        }
      })
      .join(" · ");
  }
  if (typeof detail === "object") {
    if ("msg" in detail && detail.msg) return String(detail.msg);
    if ("message" in detail && detail.message) return String(detail.message);
    try {
      return JSON.stringify(detail);
    } catch {
      return "Request error";
    }
  }
  return String(detail);
}

const imageByCategory = {
  pizza: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80",
  salad: "https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=1200&q=80",
  soup: "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80",
  dessert: "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=1200&q=80",
  drink: "https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=1200&q=80",
  default: "https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1200&q=80",
};

function itemImageUrl(item) {
  if (item.image_url) return item.image_url;
  const key = (item.category || "").toLowerCase();
  return imageByCategory[key] || imageByCategory.default;
}

async function uploadMenuImageMultipart(file) {
  startLoading();
  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const tryUrls = ["/api/menu/upload-image", "/api/menu/images"];
  try {
    let lastMessage = "Upload failed";
    for (const url of tryUrls) {
      const fd = new FormData();
      fd.append("file", file);
      const response = await fetch(url, { method: "POST", headers, body: fd });
      if (response.ok) {
        const data = await response.json();
        return data.url;
      }
      let message = `Upload failed (${response.status})`;
      try {
        const body = await response.json();
        message = formatApiDetail(body.detail) || message;
      } catch (error) {
        void error;
      }
      if (response.status !== 405) {
        throw new Error(message);
      }
      lastMessage = message;
    }
    throw new Error(lastMessage);
  } finally {
    stopLoading();
  }
}

function resetCreateMenuPhotoUI() {
  const prev = document.getElementById("createMenuPhotoPreview");
  if (prev) {
    prev.innerHTML = "";
    prev.classList.add("hidden");
  }
  const hid = document.getElementById("createMenuImageUrl");
  if (hid) hid.value = "";
  const fi = document.getElementById("createMenuPhoto");
  if (fi) fi.value = "";
}

/** Deterministic “marketing” fields from stable ids (no extra API). */
function itemExtras(item) {
  const seed = Number(item.id) * 7919 + String(item.name || "").length * 97;
  const discountPct = seed % 17 >= 9 ? (seed % 9) + 6 : 0;
  const rating = 4 + ((seed % 11) + 1) / 10;
  const prepMin = 12 + (seed % 22);
  const chefPick = seed % 7 === 0;
  return { discountPct, rating, prepMin, chefPick };
}

function badgeSpansHTML(item) {
  const { discountPct, rating, chefPick } = itemExtras(item);
  const parts = [`<span class="badge rating">${rating.toFixed(1)} ★</span>`];
  if (discountPct > 0) parts.push(`<span class="badge discount">−${discountPct}%</span>`);
  if (chefPick) parts.push(`<span class="badge chef">Chef pick</span>`);
  return parts.join("");
}

function badgesHTML(item) {
  return `<div class="food-thumb-badges">${badgeSpansHTML(item)}</div>`;
}

function setAlert(message, type = "success") {
  const host = document.getElementById("alerts");
  const node = document.createElement("div");
  node.className = `alert ${type}`;
  node.textContent = message;
  host.appendChild(node);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => node.classList.add("alert--in"));
  });
  setTimeout(() => {
    node.classList.remove("alert--in");
    setTimeout(() => node.remove(), 320);
  }, 3200);
}

function startLoading() {
  state.loading += 1;
  document.getElementById("globalLoader").classList.remove("hidden");
}
function stopLoading() {
  state.loading = Math.max(0, state.loading - 1);
  if (!state.loading) document.getElementById("globalLoader").classList.add("hidden");
}

async function api(path, options = {}) {
  startLoading();
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  try {
    const response = await fetch(`/api${path}`, { ...options, headers });
    if (!response.ok) {
      if (response.status === 401) {
        localStorage.removeItem("fd_token");
        window.location.href = "/auth?next=%2Fapp-v2";
        throw new Error(AUTH_REDIRECT);
      }
      let message = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        message = formatApiDetail(body.detail) || message;
      } catch (error) {
        void error;
      }
      throw new Error(message);
    }
    if (response.status === 204) return null;
    return response.json();
  } finally {
    stopLoading();
  }
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === tab));
  const home = document.getElementById("homeTab");
  if (home) home.classList.toggle("active", tab === "home");
  document.getElementById("catalogTab").classList.toggle("active", tab === "catalog");
  document.getElementById("checkoutTab").classList.toggle("active", tab === "checkout");
  document.getElementById("ordersTab").classList.toggle("active", tab === "orders");
  document.getElementById("adminTab").classList.toggle("active", tab === "admin");
}

function setProfileDialogOpen(open) {
  const dlg = document.getElementById("profileDialog");
  const btn = document.getElementById("profileOpenBtn");
  if (!dlg || !btn) return;
  if (open) {
    dlg.showModal();
    btn.setAttribute("aria-expanded", "true");
  } else {
    dlg.close();
    btn.setAttribute("aria-expanded", "false");
  }
}

function toMoney(value) {
  return Number(value).toFixed(2);
}

function menuItemName(menuItemId) {
  const found = state.menu.find((x) => x.id === menuItemId);
  return found ? found.name : `Dish #${menuItemId}`;
}

function orderItemsSummary(order) {
  return order.items
    .map((x) => `${escapeHtml(menuItemName(x.menu_item_id))} ×${x.quantity}`)
    .join(", ");
}

function getFilteredMenu() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const category = document.getElementById("categorySelect").value;
  return state.menu.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (!search) return true;
    const name = (item.name || "").toLowerCase();
    const desc = (item.description || "").toLowerCase();
    return name.includes(search) || desc.includes(search);
  });
}

/** Only unpaid orders accept a new card payment from the customer UI. */
function orderAllowsCustomerPayment(order) {
  return order.status === "NEW";
}

function orderCustomerStatusNote(order) {
  if (state.user?.role !== "customer") return "";
  if (order.status === "NEW") return "";
  if (order.status === "PAID") {
    return `<p class="pay-closed muted">Payment received — the kitchen is preparing your order.</p>`;
  }
  if (order.status === "CANCELLED") {
    return `<p class="pay-closed muted">This order was cancelled.</p>`;
  }
  if (order.status === "DONE") {
    return `<p class="pay-closed muted">Delivered. Thank you for ordering with NovaBite.</p>`;
  }
  return `<p class="pay-closed muted">Payment is complete — watch this card for status updates.</p>`;
}

function rebuildCategorySelect() {
  const sel = document.getElementById("categorySelect");
  const previous = sel.value;
  sel.replaceChildren();
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = "All categories";
  sel.appendChild(optAll);
  const categories = [...new Set(state.menu.map((x) => x.category))].sort((a, b) => a.localeCompare(b));
  categories.forEach((cat) => {
    const o = document.createElement("option");
    o.value = cat;
    o.textContent = cat;
    sel.appendChild(o);
  });
  if ([...sel.options].some((o) => o.value === previous)) sel.value = previous;
}

function initialsFromName(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderAccountPanel() {
  const u = state.user;
  if (!u) return;
  const init = initialsFromName(u.full_name);
  document.getElementById("acctFullName").textContent = u.full_name;
  document.getElementById("acctEmail").textContent = u.email;
  document.getElementById("acctUserId").textContent = String(u.id);
  document.getElementById("acctRoleLabel").textContent =
    u.role === "admin" ? "Staff — menu & dispatch" : "Customer — order & pay";
  const navAv = document.getElementById("acctInitialsNav");
  if (navAv) navAv.textContent = init;
  const dlgAv = document.getElementById("acctInitialsDialog");
  if (dlgAv) dlgAv.textContent = init;
  const phoneEl = document.getElementById("profilePhone");
  const addrEl = document.getElementById("profileAddress");
  if (phoneEl) phoneEl.value = u.phone || "";
  if (addrEl) addrEl.value = u.delivery_address || "";
}

function menuCard(item) {
  const image = itemImageUrl(item);
  const extras = itemExtras(item);
  const desc = item.description || "";
  const snippet = desc.length > 90 ? `${desc.slice(0, 90)}…` : desc;
  const addButton =
    state.user?.role === "customer" && item.is_available
      ? `<button type="button" class="btn btn--primary btn--sm" data-add="${item.id}">Add</button>`
      : `<button type="button" class="btn btn--ghost btn--sm" disabled>${item.is_available ? "Available" : "Unavailable"}</button>`;
  return `
    <article class="food-card">
      <div class="food-thumb">
        <img src="${image}" alt="${escapeHtml(item.name)}" loading="lazy" />
        ${badgesHTML(item)}
      </div>
      <div class="food-body">
        <strong>${escapeHtml(item.name)}</strong>
        <div class="muted">${escapeHtml(snippet)}</div>
        <div class="food-meta">
          <span>${escapeHtml(item.category)}</span>
          <span>$${toMoney(item.price)}</span>
        </div>
        <div class="food-meta"><span>Est. ${extras.prepMin} min</span><span></span></div>
        <div class="food-actions">
          <button type="button" class="btn btn--ghost btn--sm" data-details="${item.id}">Details</button>
          ${addButton}
        </div>
      </div>
    </article>
  `;
}

function renderMenu() {
  const grid = document.getElementById("menuGrid");
  const list = getFilteredMenu();
  grid.innerHTML =
    list.map(menuCard).join("") ||
    `<div class="order-card">No dishes match your search. Try another keyword or category.</div>`;
}

function renderCart() {
  const host = document.getElementById("cartList");
  const total = state.cart.reduce((acc, line) => acc + Number(line.price) * line.quantity, 0);
  document.getElementById("cartTotal").textContent = toMoney(total);
  if (!state.cart.length) {
    host.innerHTML = `<div class="order-card">Your cart is empty. Add dishes from the menu to get started.</div>`;
    return;
  }
  host.innerHTML = state.cart
    .map(
      (line) => `
      <div class="cart-line">
        <div><strong>${escapeHtml(line.name)}</strong><div class="food-meta">$${toMoney(line.price)} each</div></div>
        <input type="number" min="1" value="${line.quantity}" data-qty="${line.id}" />
        <button type="button" class="btn btn--ghost btn--sm" data-remove="${line.id}">Remove</button>
      </div>
    `,
    )
    .join("");
}

function orderCard(order, opts = {}) {
  const items = orderItemsSummary(order);
  const canPay = orderAllowsCustomerPayment(order);
  const payButton =
    state.user?.role === "customer" && canPay
      ? `<button type="button" class="btn btn--primary btn--sm" data-pay-order="${order.id}">Pay now</button>`
      : "";
  const adminOps = Boolean(opts.adminOps);
  const next = ORDER_NEXT_STATUSES[order.status] || [];
  const quickRow =
    adminOps && next.length > 0
      ? `<div class="order-quick-status" role="group" aria-label="Next status for order ${order.id}">
          ${next
            .map(
              (st) =>
                `<button type="button" class="btn btn--ghost btn--sm order-quick-status__btn" data-patch-status="${order.id}" data-status-to="${st}">${st}</button>`,
            )
            .join("")}
        </div>`
      : "";
  const cName = order.customer_full_name;
  const cEmail = order.customer_email;
  const cPhone = order.customer_phone;
  const cAddr = order.customer_delivery_address;
  const adminMeta = adminOps
    ? `<div class="admin-order-meta">
        <div class="admin-order-customer">
          <strong>${escapeHtml(cName || "Customer")}</strong>
          <span class="muted">${escapeHtml(cEmail || "—")}</span>
          ${cPhone ? `<div class="admin-order-contact"><span class="muted">Phone</span> ${escapeHtml(cPhone)}</div>` : ""}
          ${cAddr ? `<div class="admin-order-contact"><span class="muted">Address</span> ${escapeHtml(cAddr)}</div>` : `<div class="admin-order-contact muted">No delivery address on file — ask the customer to save contact in NovaBite v2 profile.</div>`}
        </div>
        <span class="chip chip--soft">Account #${order.user_id}</span>
      </div>`
    : "";
  return `
    <article class="order-card${adminOps ? " order-card--admin" : ""}">
      <div class="panel-head">
        <strong>Order #${order.id}</strong>
        <span class="chip ${order.status}">${order.status}</span>
      </div>
      ${adminMeta}
      <div class="order-items-line">${items}</div>
      <div class="food-meta order-total-row"><span class="muted">Total</span><span class="order-total-amount">$${toMoney(order.total_amount)}</span></div>
      ${quickRow}
      ${payButton}
      ${orderCustomerStatusNote(order)}
    </article>
  `;
}

function renderOrders() {
  document.getElementById("ordersList").innerHTML =
    state.orders.map(orderCard).join("") ||
    `<div class="order-card">You have no orders yet. Place one from your cart.</div>`;
}

function renderAdminOrders() {
  document.getElementById("adminOrdersList").innerHTML =
    state.adminOrders.map((o) => orderCard(o, { adminOps: true })).join("") ||
    `<div class="order-card">No customer orders at the moment.</div>`;
}

function renderAdminMenu() {
  const host = document.getElementById("adminMenuList");
  if (!host) return;
  if (state.user?.role !== "admin") {
    host.innerHTML = "";
    return;
  }
  host.innerHTML = state.menu
    .map((item) => {
      const thumb = item.image_url
        ? `<span class="admin-menu-thumb"><img src="${item.image_url}" alt="" width="44" height="44" loading="lazy" /></span>`
        : `<span class="admin-menu-thumb admin-menu-thumb--empty" aria-hidden="true">◆</span>`;
      return `
    <div class="admin-menu-row" data-row="${item.id}">
      ${thumb}
      <div class="admin-menu-row__text">
        <strong>${escapeHtml(item.name)}</strong>
        <div class="row-meta">${escapeHtml(item.category)} · $${toMoney(item.price)} · ${item.is_available ? "On menu" : "Hidden"}</div>
      </div>
      <button type="button" class="btn btn--ghost btn--sm" data-edit-menu="${item.id}">Edit</button>
      <button type="button" class="btn btn--ghost btn--sm" data-delete-menu="${item.id}">Delete</button>
    </div>`;
    })
    .join("");
}

function openItemModal(itemId) {
  const item = state.menu.find((x) => x.id === itemId);
  if (!item) return;
  state.modalItemId = itemId;
  const dlg = document.getElementById("itemModal");
  const { prepMin } = itemExtras(item);
  document.getElementById("modalImage").src = itemImageUrl(item);
  document.getElementById("modalImage").alt = item.name;
  document.getElementById("modalBadges").innerHTML = badgeSpansHTML(item);
  document.getElementById("modalTitle").textContent = item.name;
  document.getElementById("modalDescription").textContent = item.description || "";
  document.getElementById("modalCategory").textContent = item.category;
  document.getElementById("modalPrice").textContent = `$${toMoney(item.price)}`;
  document.getElementById("modalPrep").textContent = `Est. ${prepMin} min · ${item.is_available ? "Available to order" : "Currently unavailable"}`;
  dlg.showModal();
}

function closeItemModal() {
  document.getElementById("itemModal").close();
  state.modalItemId = null;
}

function openEditMenuModal(itemId) {
  const item = state.menu.find((x) => x.id === itemId);
  if (!item) return;
  const form = document.getElementById("editMenuForm");
  form.elements.menu_item_id.value = String(item.id);
  form.elements.name.value = item.name;
  form.elements.description.value = item.description || "";
  form.elements.category.value = item.category;
  form.elements.price.value = String(item.price);
  form.elements.is_available.value = item.is_available ? "true" : "false";
  const fi = document.getElementById("editMenuPhoto");
  if (fi) fi.value = "";
  const hid = document.getElementById("editMenuImageUrl");
  if (hid) hid.value = "";
  const prev = document.getElementById("editMenuPhotoPreview");
  if (prev) {
    if (item.image_url) {
      prev.innerHTML = `<img class="photo-preview__img" src="${item.image_url}" alt="Current dish photo" width="160" height="120" loading="lazy" />`;
    } else {
      prev.innerHTML = `<p class="muted photo-preview__empty">No photo yet — choose a file to add one.</p>`;
    }
    prev.classList.remove("hidden");
  }
  document.getElementById("editMenuModal").showModal();
}

function closeEditMenuModal() {
  document.getElementById("editMenuModal").close();
  const fi = document.getElementById("editMenuPhoto");
  if (fi) fi.value = "";
  const hid = document.getElementById("editMenuImageUrl");
  if (hid) hid.value = "";
}

function addToCart(itemId) {
  const item = state.menu.find((x) => x.id === itemId);
  if (!item) return;
  const line = state.cart.find((x) => x.id === itemId);
  if (line) line.quantity += 1;
  else state.cart.push({ id: item.id, name: item.name, price: item.price, quantity: 1 });
  renderCart();
}

async function loadData() {
  state.user = await api("/users/me");
  state.menu = await api("/menu");
  state.orders = await api("/orders");
  if (state.user.role === "admin") state.adminOrders = await api("/orders/all");
  else state.adminOrders = [];
  document.querySelectorAll(".admin-only").forEach((x) => x.classList.toggle("hidden", state.user.role !== "admin"));
  document.querySelectorAll(".tab--customer-only").forEach((x) => x.classList.toggle("hidden", state.user.role === "admin"));
  rebuildCategorySelect();
  renderAccountPanel();
  renderMenu();
  renderCart();
  renderOrders();
  renderAdminOrders();
  renderAdminMenu();
  if (state.user.role === "admin" && state.tab === "orders") {
    switchTab("home");
  }
  if (state.user.role === "customer" && state.tab === "admin") {
    switchTab("home");
  }
}

async function placeOrder() {
  if (!state.cart.length) return setAlert("Your cart is empty.", "error");
  const payload = { items: state.cart.map((x) => ({ menu_item_id: x.id, quantity: x.quantity })) };
  await api("/orders", { method: "POST", body: JSON.stringify(payload) });
  state.cart = [];
  setAlert("Thank you — your order was received.");
  await loadData();
  switchTab("orders");
}

async function saveProfileContact() {
  const phone = document.getElementById("profilePhone")?.value ?? "";
  const delivery_address = document.getElementById("profileAddress")?.value ?? "";
  const body = JSON.stringify({ phone, delivery_address });
  let updated;
  try {
    updated = await api("/users/me", { method: "PUT", body });
  } catch (err) {
    const msg = err?.message || "";
    if (String(msg).includes("405") || /not allowed/i.test(String(msg))) {
      updated = await api("/users/me", { method: "PATCH", body });
    } else {
      throw err;
    }
  }
  state.user = updated;
  setAlert("Contact details saved.");
  renderAccountPanel();
  setProfileDialogOpen(false);
}

async function payOrder(orderId) {
  const key = `nb_client_${orderId}_${Date.now()}`;
  const result = await api("/payments", {
    method: "POST",
    body: JSON.stringify({ order_id: Number(orderId), idempotency_key: key, should_fail: false }),
  });
  setAlert(`Payment ${formatPaymentStatus(result.status)}`);
  await loadData();
}

async function submitCreateMenu(event) {
  event.preventDefault();
  const form = event.target;
  const file = document.getElementById("createMenuPhoto")?.files?.[0];
  const hiddenUrl = (document.getElementById("createMenuImageUrl")?.value || "").trim();
  if (file && file.size > 2 * 1024 * 1024) {
    setAlert("Image must be 2 MB or smaller.", "error");
    return;
  }
  let imageUrl = hiddenUrl || null;
  if (file && !imageUrl) {
    try {
      imageUrl = await uploadMenuImageMultipart(file);
    } catch (err) {
      notifyRequestError(err);
      return;
    }
  }
  const payload = {
    name: form.name.value.trim(),
    category: form.category.value.trim(),
    description: form.description.value.trim(),
    price: Number(form.price.value),
    is_available: form.is_available.value === "true",
  };
  if (imageUrl) payload.image_url = imageUrl;
  await api("/menu", { method: "POST", body: JSON.stringify(payload) });
  setAlert("New dish added to the menu.");
  form.reset();
  resetCreateMenuPhotoUI();
  await loadData();
}

async function submitEditMenu(event) {
  event.preventDefault();
  const form = event.target;
  const id = Number(form.elements.menu_item_id.value);
  const file = document.getElementById("editMenuPhoto")?.files?.[0];
  const hiddenUrl = (document.getElementById("editMenuImageUrl")?.value || "").trim();
  if (file && file.size > 2 * 1024 * 1024) {
    setAlert("Image must be 2 MB or smaller.", "error");
    return;
  }
  let newImageUrl = hiddenUrl || null;
  if (file && !newImageUrl) {
    try {
      newImageUrl = await uploadMenuImageMultipart(file);
    } catch (err) {
      notifyRequestError(err);
      return;
    }
  }
  const payload = {
    name: form.name.value.trim(),
    description: form.description.value.trim(),
    category: form.category.value.trim(),
    price: Number(form.price.value),
    is_available: form.is_available.value === "true",
  };
  if (newImageUrl) payload.image_url = newImageUrl;
  await api(`/menu/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
  setAlert("Menu dish updated.");
  closeEditMenuModal();
  await loadData();
}

async function patchOrderStatus(orderId, statusTo) {
  await api(`/orders/${orderId}/status/${statusTo}`, { method: "PATCH" });
  setAlert(`Order #${orderId} is now ${statusTo}.`);
  await loadData();
}

async function submitAdminStatus(event) {
  event.preventDefault();
  const form = event.target;
  const orderId = form.order_id.value;
  const statusTo = form.status_to.value;
  await patchOrderStatus(orderId, statusTo);
}

async function deleteMenuItem(itemId) {
  if (!confirm("Remove this dish from the menu? This cannot be undone.")) return;
  await api(`/menu/${itemId}`, { method: "DELETE" });
  setAlert("Dish removed from the menu.");
  await loadData();
}

function wireUI() {
  document.querySelectorAll(".tab").forEach((x) => x.addEventListener("click", () => switchTab(x.dataset.tab)));
  document.querySelectorAll("[data-tab-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-tab-jump");
      if (!tab) return;
      switchTab(tab);
      const scrollT = btn.getAttribute("data-scroll-target");
      if (scrollT) {
        document.querySelector(scrollT)?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        document.getElementById(`${tab}Tab`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });
  document.getElementById("profileOpenBtn")?.addEventListener("click", () => setProfileDialogOpen(true));
  document.getElementById("profileCloseBtn")?.addEventListener("click", () => setProfileDialogOpen(false));
  document.getElementById("profileDialog")?.addEventListener("click", (event) => {
    if (event.target.id === "profileDialog") setProfileDialogOpen(false);
  });
  document.getElementById("profileSaveBtn")?.addEventListener("click", () => saveProfileContact().catch(notifyRequestError));
  document.getElementById("themeToggle")?.addEventListener("click", () => toggleTheme());
  document.getElementById("searchInput").addEventListener("input", renderMenu);
  document.getElementById("categorySelect").addEventListener("change", renderMenu);
  document.getElementById("refreshMenuBtn").addEventListener("click", () =>
    loadData().catch(notifyRequestError),
  );
  document.getElementById("refreshOrdersBtn").addEventListener("click", () =>
    loadData().catch(notifyRequestError),
  );
  document.getElementById("refreshAdminBtn").addEventListener("click", () =>
    loadData().catch(notifyRequestError),
  );
  const refreshAdminMenuBtn = document.getElementById("refreshAdminMenuBtn");
  if (refreshAdminMenuBtn) refreshAdminMenuBtn.addEventListener("click", () => loadData().catch(notifyRequestError));
  document.getElementById("placeOrderBtn").addEventListener("click", () => placeOrder().catch(notifyRequestError));
  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("fd_token");
    window.location.href = "/auth?next=%2Fapp-v2";
  });

  const createMenuForm = document.getElementById("createMenuForm");
  if (createMenuForm) createMenuForm.addEventListener("submit", (e) => submitCreateMenu(e).catch(notifyRequestError));

  const adminStatusForm = document.getElementById("adminStatusForm");
  if (adminStatusForm) adminStatusForm.addEventListener("submit", (e) => submitAdminStatus(e).catch(notifyRequestError));

  const editMenuForm = document.getElementById("editMenuForm");
  if (editMenuForm) editMenuForm.addEventListener("submit", (e) => submitEditMenu(e).catch(notifyRequestError));

  document.getElementById("createMenuPhoto")?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    const hid = document.getElementById("createMenuImageUrl");
    const prev = document.getElementById("createMenuPhotoPreview");
    if (!f) {
      if (hid) hid.value = "";
      if (prev) {
        prev.innerHTML = "";
        prev.classList.add("hidden");
      }
      return;
    }
    if (f.size > 2 * 1024 * 1024) {
      setAlert("Image must be 2 MB or smaller.", "error");
      e.target.value = "";
      return;
    }
    try {
      const url = await uploadMenuImageMultipart(f);
      if (hid) hid.value = url;
      if (prev) {
        prev.classList.remove("hidden");
        prev.innerHTML = `<img class="photo-preview__img" src="${url}" alt="" />`;
      }
    } catch (err) {
      e.target.value = "";
      notifyRequestError(err);
    }
  });

  document.getElementById("editMenuPhoto")?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    const hid = document.getElementById("editMenuImageUrl");
    const prev = document.getElementById("editMenuPhotoPreview");
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      setAlert("Image must be 2 MB or smaller.", "error");
      e.target.value = "";
      return;
    }
    try {
      const url = await uploadMenuImageMultipart(f);
      if (hid) hid.value = url;
      if (prev) {
        prev.classList.remove("hidden");
        prev.innerHTML = `<img class="photo-preview__img" src="${url}" alt="" />`;
      }
    } catch (err) {
      e.target.value = "";
      notifyRequestError(err);
    }
  });

  document.getElementById("closeItemModalBtn").addEventListener("click", closeItemModal);
  document.getElementById("modalAddBtn").addEventListener("click", () => {
    if (state.modalItemId != null) {
      addToCart(state.modalItemId);
      setAlert("Added to your cart.");
    }
  });
  document.getElementById("itemModal").addEventListener("click", (event) => {
    if (event.target.id === "itemModal") closeItemModal();
  });

  document.getElementById("cancelEditMenuBtn").addEventListener("click", closeEditMenuModal);
  document.getElementById("editMenuModal").addEventListener("click", (event) => {
    if (event.target.id === "editMenuModal") closeEditMenuModal();
  });

  document.getElementById("menuGrid").addEventListener("click", (event) => {
    const addId = event.target.getAttribute("data-add");
    if (addId) addToCart(Number(addId));
    const detailsId = event.target.getAttribute("data-details");
    if (detailsId) openItemModal(Number(detailsId));
  });
  document.getElementById("cartList").addEventListener("click", (event) => {
    const removeId = event.target.getAttribute("data-remove");
    if (!removeId) return;
    state.cart = state.cart.filter((x) => x.id !== Number(removeId));
    renderCart();
  });
  document.getElementById("cartList").addEventListener("input", (event) => {
    const qty = event.target.getAttribute("data-qty");
    if (!qty) return;
    const line = state.cart.find((x) => x.id === Number(qty));
    if (!line) return;
    line.quantity = Math.max(1, Number(event.target.value || 1));
    renderCart();
  });
  document.getElementById("ordersList").addEventListener("click", (event) => {
    const orderId = event.target.getAttribute("data-pay-order");
    if (orderId) payOrder(orderId).catch(notifyRequestError);
  });
  document.getElementById("adminOrdersList").addEventListener("click", (event) => {
    const orderId = event.target.getAttribute("data-pay-order");
    if (orderId) payOrder(orderId).catch(notifyRequestError);
    const patchId = event.target.getAttribute("data-patch-status");
    const statusTo = event.target.getAttribute("data-status-to");
    if (patchId && statusTo) {
      patchOrderStatus(Number(patchId), statusTo).catch(notifyRequestError);
    }
  });

  const adminMenuList = document.getElementById("adminMenuList");
  if (adminMenuList) {
    adminMenuList.addEventListener("click", (event) => {
      const editId = event.target.getAttribute("data-edit-menu");
      if (editId) openEditMenuModal(Number(editId));
      const delId = event.target.getAttribute("data-delete-menu");
      if (delId) deleteMenuItem(Number(delId)).catch(notifyRequestError);
    });
  }
}

async function init() {
  if (!state.token) {
    window.location.href = "/auth?next=%2Fapp-v2";
    return;
  }
  applyTheme(readStoredTheme());
  wireUI();
  try {
    await loadData();
  } catch (error) {
    if (error.message !== AUTH_REDIRECT) setAlert(error.message, "error");
  }
}

init();
