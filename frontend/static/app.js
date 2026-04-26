const AUTH_REDIRECT = "__auth_redirect__";

const state = {
  token: localStorage.getItem("fd_token"),
  user: null,
  menu: [],
  orders: [],
  adminOrders: [],
  cart: [],
  ordersPage: 1,
  adminOrdersPage: 1,
  pageSize: 5,
  loadingMenu: false,
  loadingOrders: false,
  loadingAdminOrders: false,
  currentView: "dashboard",
};
let pendingRequests = 0;

function notifyRequestError(err) {
  if (!err?.message || err.message === AUTH_REDIRECT) return;
  setAlert(err.message, "error");
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** FastAPI `detail` may be a string, object, or list of validation errors. */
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

function formatPaymentStatusLabel(status) {
  if (status === "SUCCESS") return "completed successfully";
  if (status === "FAILED") return "declined";
  return String(status);
}

const titles = {
  dashboard: ["Dashboard", "Operational hub for catalog, orders, payments, and admin tools."],
  menu: ["Menu", "Browse the catalog; customers add to cart, admins edit items."],
  orders: ["Orders", "Build a cart, place orders, and track statuses."],
  payment: ["Payment", "Process a card payment with a unique idempotency key per attempt."],
  admin: ["Admin", "View all customer orders and advance statuses on the kitchen workflow."],
};

function setAlert(message, type = "success") {
  const alerts = document.getElementById("alerts");
  const toast = document.createElement("div");
  toast.className = `alert ${type}`;
  toast.textContent = message;
  alerts.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function setLoading(isLoading) {
  const root = document.body;
  const loader = document.getElementById("globalLoader");
  if (isLoading) {
    root.classList.add("loading");
    loader?.classList.remove("hidden");
  } else {
    root.classList.remove("loading");
    loader?.classList.add("hidden");
  }
}

async function runWithButtonBusy(event, action) {
  const button = event?.submitter;
  if (button) {
    button.disabled = true;
    button.dataset.originalLabel = button.textContent;
    button.textContent = "Processing...";
  }
  try {
    await action();
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = button.dataset.originalLabel || "Submit";
    }
  }
}

function startLoading() {
  pendingRequests += 1;
  setLoading(true);
}

function stopLoading() {
  pendingRequests = Math.max(0, pendingRequests - 1);
  if (!pendingRequests) {
    setLoading(false);
  }
}

function toMoney(value) {
  return Number(value).toFixed(2);
}

async function api(path, options = {}) {
  startLoading();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  try {
    const response = await fetch(`/api${path}`, { ...options, headers });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        message = formatApiDetail(body.detail) || message;
      } catch (error) {
        void error;
      }
      if (response.status === 401) {
        state.token = null;
        state.user = null;
        localStorage.removeItem("fd_token");
        window.location.href = "/auth?next=%2Fworkspace";
        throw new Error(AUTH_REDIRECT);
      }
      throw new Error(message);
    }
    if (response.status === 204) {
      return null;
    }
    return response.json();
  } finally {
    stopLoading();
  }
}

