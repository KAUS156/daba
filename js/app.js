/* ========== Downtown Pizza – App Logic (with real QR scanner + payment) ========== */

const PRODUCTS = [
  { id: 1, name: "Margherita Classic", desc: "Fresh mozzarella, basil, San Marzano tomato", price: 14.99, cat: "pizza", emoji: "🍕" },
  { id: 2, name: "Pepperoni Feast", desc: "Double pepperoni, mozzarella, spicy oil", price: 16.99, cat: "pizza", emoji: "🍕" },
  { id: 3, name: "BBQ Chicken", desc: "Grilled chicken, red onion, BBQ sauce, cilantro", price: 17.99, cat: "pizza", emoji: "🍕" },
  { id: 4, name: "Veggie Supreme", desc: "Bell peppers, mushrooms, olives, onion, spinach", price: 15.99, cat: "pizza", emoji: "🥬" },
  { id: 5, name: "Four Cheese", desc: "Mozzarella, gorgonzola, parmesan, ricotta", price: 16.49, cat: "pizza", emoji: "🧀" },
  { id: 6, name: "Meat Lovers", desc: "Pepperoni, sausage, ham, bacon, beef", price: 19.99, cat: "pizza", emoji: "🥓" },
  { id: 7, name: "Truffle Mushroom", desc: "Wild mushrooms, truffle oil, arugula", price: 18.99, cat: "pizza", emoji: "🍄" },
  { id: 8, name: "Garlic Bread", desc: "Toasted with garlic butter & parsley", price: 5.99, cat: "sides", emoji: "🥖" },
  { id: 9, name: "Chicken Wings", desc: "8 pcs – mild, hot or BBQ", price: 11.99, cat: "sides", emoji: "🍗" },
  { id: 10, name: "Caesar Salad", desc: "Romaine, parmesan, croutons, caesar dressing", price: 8.99, cat: "sides", emoji: "🥗" },
  { id: 11, name: "Mozzarella Sticks", desc: "6 pcs with marinara dip", price: 7.99, cat: "sides", emoji: "🧀" },
  { id: 12, name: "Soft Drink", desc: "Coke, Sprite, Fanta – 500ml", price: 2.99, cat: "drinks", emoji: "🥤" },
  { id: 13, name: "Craft Beer", desc: "Local IPA or Lager – 330ml", price: 5.99, cat: "drinks", emoji: "🍺" },
  { id: 14, name: "Fresh Lemonade", desc: "House-made with mint", price: 3.99, cat: "drinks", emoji: "🍋" },
  { id: 15, name: "Tiramisu", desc: "Classic Italian dessert", price: 6.99, cat: "sides", emoji: "🍰" },
];

function loadState() {
  try { return JSON.parse(localStorage.getItem("dp_state")) || {}; } catch { return {}; }
}
function saveState(partial) {
  const s = { ...loadState(), ...partial };
  localStorage.setItem("dp_state", JSON.stringify(s));
  return s;
}

let state = {
  table: null,
  user: null,
  cart: [],
  orders: [],
  payments: [],
  users: [],
  ...loadState(),
};

let html5QrCode = null;
let payMethod = "card";
let pendingTotal = 0;
let adminRefreshTimer = null;

function $(id) { return document.getElementById(id); }
function showPage(id) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  const page = $(id);
  if (page) page.classList.add("active");
  window.scrollTo(0, 0);
  if (id !== "page-admin" && adminRefreshTimer) {
    clearInterval(adminRefreshTimer);
    adminRefreshTimer = null;
  }
}
function toast(msg, type = "") {
  const el = $("toast");
  el.textContent = msg;
  el.className = "toast show " + type;
  setTimeout(() => el.classList.remove("show"), 2800);
}
function money(n) { return "$" + Number(n).toFixed(2); }
function uid(prefix = "ID") {
  return prefix + "-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
}
function nowStr() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* ========== QR CODE FORMAT ========== */
/* QR content: DOWNTOWNPIZZA:TABLE:12 */
function tableQRText(n) {
  return "DOWNTOWNPIZZA:TABLE:" + n;
}
function parseTableQR(text) {
  if (!text) return null;
  const t = String(text).trim().toUpperCase();
  // DOWNTOWNPIZZA:TABLE:12
  let m = t.match(/DOWNTOWNPIZZA:TABLE:(\d+)/);
  if (m) return parseInt(m[1], 10);
  // plain number
  if (/^\d{1,2}$/.test(t)) return parseInt(t, 10);
  // table=12 or table:12
  m = t.match(/TABLE[=:](\d+)/);
  if (m) return parseInt(m[1], 10);
  return null;
}

