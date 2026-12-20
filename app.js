const STORAGE_KEY = 'jastip_takjil_demo_v1';
const STATUS_STEPS = ['Menunggu Bayar', 'Sedang Dibelikan', 'Siap Diambil', 'Selesai'];
const PRODUCT_ICONS = {
  p1: '🥟', // Risol Mayo / Gorengan
  p2: '🍧', // Es Buah Segar
  default: '🍱'
};

function getProductIcon(product) {
  if (product.imageUrl) {
    return `<span class="menu-icon"><img src="${product.imageUrl}" alt="${product.name}" /></span>`;
  }
  const byId = PRODUCT_ICONS[product.id];
  const byCategory =
    product.category === 'Minuman' ? '🥤' :
    product.category === 'Gorengan' ? '🥟' :
    product.category === 'Dessert' ? '🍮' : PRODUCT_ICONS.default;
  return `<span class="menu-icon" aria-hidden="true">${byId || byCategory}</span>`;
}
const DEFAULT_STATE = {
  activeTab: 'catalog',
  adminTab: 'recap',
  categoryFilter: 'Semua',
  supplierFilter: 'Semua',
  cart: [],
  lastReceipt: null,
  suppliers: [
    { id: 's1', name: 'Lapak Bu Sari', area: 'Blok A', wa: '6281234567890' },
    { id: 's2', name: 'Dapur Mba Ani', area: 'Blok C', wa: '6281298765432' },
    { id: 's3', name: 'Kedai Es Berkah', area: 'Gerbang Utara', wa: '6281311122233' }
  ],
  products: [
    {
      id: 'p1',
      name: 'Risol Mayo',
      category: 'Gorengan',
      fee: 1000,
      offers: [
        { supplierId: 's1', price: 4000, stock: 15, priority: 1 },
        { supplierId: 's2', price: 5000, stock: 25, priority: 2 }
      ]
    },
    {
      id: 'p2',
      name: 'Es Buah Segar',
      category: 'Minuman',
      fee: 1500,
      offers: [
        { supplierId: 's3', price: 10000, stock: 20, priority: 1 },
        { supplierId: 's1', price: 11000, stock: 10, priority: 2 }
      ]
    },
    {
      id: 'p3',
      name: 'Kolak Pisang Ubi',
      category: 'Kue & Bubur',
      fee: 1000,
      offers: [
        { supplierId: 's2', price: 8000, stock: 18, priority: 1 }
      ]
    }
  ],
  orders: [
    {
      code: 'JT-2001',
      customer: 'Rina',
      phone: '081122334455',
      status: 'Sedang Dibelikan',
      createdAt: '16:10',
      items: [
        { productId: 'p1', name: 'Risol Mayo', supplierId: 's1', price: 4000, fee: 1000, qty: 6, picked: true },
        { productId: 'p2', name: 'Es Buah Segar', supplierId: 's3', price: 10000, fee: 1500, qty: 2, picked: false }
      ]
    },
    {
      code: 'JT-2002',
      customer: 'Budi',
      phone: '085677889900',
      status: 'Menunggu Bayar',
      createdAt: '16:22',
      items: [
        { productId: 'p1', name: 'Risol Mayo', supplierId: 's2', price: 5000, fee: 1000, qty: 4, picked: false },
        { productId: 'p3', name: 'Kolak Pisang Ubi', supplierId: 's2', price: 8000, fee: 1000, qty: 3, picked: false }
      ]
    }
  ]
};

let storageAvailable = true;
let state = loadState();
let trackQuery = new URLSearchParams(location.search).get('cek') || 'JT-2001';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return clone(DEFAULT_STATE);
    return { ...clone(DEFAULT_STATE), ...JSON.parse(raw) };
  } catch {
    storageAvailable = false;
    return clone(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    storageAvailable = false;
  }
  const notice = document.getElementById('storageNotice');
  if (notice) notice.style.display = storageAvailable ? 'none' : 'block';
}

function rupiah(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
}

function getSupplier(id) {
  return state.suppliers.find(s => s.id === id) || { id, name: 'Supplier Tidak Dikenal', area: '-', wa: '' };
}

function getProduct(id) {
  return state.products.find(p => p.id === id);
}

function priceRange(product) {
  const prices = (product.offers || []).map(o => o.price);
  if (!prices.length) return 'Belum ada offer';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? rupiah(min) : `${rupiah(min)} – ${rupiah(max)}`;
}