function switchView(view) {
  state.currentView = view;
  document.querySelectorAll(".view").forEach((node) => node.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((node) => node.classList.remove("active"));
  document.getElementById(`${view}View`).classList.add("active");
  document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add("active");
  let title = titles[view][0];
  let description = titles[view][1];
  if (view === "orders" && state.user?.role === "admin") {
    title = "Orders";
    description =
      "Cart and My Orders are for customers. Use Admin for all orders, or Payment with any order id.";
  }
  if (view === "payment" && state.user?.role === "admin") {
    title = "Payment";
    description =
      "Charge any order by id (from Admin list). One payment record per order; retries with a new key are safe.";
  }
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("pageDescription").textContent = description;
  updateStatsForView(view);
}

function statusChip(status) {
  const raw = String(status);
  return `<span class="status-chip status-${raw}">${escapeHtml(raw)}</span>`;
}

function paginate(list, page, pageSize) {
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  const items = list.slice(start, start + pageSize);
  return { items, safePage, totalPages };
}

function parseOrderSort(value) {
  const [field, direction] = value.split("_");
  return { field, direction };
}

function filterAndSortOrders(list, statusFilter, search, sortValue) {
  let result = [...list];
  if (statusFilter && statusFilter !== "all") {
    result = result.filter((order) => order.status === statusFilter);
  }
  const normalizedSearch = search.trim().toLowerCase();
  if (normalizedSearch) {
    result = result.filter((order) => {
      const idMatch = String(order.id).includes(normalizedSearch);
      const statusMatch = String(order.status || "")
        .toLowerCase()
        .includes(normalizedSearch);
      const email = String(order.customer_email || "").toLowerCase();
      const name = String(order.customer_full_name || "").toLowerCase();
      const phone = String(order.customer_phone || "").toLowerCase();
      const addr = String(order.customer_delivery_address || "").toLowerCase();
      const uid = String(order.user_id || "");
      const custMatch =
        email.includes(normalizedSearch) ||
        name.includes(normalizedSearch) ||
        phone.includes(normalizedSearch) ||
        addr.includes(normalizedSearch) ||
        uid.includes(normalizedSearch);
      return idMatch || statusMatch || custMatch;
    });
  }
  const { field, direction } = parseOrderSort(sortValue);
  result.sort((left, right) => {
    let a = 0;
    let b = 0;
    if (field === "total") {
      a = Number(left.total_amount);
      b = Number(right.total_amount);
    } else {
      a = Number(left.id);
      b = Number(right.id);
    }
    return direction === "asc" ? a - b : b - a;
  });
  return result;
}

function updateStats() {
  const totalSpent = state.orders.reduce((acc, order) => acc + Number(order.total_amount), 0);
  document.getElementById("statMenuCount").textContent = String(state.menu.length);
  document.getElementById("statOrderCount").textContent = String(state.orders.length);
  document.getElementById("statTotalSpent").textContent = toMoney(totalSpent);
  document.getElementById("statAdminOrders").textContent = String(state.adminOrders.length);
}

function updateStatsForView(view) {
  const panel = document.getElementById("statsPanel");
  if (!panel || !state.user) {
    return;
  }
  const role = state.user.role;
  const showMap = {
    menu: ["dashboard", "menu", "orders", "payment", "admin"],
    myOrders: role === "customer" ? ["dashboard", "menu", "orders", "payment"] : [],
    totalSpent: role === "customer" ? ["dashboard", "menu", "orders", "payment"] : [],
    adminOrders: role === "admin" ? ["dashboard", "menu", "orders", "payment", "admin"] : [],
  };
  panel.querySelectorAll(".stat-context").forEach((card) => {
    const key = card.dataset.stat;
    const shouldShow = showMap[key]?.includes(view);
    card.classList.toggle("hidden", !shouldShow);
  });
}

function renderAuthState() {
  const status = document.getElementById("sessionStatus");
  const logoutBtn = document.getElementById("logoutBtn");
  const userBadge = document.getElementById("userBadge");
  const statsPanel = document.getElementById("statsPanel");
  const adminElements = document.querySelectorAll(".admin-only");
  const customerElements = document.querySelectorAll(".customer-only");

  if (!state.user) {
    status.textContent = "Not authenticated";
    logoutBtn.classList.add("hidden");
    userBadge.classList.add("hidden");
    statsPanel.classList.add("hidden");
    adminElements.forEach((node) => node.classList.add("hidden"));
    customerElements.forEach((node) => node.classList.add("hidden"));
    window.location.href = "/auth?next=%2Fworkspace";
    return;
  }

  status.textContent = `${state.user.full_name} (${state.user.role})`;
  logoutBtn.classList.remove("hidden");
  userBadge.classList.remove("hidden");
  statsPanel.classList.remove("hidden");
  userBadge.textContent = state.user.email;

  const isAdmin = state.user.role === "admin";
  adminElements.forEach((node) => node.classList.toggle("hidden", !isAdmin));
  customerElements.forEach((node) => node.classList.toggle("hidden", isAdmin));
  updateStatsForView(state.currentView || "dashboard");
}

function ensureAuth() {
  if (!state.user) {
    setAlert("Please login first.", "error");
    switchView("dashboard");
    return false;
  }
  return true;
}

function ensureAdmin() {
  if (!ensureAuth()) {
    return false;
  }
  if (state.user.role !== "admin") {
    setAlert("Admin access required.", "error");
    return false;
  }
  return true;
}

function getFilteredMenu() {
  const search = document.getElementById("menuSearchInput").value.toLowerCase().trim();
  const category = document.getElementById("menuCategoryInput").value.toLowerCase().trim();
  const availability = document.getElementById("menuAvailabilitySelect").value;
  return state.menu.filter((item) => {
    const name = (item.name || "").toLowerCase();
    const desc = (item.description || "").toLowerCase();
    const cat = (item.category || "").toLowerCase();
    const matchSearch = !search || name.includes(search) || desc.includes(search);
    const matchCategory = !category || cat.includes(category);
    const matchAvailability =
      availability === "all" || String(item.is_available) === availability;
    return matchSearch && matchCategory && matchAvailability;
  });
}

function menuThumbUrl(item) {
  if (item.image_url) return item.image_url;
  return "";
}

function menuCard(item) {
  const canAddToCart = state.user?.role === "customer";
  const adminActions =
    state.user?.role === "admin"
      ? `<div class="toolbar-row">
          <button class="ghost" data-edit-item="${item.id}">Edit</button>
          <button class="ghost" data-delete-item="${item.id}">Delete</button>
        </div>`
      : "";
  const u = menuThumbUrl(item);
  const thumb = u ? `<div class="menu-item-thumb"><img src="${u}" alt="" loading="lazy" /></div>` : "";
  return `
    <article class="menu-item">
      ${thumb}
      <h4>${escapeHtml(item.name)}</h4>
      <p>${escapeHtml(item.description || "")}</p>
      <p><strong>Category:</strong> ${escapeHtml(item.category || "")}</p>
      <p><strong>Price:</strong> ${toMoney(item.price)}</p>
      <p><strong>Available:</strong> ${item.is_available}</p>
      <div class="toolbar-row">
        ${canAddToCart ? `<button data-add-item="${item.id}">Add to cart</button>` : ""}
        ${adminActions}
      </div>
    </article>
  `;
}

function orderCard(order) {
  const items = order.items
    .map(
      (item) =>
        `<li>item_id=${item.menu_item_id}, qty=${item.quantity}, unit=${toMoney(item.unit_price)}</li>`,
    )
    .join("");
  const hasCustomer =
    order.customer_email != null ||
    order.customer_full_name != null ||
    order.customer_phone != null ||
    order.customer_delivery_address != null;
  const phoneLine = order.customer_phone
    ? `<br /><span class="muted-hint">Phone:</span> ${escapeHtml(order.customer_phone)}`
    : "";
  const addrLine = order.customer_delivery_address
    ? `<br /><span class="muted-hint">Address:</span> ${escapeHtml(order.customer_delivery_address)}`
    : "";
  const customerBlock = hasCustomer
    ? `<p><strong>Customer:</strong> ${escapeHtml(order.customer_full_name || "—")} · ${escapeHtml(order.customer_email || "—")} · <span class="muted-hint">user #${order.user_id}</span>${phoneLine}${addrLine}</p>`
    : "";
  return `
    <article class="order-item">
      <h4>Order #${order.id}</h4>
      ${customerBlock}
      <p><strong>Status:</strong> ${statusChip(order.status)}</p>
      <p><strong>Total:</strong> ${toMoney(order.total_amount)}</p>
      <ul>${items}</ul>
    </article>
  `;
}

function renderOrdersSkeleton() {
  return `
    <div class="skeleton-block">
      <div class="skeleton-line"></div>
      <div class="skeleton-line short"></div>
      <div class="skeleton-line"></div>
    </div>
  `;
}

function closeAllActionMenus() {
  document.querySelectorAll(".table-action-menu").forEach((node) => node.classList.add("hidden"));
  document
    .querySelectorAll("[data-action-menu-toggle]")
    .forEach((node) => node.setAttribute("aria-expanded", "false"));
}

function toggleActionMenu(orderId) {
  const menu = document.querySelector(`[data-action-menu="${orderId}"]`);
  const trigger = document.querySelector(`[data-action-menu-toggle="${orderId}"]`);
  if (!menu || !trigger) {
    return;
  }
  const willOpen = menu.classList.contains("hidden");
  closeAllActionMenus();
  menu.classList.toggle("hidden", !willOpen);
  trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
}

function ordersTable(list, opts = {}) {
  const adminCols = Boolean(opts.adminColumns);
  if (!list.length) {
    return "<p>No orders found.</p>";
  }
  const head = adminCols
    ? "<tr><th>Order</th><th>Customer</th><th>Email</th><th>Phone</th><th>Delivery</th><th>Acct</th><th>Status</th><th>Total</th><th>Items</th><th>Actions</th></tr>"
    : "<tr><th>Order</th><th>Status</th><th>Total</th><th>Items</th><th>Actions</th></tr>";
  const rows = list
    .map((order) => {
      const custCells = adminCols
        ? `<td>${escapeHtml(order.customer_full_name || "—")}</td><td>${escapeHtml(order.customer_email || "—")}</td><td>${escapeHtml(order.customer_phone || "—")}</td><td class="cell-address">${escapeHtml(order.customer_delivery_address || "—")}</td><td>${order.user_id}</td>`
        : "";
      return `
      <tr>
        <td>#${order.id}</td>
        ${custCells}
        <td>${statusChip(order.status)}</td>
        <td>${toMoney(order.total_amount)}</td>
        <td>${order.items.length}</td>
        <td>
          <div class="table-actions">
            <button class="ghost" type="button" aria-haspopup="menu" aria-expanded="false" data-action-menu-toggle="${order.id}">Actions</button>
            <div class="table-action-menu hidden" data-action-menu="${order.id}">
              <button class="ghost" type="button" data-use-order-id="${order.id}">Use in payment</button>
              <button class="ghost" type="button" data-copy-order-id="${order.id}">Copy order id</button>
            </div>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>${head}</thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="orders-cards">${list.map(orderCard).join("")}</div>
  `;
}

function renderMenu() {
  const node = document.getElementById("menuGrid");
  if (state.loadingMenu) {
    node.innerHTML = `
      <article class="menu-item skeleton-block"><div class="skeleton-line"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></article>
      <article class="menu-item skeleton-block"><div class="skeleton-line"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></article>
      <article class="menu-item skeleton-block"><div class="skeleton-line"></div><div class="skeleton-line short"></div><div class="skeleton-line"></div></article>
    `;
    return;
  }
  const filtered = getFilteredMenu();
  node.innerHTML = filtered.map(menuCard).join("") || "<p>No menu items found.</p>";
  renderOrderLineSelects();
}

function renderOrders() {
  if (state.loadingOrders) {
    document.getElementById("ordersList").innerHTML = renderOrdersSkeleton();
    return;
  }
  const statusFilter = document.getElementById("ordersStatusFilter").value;
  const search = document.getElementById("ordersSearchInput").value;
  const sort = document.getElementById("ordersSortSelect").value;
  const list = filterAndSortOrders(state.orders, statusFilter, search, sort);
  const { items, safePage, totalPages } = paginate(list, state.ordersPage, state.pageSize);
  state.ordersPage = safePage;
  const node = document.getElementById("ordersList");
  node.innerHTML = ordersTable(items);
  document.getElementById("ordersPageInfo").textContent = `Page ${safePage}/${totalPages}`;
  document.getElementById("ordersPrevBtn").disabled = safePage <= 1;
  document.getElementById("ordersNextBtn").disabled = safePage >= totalPages;
}

function renderAdminOrders() {
  if (state.loadingAdminOrders) {
    document.getElementById("adminOrdersList").innerHTML = renderOrdersSkeleton();
    return;
  }
  const search = document.getElementById("adminOrdersSearchInput").value;
  const sort = document.getElementById("adminOrdersSortSelect").value;
  const filtered = filterAndSortOrders(state.adminOrders, "all", search, sort);
  const { items, safePage, totalPages } = paginate(
    filtered,
    state.adminOrdersPage,
    state.pageSize,
  );
  state.adminOrdersPage = safePage;
  const node = document.getElementById("adminOrdersList");
  node.innerHTML = ordersTable(items, { adminColumns: true });
  document.getElementById("adminOrdersPageInfo").textContent = `Page ${safePage}/${totalPages}`;
  document.getElementById("adminOrdersPrevBtn").disabled = safePage <= 1;
  document.getElementById("adminOrdersNextBtn").disabled = safePage >= totalPages;
}

function renderCart() {
  const listNode = document.getElementById("cartList");
  const total = state.cart.reduce((acc, line) => acc + line.quantity * Number(line.price), 0);
  document.getElementById("cartTotal").textContent = toMoney(total);
  if (!state.cart.length) {
    listNode.innerHTML = "<p>Cart is empty. Add items from Menu.</p>";
    return;
  }
  listNode.innerHTML = state.cart
    .map(
      (line) => `
        <div class="cart-line">
          <div>
            <strong>${escapeHtml(line.name)}</strong><br />
            <small>${toMoney(line.price)} each</small>
          </div>
          <input type="number" min="1" value="${line.quantity}" data-cart-qty="${line.id}" />
          <button class="ghost" data-cart-remove="${line.id}">Remove</button>
        </div>
      `,
    )
    .join("");
}

function renderOrderLineSelects() {
  const items = state.menu.filter((item) => item.is_available);
  document.querySelectorAll(".order-line-select").forEach((select) => {
    const current = select.value;
    select.replaceChildren();
    items.forEach((item) => {
      const o = document.createElement("option");
      o.value = String(item.id);
      o.textContent = `${item.name} (${toMoney(item.price)})`;
      select.appendChild(o);
    });
    if (current && [...select.options].some((opt) => opt.value === current)) {
      select.value = current;
    }
  });
}

function addOrderLine() {
  const wrapper = document.getElementById("orderItemsBuilder");
  const node = document.createElement("div");
  node.className = "grid two";
  node.innerHTML = `
    <label>Menu Item
      <select class="order-line-select"></select>
    </label>
    <label>Quantity
      <input class="order-line-qty" type="number" min="1" value="1" />
    </label>
  `;
  wrapper.appendChild(node);
  renderOrderLineSelects();
}

function openEditModal(item) {
  const modal = document.getElementById("editMenuModal");
  const form = document.getElementById("editMenuForm");
  form.elements.id.value = item.id;
  form.elements.name.value = item.name;
  form.elements.description.value = item.description || "";
  form.elements.category.value = item.category;
  form.elements.price.value = item.price;
  form.elements.is_available.value = String(item.is_available);
  modal.showModal();
}

function addToCart(itemId) {
  const item = state.menu.find((entry) => entry.id === itemId);
  if (!item || !item.is_available) {
    setAlert("Menu item is not available.", "error");
    return;
  }
  const existing = state.cart.find((line) => line.id === item.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      id: item.id,
      name: item.name,
      price: item.price,
      quantity: 1,
    });
  }
  renderCart();
}

async function fetchCurrentUser() {
  if (!state.token) {
    return;
  }
  try {
    state.user = await api("/users/me");
  } catch (error) {
    void error;
    state.token = null;
    state.user = null;
    localStorage.removeItem("fd_token");
  }
}

async function loadMenu() {
  state.loadingMenu = true;
  renderMenu();
  try {
    state.menu = await api("/menu");
    renderMenu();
    renderCart();
    updateStats();
  } finally {
    state.loadingMenu = false;
    renderMenu();
  }
}

async function loadOrders() {
  if (!state.user) {
    return;
  }
  state.loadingOrders = true;
  renderOrders();
  try {
    state.orders = await api("/orders");
    renderOrders();
    updateStats();
  } finally {
    state.loadingOrders = false;
    renderOrders();
  }
}

async function loadAdminOrders() {
  if (state.user?.role !== "admin") {
    state.adminOrders = [];
    renderAdminOrders();
    updateStats();
    return;
  }
  state.loadingAdminOrders = true;
  renderAdminOrders();
  try {
    state.adminOrders = await api("/orders/all");
    renderAdminOrders();
    updateStats();
  } finally {
    state.loadingAdminOrders = false;
    renderAdminOrders();
  }
}

async function placeOrderFromCart() {
  if (!ensureAuth()) {
    return;
  }
  if (!state.cart.length) {
    setAlert("Cart is empty.", "error");
    return;
  }
  const payload = {
    items: state.cart.map((line) => ({
      menu_item_id: line.id,
      quantity: line.quantity,
    })),
  };
  await api("/orders", { method: "POST", body: JSON.stringify(payload) });
  state.cart = [];
  renderCart();
  await loadOrders();
  setAlert("Order placed from cart.");
}

function wireForms() {
  const createMenuForm = document.getElementById("createMenuForm");
  const createOrderForm = document.getElementById("createOrderForm");
  const paymentForm = document.getElementById("paymentForm");
  const statusUpdateForm = document.getElementById("statusUpdateForm");
  const editMenuForm = document.getElementById("editMenuForm");

  createMenuForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureAdmin()) {
      return;
    }
    await runWithButtonBusy(event, async () => {
      const data = Object.fromEntries(new FormData(event.target).entries());
      data.price = Number(data.price);
      data.is_available = data.is_available === "true";
      try {
        await api("/menu", { method: "POST", body: JSON.stringify(data) });
        await loadMenu();
        event.target.reset();
        setAlert("Menu item created.");
      } catch (error) {
        setAlert(error.message, "error");
      }
    });
  });

  createOrderForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureAuth()) {
      return;
    }
    await runWithButtonBusy(event, async () => {
      const items = [...document.querySelectorAll("#orderItemsBuilder > div")].map((line) => ({
        menu_item_id: Number(line.querySelector(".order-line-select").value),
        quantity: Number(line.querySelector(".order-line-qty").value),
      }));
      try {
        await api("/orders", { method: "POST", body: JSON.stringify({ items }) });
        await loadOrders();
        setAlert("Manual order created.");
      } catch (error) {
        setAlert(error.message, "error");
      }
    });
  });

  paymentForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureAuth()) {
      return;
    }
    await runWithButtonBusy(event, async () => {
      const data = Object.fromEntries(new FormData(event.target).entries());
      data.order_id = Number(data.order_id);
      data.should_fail = data.should_fail === "true";
      try {
        const payment = await api("/payments", { method: "POST", body: JSON.stringify(data) });
        await Promise.all([loadOrders(), loadAdminOrders()]);
        setAlert(`Payment ${formatPaymentStatusLabel(payment.status)}`);
      } catch (error) {
        setAlert(error.message, "error");
      }
    });
  });

  statusUpdateForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureAdmin()) {
      return;
    }
    await runWithButtonBusy(event, async () => {
      const data = Object.fromEntries(new FormData(event.target).entries());
      if (!window.confirm(`Update order #${data.order_id} to ${data.status_to}?`)) {
        return;
      }
      try {
        await api(`/orders/${Number(data.order_id)}/status/${data.status_to}`, { method: "PATCH" });
        await Promise.all([loadOrders(), loadAdminOrders()]);
        setAlert("Order status updated.");
      } catch (error) {
        setAlert(error.message, "error");
      }
    });
  });

  editMenuForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ensureAdmin()) {
      return;
    }
    await runWithButtonBusy(event, async () => {
      const formData = Object.fromEntries(new FormData(event.target).entries());
      const itemId = Number(formData.id);
      const payload = {
        name: formData.name,
        description: formData.description,
        category: formData.category,
        price: Number(formData.price),
        is_available: formData.is_available === "true",
      };
      try {
        await api(`/menu/${itemId}`, { method: "PATCH", body: JSON.stringify(payload) });
        document.getElementById("editMenuModal").close();
        await loadMenu();
        setAlert("Menu item updated.");
      } catch (error) {
        setAlert(error.message, "error");
      }
    });
  });
}