/* ========== LANDING / TABLE ========== */
function initTableGrid() {
  const grid = $("table-grid");
  if (!grid) return;
  grid.innerHTML = "";
  for (let i = 1; i <= 5; i++) {
    const btn = document.createElement("button");
    btn.className = "table-btn";
    btn.textContent = "Table " + i;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".table-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      $("table-input").value = i;
      goToTable(i);
    });
    grid.appendChild(btn);
  }
}

function generateDemoQRs() {
  const grid = $("demo-qr-grid");
  if (!grid || typeof QRCode === "undefined") return;
  grid.innerHTML = "";
  // Exactly 5 table QR codes – print & stick on each table
  for (let n = 1; n <= 5; n++) {
    const item = document.createElement("div");
    item.className = "demo-qr-item";
    const canvas = document.createElement("canvas");
    item.appendChild(canvas);
    const label = document.createElement("span");
    label.innerHTML = "<strong>TABLE " + n + "</strong><br><small>Scan to order</small>";
    item.appendChild(label);
    grid.appendChild(item);
    QRCode.toCanvas(canvas, tableQRText(n), { width: 140, margin: 2, color: { dark: "#111", light: "#fff" } }, () => {});
  }
}

function generateAdminQRs() {
  const grid = $("admin-qr-grid");
  if (!grid || typeof QRCode === "undefined") return;
  grid.innerHTML = "";
  // Admin can print these 5 QR codes for the tables
  for (let n = 1; n <= 5; n++) {
    const item = document.createElement("div");
    item.className = "admin-qr-item";
    const canvas = document.createElement("canvas");
    item.appendChild(canvas);
    const label = document.createElement("span");
    label.innerHTML = "<strong>TABLE " + n + "</strong><br><small>Print & place on table</small>";
    item.appendChild(label);
    // Download button
    const dl = document.createElement("button");
    dl.className = "btn-ghost small";
    dl.textContent = "Download QR";
    dl.style.marginTop = "6px";
    dl.onclick = () => {
      const link = document.createElement("a");
      link.download = "table-" + n + "-qr.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    item.appendChild(dl);
    grid.appendChild(item);
    QRCode.toCanvas(canvas, tableQRText(n), { width: 160, margin: 2 }, () => {});
  }
}

function goToTable(num) {
  const n = parseInt(num, 10);
  if (!n || n < 1 || n > 5) {
    toast("Please select a valid table (1–5)", "error");
    return;
  }
  stopScanner();
  state.table = n;
  saveState({ table: n });
  $("current-table-badge").textContent = "Table " + n;
  showPage("page-user-dash");
  toast("Table " + n + " selected ✓", "success");
}

/* ========== REAL CAMERA QR SCANNER ========== */
async function startScanner() {
  if (typeof Html5Qrcode === "undefined") {
    toast("Scanner library not loaded. Use table number.", "error");
    return;
  }
  const wrap = $("scanner-wrap");
  wrap.classList.add("active");
  $("btn-start-scan").style.display = "none";
  $("btn-stop-scan").style.display = "block";

  html5QrCode = new Html5Qrcode("qr-reader");
  try {
    await html5QrCode.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1 },
      (decodedText) => {
        const tableNum = parseTableQR(decodedText);
        if (tableNum) {
          stopScanner();
          goToTable(tableNum);
        } else {
          toast("QR not recognized. Use Downtown Pizza table QR.", "error");
        }
      },
      () => {} // ignore scan failures
    );
  } catch (err) {
    console.error(err);
    toast("Camera access denied or unavailable. Enter table number.", "error");
    stopScanner();
  }
}

function stopScanner() {
  if (html5QrCode) {
    html5QrCode.stop().catch(() => {}).finally(() => {
      html5QrCode = null;
    });
  }
  $("scanner-wrap").classList.remove("active");
  $("btn-start-scan").style.display = "block";
  $("btn-stop-scan").style.display = "none";
  try {
    const reader = $("qr-reader");
    if (reader) reader.innerHTML = "";
  } catch (e) {}
}