// --- LOGIKA REKAP & SPLIT ---
function getSupplierRecap() {
  const map = new Map();
  state.suppliers.forEach(s => {
    map.set(s.id, { supplier: s, rows: [], totalModal: 0, totalFee: 0, pickedCount: 0, totalCount: 0 });
  });
  state.orders.forEach(order => {
    order.items.forEach((item, idx) => {
      const bucket = map.get(item.supplierId);
      if (!bucket) return;
      bucket.rows.push({ order, item, itemIndex: idx });
      bucket.totalModal += item.price * item.qty;
      bucket.totalFee += item.fee * item.qty;
      bucket.totalCount += 1;
      if (item.picked) bucket.pickedCount += 1;
    });
  });
  return Array.from(map.values());
}

function splitItemSupplier(orderCode, itemIndex, splitQty, targetSupplierId) {
  const order = state.orders.find(o => o.code === orderCode);
  if (!order) return;
  const src = order.items[itemIndex];
  if (!src || splitQty <= 0 || splitQty >= src.qty) return;

  const product = getProduct(src.productId);
  const targetOffer = product?.offers.find(o => o.supplierId === targetSupplierId);
  const targetPrice = targetOffer ? targetOffer.price : src.price;

  src.qty -= splitQty;
  order.items.push({
    ...clone(src),
    supplierId: targetSupplierId,
    price: targetPrice,
    qty: splitQty,
    picked: false
  });
  saveState();
  renderAll();
}

// --- NAVIGASI & MODAL ---
function setTab(tab) {
  state.activeTab = tab;
  saveState();
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  document.getElementById('view-catalog').style.display = tab === 'catalog' ? '' : 'none';
  document.getElementById('view-track').style.display = tab === 'track' ? '' : 'none';
  document.getElementById('view-admin').style.display = tab === 'admin' ? '' : 'none';
  renderAll();
}