function wireButtons() {
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  document.getElementById("goToAdminFromOrdersBtn")?.addEventListener("click", () => {
    switchView("admin");
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    if (!window.confirm("Logout from current session?")) {
      return;
    }
    state.token = null;
    state.user = null;
    state.orders = [];
    state.adminOrders = [];
    state.cart = [];
    localStorage.removeItem("fd_token");
    renderAuthState();
    renderOrders();
    renderAdminOrders();
    renderCart();
    setAlert("Logged out.");
  });

  document.getElementById("refreshMenuBtn")?.addEventListener("click", () => loadMenu().catch(notifyRequestError));
  document.getElementById("refreshOrdersBtn")?.addEventListener("click", () => loadOrders().catch(notifyRequestError));
  document.getElementById("refreshAdminOrdersBtn")?.addEventListener("click", () =>
    loadAdminOrders().catch(notifyRequestError),
  );
  document.getElementById("addOrderLineBtn")?.addEventListener("click", addOrderLine);
  document.getElementById("placeOrderFromCartBtn")?.addEventListener("click", async () => {
    try {
      await placeOrderFromCart();
    } catch (error) {
      setAlert(error.message, "error");
    }
  });
  document.getElementById("cancelEditMenuBtn")?.addEventListener("click", () => {
    document.getElementById("editMenuModal").close();
  });

  document.getElementById("menuSearchInput")?.addEventListener("input", renderMenu);
  document.getElementById("menuCategoryInput")?.addEventListener("input", renderMenu);
  document.getElementById("menuAvailabilitySelect")?.addEventListener("change", renderMenu);
  document.getElementById("ordersStatusFilter")?.addEventListener("change", () => {
    state.ordersPage = 1;
    renderOrders();
  });
  document.getElementById("ordersSortSelect")?.addEventListener("change", () => {
    state.ordersPage = 1;
    renderOrders();
  });
  document.getElementById("ordersSearchInput")?.addEventListener("input", () => {
    state.ordersPage = 1;
    renderOrders();
  });
  document.getElementById("adminOrdersSortSelect")?.addEventListener("change", () => {
    state.adminOrdersPage = 1;
    renderAdminOrders();
  });
  document.getElementById("adminOrdersSearchInput")?.addEventListener("input", () => {
    state.adminOrdersPage = 1;
    renderAdminOrders();
  });
  document.getElementById("ordersPrevBtn")?.addEventListener("click", () => {
    state.ordersPage -= 1;
    renderOrders();
  });
  document.getElementById("ordersNextBtn")?.addEventListener("click", () => {
    state.ordersPage += 1;
    renderOrders();
  });
  document.getElementById("adminOrdersPrevBtn")?.addEventListener("click", () => {
    state.adminOrdersPage -= 1;
    renderAdminOrders();
  });
  document.getElementById("adminOrdersNextBtn")?.addEventListener("click", () => {
    state.adminOrdersPage += 1;
    renderAdminOrders();
  });
  document.getElementById("closeOnboardingBtn")?.addEventListener("click", () => {
    document.getElementById("onboardingCard")?.classList.add("hidden");
    const key = `nb_onboarding_seen_${state.user?.role || "user"}`;
    localStorage.setItem(key, "true");
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".table-actions")) {
      closeAllActionMenus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAllActionMenus();
    }
  });

  document.getElementById("menuGrid")?.addEventListener("click", async (event) => {
    const target = event.target;
    const addItemId = target.getAttribute("data-add-item");
    const editId = target.getAttribute("data-edit-item");
    const deleteId = target.getAttribute("data-delete-item");

    if (addItemId) {
      addToCart(Number(addItemId));
      return;
    }

    if (editId) {
      const item = state.menu.find((entry) => entry.id === Number(editId));
      if (item) {
        openEditModal(item);
      }
      return;
    }

    if (deleteId) {
      if (!ensureAdmin()) {
        return;
      }
      if (!window.confirm("Delete this menu item?")) {
        return;
      }
      try {
        await api(`/menu/${Number(deleteId)}`, { method: "DELETE" });
        await loadMenu();
        setAlert("Menu item deleted.");
      } catch (error) {
        setAlert(error.message, "error");
      }
    }
  });

  document.getElementById("ordersList")?.addEventListener("click", (event) => {
    const toggleId = event.target.getAttribute("data-action-menu-toggle");
    if (toggleId) {
      toggleActionMenu(toggleId);
      return;
    }
    const copyId = event.target.getAttribute("data-copy-order-id");
    if (copyId) {
      navigator.clipboard?.writeText(String(copyId));
      setAlert(`Order id #${copyId} copied.`);
      closeAllActionMenus();
      return;
    }
    const orderId = event.target.getAttribute("data-use-order-id");
    if (!orderId) {
      return;
    }
    const form = document.getElementById("paymentForm");
    form.elements.order_id.value = orderId;
    form.elements.idempotency_key.value = `pay_order_${orderId}_${Date.now()}`;
    closeAllActionMenus();
    switchView("payment");
  });

  document.getElementById("adminOrdersList")?.addEventListener("click", (event) => {
    const toggleId = event.target.getAttribute("data-action-menu-toggle");
    if (toggleId) {
      toggleActionMenu(toggleId);
      return;
    }
    const copyId = event.target.getAttribute("data-copy-order-id");
    if (copyId) {
      navigator.clipboard?.writeText(String(copyId));
      setAlert(`Order id #${copyId} copied.`);
      closeAllActionMenus();
      return;
    }
    const orderId = event.target.getAttribute("data-use-order-id");
    if (!orderId) {
      return;
    }
    const form = document.getElementById("paymentForm");
    form.elements.order_id.value = orderId;
    form.elements.idempotency_key.value = `admin_pay_${orderId}_${Date.now()}`;
    closeAllActionMenus();
    switchView("payment");
  });

  document.getElementById("cartList")?.addEventListener("click", (event) => {
    const removeId = event.target.getAttribute("data-cart-remove");
    if (!removeId) {
      return;
    }
    state.cart = state.cart.filter((line) => line.id !== Number(removeId));
    renderCart();
  });

  document.getElementById("cartList")?.addEventListener("input", (event) => {
    const quantityId = event.target.getAttribute("data-cart-qty");
    if (!quantityId) {
      return;
    }
    const line = state.cart.find((entry) => entry.id === Number(quantityId));
    if (!line) {
      return;
    }
    line.quantity = Math.max(1, Number(event.target.value));
    renderCart();
  });
}

async function init() {
  if (!state.token) {
    window.location.href = "/auth?next=%2Fworkspace";
    return;
  }
  wireForms();
  wireButtons();
  addOrderLine();
  renderCart();
  await fetchCurrentUser();
  renderAuthState();
  const onboardingSeenKey = `nb_onboarding_seen_${state.user?.role || "user"}`;
  if (!localStorage.getItem(onboardingSeenKey)) {
    document.getElementById("onboardingCard")?.classList.remove("hidden");
  }
  try {
    await Promise.all([loadMenu(), loadOrders(), loadAdminOrders()]);
  } catch (error) {
    notifyRequestError(error);
  }
}

init();