/* ========== GOOGLE LOGIN (realistic mock + ready for real Google) ========== */
/*
  REAL Google Login ke liye:
  1. Google Cloud Console se OAuth Client ID banao
  2. Neeche Google Identity Services script add karo
  3. google.accounts.id.initialize({ client_id: "YOUR_CLIENT_ID.apps.googleusercontent.com", callback: handleGoogleCredential })
  Abhi demo ke liye realistic mock use ho raha hai.
*/
function mockGoogleLogin() {
  // More realistic Indian + international profiles
  const profiles = [
    { name: "Rahul Sharma", email: "rahul.sharma92@gmail.com", avatar: "https://i.pravatar.cc/100?u=rahul92" },
    { name: "Priya Patel", email: "priya.patel@gmail.com", avatar: "https://i.pravatar.cc/100?u=priya88" },
    { name: "Amit Kumar", email: "amit.kumar.work@gmail.com", avatar: "https://i.pravatar.cc/100?u=amitk" },
    { name: "Sneha Gupta", email: "sneha.gupta21@gmail.com", avatar: "https://i.pravatar.cc/100?u=snehag" },
    { name: "Vikram Singh", email: "vikram.singh@gmail.com", avatar: "https://i.pravatar.cc/100?u=vikrams" },
    { name: "Ananya Reddy", email: "ananya.reddy@gmail.com", avatar: "https://i.pravatar.cc/100?u=ananyar" },
  ];
  const user = profiles[Math.floor(Math.random() * profiles.length)];
  state.user = user;
  state.cart = [];

  const existing = (state.users || []).find(u => u.email === user.email);
  if (existing) {
    existing.status = "online";
    existing.table = state.table;
    existing.lastActive = nowStr();
  } else {
    state.users = state.users || [];
    state.users.push({
      name: user.name,
      email: user.email,
      table: state.table,
      status: "online",
      lastActive: nowStr(),
    });
  }
  saveState({ user, cart: [], users: state.users });

  $("user-name").textContent = user.name;
  $("user-avatar").src = user.avatar;
  $("order-table-badge").textContent = "Table " + state.table;
  $("cart-table-label").textContent = "Table " + state.table;

  renderProducts("all");
  renderCart();
  showPage("page-order");
  toast("Welcome, " + user.name + "!", "success");
}

function logoutUser() {
  if (state.user) {
    const u = (state.users || []).find(x => x.email === state.user.email);
    if (u) { u.status = "offline"; u.lastActive = nowStr(); }
  }
  state.user = null;
  state.cart = [];
  saveState({ user: null, cart: [], users: state.users });
  showPage("page-user-dash");
  toast("Logged out");
}

/* ========== PRODUCTS & CART ========== */
function renderProducts(cat) {
  const grid = $("product-grid");
  const list = cat === "all" ? PRODUCTS : PRODUCTS.filter(p => p.cat === cat);
  grid.innerHTML = list.map(p => `
    <div class="product-card">
      <div class="product-img">${p.emoji}</div>
      <div class="product-body">
        <div class="product-name">${p.name}</div>
        <div class="product-desc">${p.desc}</div>
        <div class="product-footer">
          <span class="product-price">${money(p.price)}</span>
          <button class="btn-add" data-id="${p.id}" title="Add">+</button>
        </div>
      </div>
    </div>
  `).join("");
  grid.querySelectorAll(".btn-add").forEach(btn => {
    btn.addEventListener("click", () => addToCart(+btn.dataset.id));
  });
}

function addToCart(id) {
  const item = state.cart.find(c => c.id === id);
  if (item) item.qty += 1;
  else state.cart.push({ id, qty: 1 });
  saveState({ cart: state.cart });
  renderCart();
  const p = PRODUCTS.find(x => x.id === id);
  toast("Added " + p.name);
}