function openModal(html) {
  const box = document.getElementById('modalBox');
  const backdrop = document.getElementById('modalBackdrop');
  box.innerHTML = html;
  backdrop.classList.add('open');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

// --- RENDER KATALOG ---
function renderCatalog() {
  const categories = ['Semua', ...new Set(state.products.map(p => p.category))];
  const filtered = state.products.filter(p => {
    const matchCat = state.categoryFilter === 'Semua' || p.category === state.categoryFilter;
    const matchSup = state.supplierFilter === 'Semua' || p.offers.some(o => o.supplierId === state.supplierFilter);
    return matchCat && matchSup;
  });

  const subtotal = state.cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const totalFee = state.cart.reduce((sum, i) => sum + i.fee * i.qty, 0);

  document.getElementById('view-catalog').innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="row">
        <div style="flex:1;min-width:180px;">
          <label class="muted">Kategori</label>
          <select id="catSelect">
            ${categories.map(c => `<option ${c === state.categoryFilter ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div style="flex:1;min-width:200px;">
          <label class="muted">Filter Supplier</label>
          <select id="supSelect">
            <option value="Semua">Semua Supplier</option>
            ${state.suppliers.map(s => `<option value="${s.id}" ${s.id === state.supplierFilter ? 'selected' : ''}>${s.name} (${s.area})</option>`).join('')}
          </select>
        </div>
      </div>
    </div>

    <div class="layout-catalog">
      <div class="grid">
        ${filtered.map(p => `
          <div class="card">
            <div class="between">
              <span class="badge">${p.category}</span>
              <span class="badge amber">${p.offers.length} supplier</span>
            </div>
            <div class="menu-head" style="margin:10px 0 4px;">
  ${getProductIcon(p)}
  <div>
    <strong>${p.name}</strong>
    <div class="muted">${p.category}</div>
  </div>
</div>
            <div class="muted">${priceRange(p)} • Fee ${rupiah(p.fee)}/pcs</div>
            <div style="margin-top:12px;">
              <button class="btn sm" onclick="openOfferModal('${p.id}')">Pilih Supplier &amp; Beli</button>
            </div>
          </div>
        `).join('') || '<div class="card">Tidak ada produk sesuai filter.</div>'}
      </div>

      <aside class="card">
        <h3 style="margin-top:0;">Keranjang (${state.cart.reduce((s, i) => s + i.qty, 0)})</h3>
        ${state.cart.length ? `
          <table>
            ${state.cart.map((item, idx) => {
              const sup = getSupplier(item.supplierId);
              return `
                <tr>
                  <td>
                    <strong>${item.name}</strong><br>
                    <span class="muted">${sup.name} • ${item.qty}x ${rupiah(item.price)}</span>
                  </td>
                  <td><button class="btn ghost sm" onclick="removeCart(${idx})">×</button></td>
                </tr>
              `;
            }).join('')}
          </table>
          <div style="margin-top:12px;font-size:.92rem;">
            <div class="between"><span>Modal Takjil</span><strong>${rupiah(subtotal)}</strong></div>
            <div class="between"><span>Fee Jastip</span><strong>${rupiah(totalFee)}</strong></div>
            <div class="between" style="margin-top:6px;font-size:1.05rem;"><span>Total Bayar</span><strong>${rupiah(subtotal + totalFee)}</strong></div>
          </div>
          <form id="checkoutForm" style="margin-top:12px;display:grid;gap:8px;">
            <input name="customer" placeholder="Nama Pembeli" required />
            <input name="phone" placeholder="No. WA (mis. 08123456789)" required />
            <button class="btn amber" type="submit">Buat Pesanan &amp; Kode Cek</button>
          </form>
        ` : '<p class="muted">Keranjang masih kosong. Klik "Pilih Supplier &amp; Beli".</p>'}

        ${state.lastReceipt ? `
          <div class="notice" style="margin-top:14px;">
            <strong>Kode Pesanan: ${state.lastReceipt.code}</strong><br>
            Link cek: <code>?cek=${state.lastReceipt.code}</code><br>
            <button class="btn sm" style="margin-top:8px;" onclick="jumpToTrack('${state.lastReceipt.code}')">Lihat Status Pesanan</button>
          </div>
        ` : ''}
      </aside>
    </div>
  `;

  document.getElementById('catSelect').onchange = e => { state.categoryFilter = e.target.value; saveState(); renderCatalog(); };
  document.getElementById('supSelect').onchange = e => { state.supplierFilter = e.target.value; saveState(); renderCatalog(); };

  const form = document.getElementById('checkoutForm');
  if (form) {
    form.onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(form);
      const code = 'JT-' + Math.floor(2100 + Math.random() * 7800);
      const order = {
        code,
        customer: String(fd.get('customer')).trim(),
        phone: String(fd.get('phone')).trim(),
        status: 'Menunggu Bayar',
        createdAt: new Date().toTimeString().slice(0, 5),
        items: state.cart.map(i => ({ ...i, picked: false }))
      };
      state.orders.unshift(order);
      state.cart = [];
      state.lastReceipt = { code };
      saveState();
      renderAll();
    };
  }
}

function openOfferModal(productId) {
  const p = getProduct(productId);
  if (!p) return;
  openModal(`
    <div class="between">
      <h3 style="margin:0;">${p.name}</h3>
      <button class="btn ghost sm" onclick="closeModal()">Tutup</button>
    </div>
    <p class="muted">Pilih penawaran supplier (fee jastip ${rupiah(p.fee)}/pcs):</p>
    <div style="display:grid;gap:10px;">
      ${p.offers.map(o => {
        const sup = getSupplier(o.supplierId);
        return `
          <div class="card" style="padding:12px;">
            <div class="between">
              <div>
                <strong>${sup.name}</strong> <span class="muted">(${sup.area})</span><br>
                <span class="muted">Harga ${rupiah(o.price)} • Stok ${o.stock}</span>
              </div>
              <button class="btn sm" onclick="addToCart('${p.id}','${o.supplierId}',${o.price},${p.fee})">+ Keranjang</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `);
}

function addToCart(productId, supplierId, price, fee) {
  const p = getProduct(productId);
  if (!p) return;
  const existing = state.cart.find(i => i.productId === productId && i.supplierId === supplierId);
  if (existing) existing.qty += 1;
  else state.cart.push({ productId, name: p.name, supplierId, price, fee, qty: 1 });
  saveState();
  closeModal();
  renderCatalog();
}

function removeCart(idx) {
  state.cart.splice(idx, 1);
  saveState();
  renderCatalog();
}

function jumpToTrack(code) {
  trackQuery = code;
  setTab('track');
}

// --- RENDER CEK PESANAN ---
function renderTrack() {
  const q = trackQuery.trim().toLowerCase();
  const matches = state.orders.filter(o =>
    !q ||
    o.code.toLowerCase().includes(q) ||
    o.phone.replace(/\D/g, '').includes(q.replace(/\D/g, ''))
  );

  document.getElementById('view-track').innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <h2 style="margin-top:0;">Cek Status Pesanan</h2>
      <div class="row">
        <input id="trackInput" value="${trackQuery}" placeholder="Masukkan kode (mis. JT-2001) atau No. WA" style="max-width:360px;" />
        <button class="btn" id="trackBtn">Cari</button>
      </div>
    </div>

    ${matches.map(order => {
      const stepIdx = Math.max(0, STATUS_STEPS.indexOf(order.status));
      return `
        <div class="card" style="margin-bottom:14px;">
          <div class="between">
            <div>
              <strong>${order.code}</strong> • ${order.customer} <span class="muted">(${order.phone})</span>
            </div>
            <span class="badge amber">${order.status}</span>
          </div>
          <div class="timeline">
            ${STATUS_STEPS.map((st, idx) => `<div class="step ${idx <= stepIdx ? 'done' : ''}">${st}</div>`).join('')}
          </div>
          <table>
            <thead><tr><th>Item</th><th>Supplier</th><th>Qty</th><th>Status Belanja</th></tr></thead>
            <tbody>
              ${order.items.map(it => `
                <tr>
                  <td>${it.name}</td>
                  <td>${getSupplier(it.supplierId).name}</td>
                  <td>${it.qty}</td>
                  <td><span class="badge ${it.picked ? '' : 'amber'}">${it.picked ? 'Sudah Didapat' : 'Menunggu Beli'}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }).join('') || '<div class="card">Pesanan tidak ditemukan. Coba <code>JT-2001</code> atau <code>JT-2002</code>.</div>'}
  `;

  document.getElementById('trackBtn').onclick = () => {
    trackQuery = document.getElementById('trackInput').value;
    renderTrack();
  };
}

// --- RENDER ADMIN ---
function renderAdmin() {
  const recap = getSupplierRecap();
  const totalModalAll = recap.reduce((s, r) => s + r.totalModal, 0);
  const totalFeeAll = recap.reduce((s, r) => s + r.totalFee, 0);

  document.getElementById('view-admin').innerHTML = `
    <div class="kpi">
      <div class="card"><div class="muted">Total Modal Supplier</div><div class="val">${rupiah(totalModalAll)}</div></div>
      <div class="card"><div class="muted">Total Margin / Fee Jastip</div><div class="val">${rupiah(totalFeeAll)}</div></div>
      <div class="card"><div class="muted">Jumlah Pesanan</div><div class="val">${state.orders.length}</div></div>
    </div>

    <div class="subtabs">
      <button class="btn sm ${state.adminTab === 'recap' ? '' : 'ghost'}" onclick="setAdminTab('recap')">1. Rekap per Supplier</button>
      <button class="btn sm ${state.adminTab === 'orders' ? '' : 'ghost'}" onclick="setAdminTab('orders')">2. Daftar Pesanan</button>
      <button class="btn sm ${state.adminTab === 'crud' ? '' : 'ghost'}" onclick="setAdminTab('crud')">3. Supplier &amp; Offers</button>
      <button class="btn sm ghost" onclick="resetDemo()">Reset Demo</button>
    </div>

    <div id="adminBody"></div>
  `;

  const body = document.getElementById('adminBody');

  if (state.adminTab === 'recap') {
    body.innerHTML = recap.map(bucket => `
      <div class="card" style="margin-bottom:14px;">
        <div class="between">
          <div>
            <h3 style="margin:0;">${bucket.supplier.name} <span class="muted">(${bucket.supplier.area})</span></h3>
            <div class="muted">Modal: <strong>${rupiah(bucket.totalModal)}</strong> • Fee: ${rupiah(bucket.totalFee)} • Picked: ${bucket.pickedCount}/${bucket.totalCount}</div>
          </div>
        </div>
        ${bucket.rows.length ? `
          <table style="margin-top:10px;">
            <thead><tr><th>Picked</th><th>Order</th><th>Item</th><th>Qty</th><th>Harga</th><th>Aksi</th></tr></thead>
            <tbody>
              ${bucket.rows.map(({ order, item, itemIndex }) => {
                const product = getProduct(item.productId);
                const altOffers = (product?.offers || []).filter(o => o.supplierId !== item.supplierId);
                return `
                  <tr>
                    <td><input type="checkbox" ${item.picked ? 'checked' : ''} onchange="togglePicked('${order.code}',${itemIndex},this.checked)" /></td>
                    <td>${order.code}</td>
                    <td>${item.name}</td>
                    <td>${item.qty}</td>
                    <td>${rupiah(item.price)}</td>
                    <td>
                      ${altOffers.length && item.qty > 1 ? `
                        <button class="btn ghost sm" onclick="openSplitModal('${order.code}',${itemIndex})">Split</button>
                      ` : '<span class="muted">-</span>'}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        ` : '<p class="muted" style="margin-bottom:0;">Belum ada item untuk supplier ini.</p>'}
      </div>
    `).join('');
  }

  if (state.adminTab === 'orders') {
    body.innerHTML = `
      <div class="card">
        <table>
          <thead><tr><th>Kode</th><th>Pembeli</th><th>Status</th><th>Total</th><th>Link Cek</th></tr></thead>
          <tbody>
            ${state.orders.map((o, i) => {
              const total = o.items.reduce((s, it) => s + (it.price + it.fee) * it.qty, 0);
              return `
                <tr>
                  <td><strong>${o.code}</strong></td>
                  <td>${o.customer}<br><span class="muted">${o.phone}</span></td>
                  <td>
                    <select onchange="updateOrderStatus(${i}, this.value)">
                      ${STATUS_STEPS.map(st => `<option ${o.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  </td>
                  <td>${rupiah(total)}</td>
                  <td><button class="btn ghost sm" onclick="jumpToTrack('${o.code}')">?cek=${o.code}</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  if (state.adminTab === 'crud') {
    body.innerHTML = `
      <div class="grid">
        <div class="card">
          <h3 style="margin-top:0;">Tambah Supplier</h3>
          <form id="addSupForm" style="display:grid;gap:8px;">
            <input name="name" placeholder="Nama Lapak / Supplier" required />
            <input name="area" placeholder="Lokasi / Blok" required />
            <input name="wa" placeholder="No. WA (628...)" required />
            <button class="btn" type="submit">Simpan Supplier</button>
          </form>
        </div>
        <div class="card">
          <h3 style="margin-top:0;">Tambah Offer ke Produk</h3>
          <form id="addOfferForm" style="display:grid;gap:8px;">
            <select name="productId">
              ${state.products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
            </select>
            <select name="supplierId">
              ${state.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
            </select>
            <input name="price" type="number" placeholder="Harga Modal (Rp)" required />
            <input name="stock" type="number" placeholder="Stok" required />
            <button class="btn amber" type="submit">Tambah Offer</button>
          </form>
        </div>
      </div>
    `;

    document.getElementById('addSupForm').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      state.suppliers.push({
        id: 's' + Date.now(),
        name: String(fd.get('name')).trim(),
        area: String(fd.get('area')).trim(),
        wa: String(fd.get('wa')).trim()
      });
      saveState();
      renderAdmin();
    };

    document.getElementById('addOfferForm').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const p = getProduct(String(fd.get('productId')));
      if (!p) return;
      p.offers.push({
        supplierId: String(fd.get('supplierId')),
        price: Number(fd.get('price')),
        stock: Number(fd.get('stock')),
        priority: p.offers.length + 1
      });
      saveState();
      renderAdmin();
    };
  }
}

function setAdminTab(t) {
  state.adminTab = t;
  saveState();
  renderAdmin();
}

function togglePicked(orderCode, itemIndex, checked) {
  const order = state.orders.find(o => o.code === orderCode);
  if (!order?.items[itemIndex]) return;
  order.items[itemIndex].picked = checked;
  saveState();
  renderAdmin();
}

function updateOrderStatus(orderIdx, status) {
  state.orders[orderIdx].status = status;
  saveState();
  renderAdmin();
}

function openSplitModal(orderCode, itemIndex) {
  const order = state.orders.find(o => o.code === orderCode);
  const item = order?.items[itemIndex];
  const product = getProduct(item?.productId);
  if (!item || !product) return;

  const targets = product.offers.filter(o => o.supplierId !== item.supplierId);
  openModal(`
    <h3 style="margin-top:0;">Split ${item.name} (${order.code})</h3>
    <p class="muted">Qty saat ini: ${item.qty} di ${getSupplier(item.supplierId).name}</p>
    <form id="splitForm" style="display:grid;gap:10px;">
      <label class="muted">Pindahkan Qty (1 s/d ${item.qty - 1})</label>
      <input name="splitQty" type="number" min="1" max="${item.qty - 1}" value="1" required />
      <label class="muted">Supplier Tujuan</label>
      <select name="targetSupplierId">
        ${targets.map(o => `<option value="${o.supplierId}">${getSupplier(o.supplierId).name} (${rupiah(o.price)})</option>`).join('')}
      </select>
      <div class="row">
        <button class="btn" type="submit">Terapkan Split</button>
        <button class="btn ghost" type="button" onclick="closeModal()">Batal</button>
      </div>
    </form>
  `);

  document.getElementById('splitForm').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    splitItemSupplier(orderCode, itemIndex, Number(fd.get('splitQty')), String(fd.get('targetSupplierId')));
    closeModal();
  };
}

function resetDemo() {
  state = clone(DEFAULT_STATE);
  saveState();
  renderAll();
}

function renderAll() {
  saveState();
  if (state.activeTab === 'catalog') renderCatalog();
  if (state.activeTab === 'track') renderTrack();
  if (state.activeTab === 'admin') renderAdmin();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => setTab(btn.dataset.tab);
});

setTab(state.activeTab || 'catalog');