function changeQty(id, delta) {
  const item = state.cart.find(c => c.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter(c => c.id !== id);
  saveState({ cart: state.cart });
  renderCart();
}

function getCartTotals() {
  let subtotal = 0;
  state.cart.forEach(c => {
    const p = PRODUCTS.find(x => x.id === c.id);
    if (p) subtotal += p.price * c.qty;
  });
  const tax = subtotal * 0.08;
  return { subtotal, tax, total: subtotal + tax };
}

function renderCart() {
  const container = $("cart-items");
  const countEl = $("cart-count");
  const payBtn = $("btn-pay");

  if (!state.cart.length) {
    container.innerHTML = '<p class="cart-empty">No items yet. Add something delicious!</p>';
    countEl.textContent = "0 items";
    $("cart-subtotal").textContent = "$0.00";
    $("cart-tax").textContent = "$0.00";
    $("cart-total").textContent = "$0.00";
    payBtn.disabled = true;
    return;
  }

  let totalQty = 0;
  container.innerHTML = state.cart.map(c => {
    const p = PRODUCTS.find(x => x.id === c.id);
    totalQty += c.qty;
    return `
      <div class="cart-item">
        <div class="cart-item-info">
          <div class="cart-item-name">${p.emoji} ${p.name}</div>
          <div class="cart-item-price">${money(p.price)} each</div>
        </div>
        <div class="cart-item-qty">
          <button class="qty-btn" data-id="${c.id}" data-d="-1">−</button>
          <span class="qty-val">${c.qty}</span>
          <button class="qty-btn" data-id="${c.id}" data-d="1">+</button>
        </div>
      </div>
    `;
  }).join("");

  container.querySelectorAll(".qty-btn").forEach(btn => {
    btn.addEventListener("click", () => changeQty(+btn.dataset.id, +btn.dataset.d));
  });

  const { subtotal, tax, total } = getCartTotals();
  $("cart-subtotal").textContent = money(subtotal);
  $("cart-tax").textContent = money(tax);
  $("cart-total").textContent = money(total);
  countEl.textContent = totalQty + (totalQty === 1 ? " item" : " items");
  payBtn.disabled = false;
}

/* ========== PAYMENT ========== */
function openPaymentModal() {
  if (!state.cart.length || !state.user || !state.table) return;
  const { total } = getCartTotals();
  pendingTotal = total;
  $("pay-table-label").textContent = state.table;
  $("pay-amount-label").textContent = money(total);
  $("pay-btn-text").textContent = "Pay " + money(total);
  payMethod = "card";
  document.querySelectorAll(".pay-method").forEach(b => b.classList.toggle("active", b.dataset.method === "card"));
  document.querySelectorAll(".pay-form").forEach(f => f.classList.remove("active"));
  $("form-card").classList.add("active");
  $("payment-modal").classList.add("open");
}

function closePaymentModal() {
  $("payment-modal").classList.remove("open");
}

function confirmPayment() {
  if (payMethod === "card") {
    const num = ($("card-number").value || "").replace(/\s/g, "");
    const exp = $("card-expiry").value || "";
    const cvv = $("card-cvv").value || "";
    const name = ($("card-name").value || "").trim();
    if (num.length < 13 || !exp.includes("/") || cvv.length < 3 || !name) {
      toast("Please fill valid card details", "error");
      return;
    }
  }
  if (payMethod === "upi") {
    const upi = ($("upi-id").value || "").trim();
    if (!upi.includes("@")) {
      toast("Enter a valid UPI ID", "error");
      return;
    }
  }

  closePaymentModal();
  showPage("page-processing");

  // Simulate payment gateway delay
  setTimeout(() => {
    processPaymentSuccess();
  }, 1800);
}

function processPaymentSuccess() {
  const { subtotal, tax, total } = getCartTotals();
  const items = state.cart.map(c => {
    const p = PRODUCTS.find(x => x.id === c.id);
    return { name: p.name, qty: c.qty, price: p.price };
  });

  const orderId = uid("ORD");
  const paymentId = uid("PAY");
  const time = nowStr();
  const methodLabel = payMethod === "card" ? "Card" : payMethod === "upi" ? "UPI" : "Cash";

  const order = {
    id: orderId,
    table: state.table,
    customer: state.user.name,
    email: state.user.email,
    items,
    total,
    payMethod: methodLabel,
    status: payMethod === "cash" ? "pending" : "preparing",
    time,
  };
  const payment = {
    id: paymentId,
    orderId,
    table: state.table,
    customer: state.user.name,
    amount: total,
    method: methodLabel,
    status: payMethod === "cash" ? "pending" : "paid",
    time,
  };

  state.orders = state.orders || [];
  state.payments = state.payments || [];
  state.orders.unshift(order);
  state.payments.unshift(payment);
  state.cart = [];
  saveState({ orders: state.orders, payments: state.payments, cart: [] });

  $("success-summary").innerHTML = `
    <div class="row"><span>Order</span><span>${orderId}</span></div>
    <div class="row"><span>Table</span><span>${state.table}</span></div>
    <div class="row"><span>Payment</span><span>${methodLabel} · ${payment.status}</span></div>
    <div class="row"><span>Items</span><span>${items.map(i => i.qty + "× " + i.name).join(", ")}</span></div>
    <div class="row"><span>Total</span><span><strong>${money(total)}</strong></span></div>
  `;
  showPage("page-success");
  toast("Payment " + (payMethod === "cash" ? "recorded (cash)" : "successful") + "!", "success");
}

/* ========== ADMIN ========== */
function adminLogin(e) {
  e.preventDefault();
  const email = $("admin-email").value.trim();
  const pass = $("admin-password").value;
  if (email === "admin@downtownpizza.com" && pass === "admin123") {
    showPage("page-admin");
    renderAdmin();
    generateAdminQRs();
    // Auto-refresh every 4s for real-time feel
    if (adminRefreshTimer) clearInterval(adminRefreshTimer);
    adminRefreshTimer = setInterval(() => {
      state = { ...state, ...loadState() };
      renderAdmin();
    }, 4000);
    toast("Admin logged in", "success");
  } else {
    toast("Invalid credentials", "error");
  }
}

function renderAdmin() {
  const orders = state.orders || [];
  const users = state.users || [];
  const payments = state.payments || [];

  $("stat-users").textContent = users.filter(u => u.status === "online").length;
  $("stat-pending").textContent = orders.filter(o => o.status === "pending" || o.status === "preparing").length;
  $("stat-paid").textContent = payments.filter(p => p.status === "paid").length;
  const revenue = payments.filter(p => p.status === "paid").reduce((s, p) => s + p.amount, 0);
  $("stat-revenue").textContent = money(revenue);

  const ot = $("orders-tbody");
  if (!orders.length) {
    ot.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted)">No orders yet</td></tr>';
  } else {
    ot.innerHTML = orders.map(o => `
      <tr>
        <td><code>${o.id}</code></td>
        <td>${o.table}</td>
        <td>${o.customer}</td>
        <td>${o.items.map(i => i.qty + "× " + i.name).join(", ")}</td>
        <td>${money(o.total)}</td>
        <td>${o.payMethod || "—"}</td>
        <td><span class="badge badge-${o.status}">${o.status}</span></td>
        <td>${o.time}</td>
        <td>
          ${o.status === "pending" ? `<button class="btn-status" data-oid="${o.id}" data-s="preparing">Start Prep</button>` : ""}
          ${o.status === "preparing" ? `<button class="btn-status" data-oid="${o.id}" data-s="ready">Mark Ready</button>` : ""}
          ${o.status === "ready" ? `<button class="btn-status" data-oid="${o.id}" data-s="delivered">Delivered</button>` : ""}
          ${o.status === "delivered" ? "—" : ""}
        </td>
      </tr>
    `).join("");
    ot.querySelectorAll(".btn-status").forEach(btn => {
      btn.addEventListener("click", () => {
        const ord = state.orders.find(x => x.id === btn.dataset.oid);
        if (ord) {
          ord.status = btn.dataset.s;
          // if cash + delivered, mark payment paid
          if (ord.status === "delivered" && ord.payMethod === "Cash") {
            const pay = (state.payments || []).find(p => p.orderId === ord.id);
            if (pay) pay.status = "paid";
            saveState({ orders: state.orders, payments: state.payments });
          } else {
            saveState({ orders: state.orders });
          }
          renderAdmin();
          toast("Order " + ord.id + " → " + ord.status);
        }
      });
    });
  }

  const ut = $("users-tbody");
  if (!users.length) {
    ut.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">No users yet</td></tr>';
  } else {
    ut.innerHTML = users.map(u => `
      <tr>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td>${u.table || "—"}</td>
        <td><span class="badge badge-${u.status === "online" ? "online" : "offline"}">${u.status}</span></td>
        <td>${u.lastActive}</td>
      </tr>
    `).join("");
  }

  const pt = $("payments-tbody");
  if (!payments.length) {
    pt.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No payments yet</td></tr>';
  } else {
    pt.innerHTML = payments.map(p => `
      <tr>
        <td><code>${p.id}</code></td>
        <td><code>${p.orderId}</code></td>
        <td>${p.table}</td>
        <td>${p.customer}</td>
        <td>${money(p.amount)}</td>
        <td>${p.method || "—"}</td>
        <td><span class="badge badge-${p.status === "paid" ? "paid" : "pending"}">${p.status}</span></td>
        <td>${p.time}</td>
      </tr>
    `).join("");
  }
}

/* ========== CARD INPUT HELPERS ========== */
function formatCardNumber(e) {
  let v = e.target.value.replace(/\D/g, "").slice(0, 16);
  e.target.value = v.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}
function formatExpiry(e) {
  let v = e.target.value.replace(/\D/g, "").slice(0, 4);
  if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
  e.target.value = v;
}

/* ========== INIT ========== */
document.addEventListener("DOMContentLoaded", () => {
  initTableGrid();
  setTimeout(generateDemoQRs, 300);

  if (state.table && state.user) {
    $("order-table-badge").textContent = "Table " + state.table;
    $("cart-table-label").textContent = "Table " + state.table;
    $("user-name").textContent = state.user.name;
    $("user-avatar").src = state.user.avatar || "";
    renderProducts("all");
    renderCart();
    showPage("page-order");
  } else if (state.table) {
    $("current-table-badge").textContent = "Table " + state.table;
    showPage("page-user-dash");
  }

  // Landing
  $("btn-go-table").addEventListener("click", () => goToTable($("table-input").value));
  $("table-input").addEventListener("keydown", e => {
    if (e.key === "Enter") goToTable($("table-input").value);
  });
  $("btn-start-scan").addEventListener("click", startScanner);
  $("btn-stop-scan").addEventListener("click", stopScanner);

  // User
  $("btn-google-login").addEventListener("click", mockGoogleLogin);
  $("btn-download-android").addEventListener("click", () => toast("Google Play – demo only"));
  $("btn-download-ios").addEventListener("click", () => toast("App Store – demo only"));
  $("btn-logout").addEventListener("click", logoutUser);
  $("btn-pay").addEventListener("click", openPaymentModal);
  $("btn-back-menu").addEventListener("click", () => {
    renderProducts("all");
    renderCart();
    showPage("page-order");
  });

  document.querySelectorAll("#category-tabs .tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#category-tabs .tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderProducts(tab.dataset.cat);
    });
  });

  // Payment modal
  $("btn-close-payment").addEventListener("click", closePaymentModal);
  $("payment-backdrop").addEventListener("click", closePaymentModal);
  $("btn-confirm-pay").addEventListener("click", confirmPayment);
  $("card-number").addEventListener("input", formatCardNumber);
  $("card-expiry").addEventListener("input", formatExpiry);

  document.querySelectorAll(".pay-method").forEach(btn => {
    btn.addEventListener("click", () => {
      payMethod = btn.dataset.method;
      document.querySelectorAll(".pay-method").forEach(b => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".pay-form").forEach(f => f.classList.remove("active"));
      $("form-" + payMethod).classList.add("active");
    });
  });

  // Admin
  $("link-admin").addEventListener("click", e => {
    e.preventDefault();
    stopScanner();
    showPage("page-admin-login");
  });
  $("admin-login-form").addEventListener("submit", adminLogin);
  $("btn-back-landing").addEventListener("click", () => showPage("page-landing"));
  $("btn-admin-logout").addEventListener("click", () => {
    if (adminRefreshTimer) { clearInterval(adminRefreshTimer); adminRefreshTimer = null; }
    showPage("page-landing");
    toast("Admin logged out");
  });
  $("btn-refresh-admin").addEventListener("click", () => {
    state = { ...state, ...loadState() };
    renderAdmin();
    toast("Refreshed");
  });

  document.querySelectorAll(".admin-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".admin-tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".admin-panel").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      $("panel-" + tab.dataset.panel).classList.add("active");
      if (tab.dataset.panel === "tables") generateAdminQRs();
    });
  });
});
