// Logika Sisi Pelanggan - Aplikasi Kopi Kita

let allCategories = [];
let allProducts = [];
let selectedCategory = "all";
let cart = [];
let currentUser = null;
let currentProfile = null;
let trackedOrderChannel = null;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getStatusBadgeClass(status) {
  switch (status) {
    case "Pending":
      return "status-pending";
    case "Diproses":
      return "status-diproses";
    case "Selesai":
      return "status-selesai";
    default:
      return "status-batal";
  }
}

async function initNavbarUser() {
  const { user, profile } = await getCurrentUserWithProfile();
  currentUser = user;
  currentProfile = profile;

  const btnLoginNav = document.getElementById("btnLoginNav");
  const btnLogoutNav = document.getElementById("btnLogoutNav");
  const userBadge = document.getElementById("userBadge");
  const navRiwayat = document.getElementById("navRiwayat");
  const navBarista = document.getElementById("navBarista");
  const navAdmin = document.getElementById("navAdmin");
  const namaInput = document.getElementById("namaPelanggan");

  if (user) {
    btnLoginNav.classList.add("hidden");
    btnLogoutNav.classList.remove("hidden");
    btnLogoutNav.addEventListener("click", () => logoutUser());

    const labelNama = profile?.nama_lengkap || user.email;
    const labelRole = profile?.role ? ` (${profile.role})` : "";
    userBadge.textContent = `${labelNama}${labelRole}`;
    userBadge.classList.remove("hidden");

    if (profile?.nama_lengkap && namaInput && !namaInput.value) {
      namaInput.value = profile.nama_lengkap;
    }

    navRiwayat.classList.remove("hidden");
    document.getElementById("riwayat-section").classList.remove("hidden");
    loadMyOrderHistory(user.id);

    if (["admin", "kasir", "barista"].includes(profile?.role)) {
      navBarista.classList.remove("hidden");
    }
    if (profile?.role === "admin") {
      navAdmin.classList.remove("hidden");
    }
  }
}

async function loadCategoriesAndProducts() {
  const [{ data: cats, error: catErr }, { data: prods, error: prodErr }] =
    await Promise.all([
      supabaseClient
        .from("categories")
        .select("*")
        .order("nama_kategori", { ascending: true }),
      supabaseClient
        .from("products")
        .select("*")
        .order("nama_menu", { ascending: true }),
    ]);

  if (catErr) {
    console.error("Gagal memuat kategori:", catErr.message);
  } else {
    allCategories = cats || [];
    renderCategoryFilters();
  }

  if (prodErr) {
    document.getElementById("menuGrid").innerHTML =
      `<p class="error-text">Gagal memuat menu: ${escapeHtml(prodErr.message)}</p>`;
    return;
  }

  allProducts = prods || [];
  renderProducts();
}

function renderCategoryFilters() {
  const container = document.getElementById("categoryFilters");
  const buttonsHtml = [
    `<button type="button" class="filter-btn ${selectedCategory === "all" ? "active" : ""}" data-category="all">Semua</button>`,
    ...allCategories.map(
      (cat) =>
        `<button type="button" class="filter-btn ${selectedCategory === cat.id ? "active" : ""}" data-category="${cat.id}">${escapeHtml(cat.nama_kategori)}</button>`,
    ),
  ].join("");

  container.innerHTML = buttonsHtml;
  container.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedCategory = btn.dataset.category;
      renderCategoryFilters();
      renderProducts();
    });
  });
}

function renderProducts() {
  const grid = document.getElementById("menuGrid");
  const filtered =
    selectedCategory === "all"
      ? allProducts
      : allProducts.filter((p) => p.category_id === selectedCategory);

  if (!filtered.length) {
    grid.innerHTML = `<p class="empty-cart">Belum ada menu pada kategori ini.</p>`;
    return;
  }

  grid.innerHTML = filtered
    .map((prod) => {
      const cat = allCategories.find((c) => c.id === prod.category_id);
      const imgSrc =
        prod.foto_url ||
        "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=60";
      const tersedia = Boolean(prod.is_available);

      return `
        <article class="menu-card ${!tersedia ? "sold-out" : ""}">
          <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(prod.nama_menu)}" class="menu-img" loading="lazy" />
          <div class="menu-body">
            <div class="menu-top">
              <span class="cat-tag">${escapeHtml(cat?.nama_kategori || "Menu")}</span>
              <span class="stock-tag ${tersedia ? "in-stock" : "out-stock"}">
                ${tersedia ? "Tersedia" : "Habis"}
              </span>
            </div>
            <h3>${escapeHtml(prod.nama_menu)}</h3>
            <p class="menu-desc">${escapeHtml(prod.deskripsi || "Menu spesial kedai Kopi Kita.")}</p>
            <div class="menu-price">${formatRupiah(prod.harga)}</div>

            <div class="variant-controls">
              <select class="variant-suhu" ${!tersedia ? "disabled" : ""}>
                <option value="Ice">Ice</option>
                <option value="Hot">Hot</option>
              </select>
              <select class="variant-gula" ${!tersedia ? "disabled" : ""}>
                <option value="Normal Sugar">Normal Sugar</option>
                <option value="Less Sugar">Less Sugar</option>
              </select>
            </div>

            <button
              type="button"
              class="btn btn-primary full-width btn-add-cart"
              data-id="${prod.id}"
              ${!tersedia ? "disabled" : ""}
            >
              ${tersedia ? "+ Tambah ke Keranjang" : "Stok Habis"}
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll(".btn-add-cart").forEach((btn) => {
    btn.addEventListener("click", () => {
      const product = allProducts.find((p) => p.id === btn.dataset.id);
      if (!product) return;
      const card = btn.closest(".menu-card");
      const suhu = card.querySelector(".variant-suhu")?.value || "Ice";
      const gula = card.querySelector(".variant-gula")?.value || "Normal Sugar";
      addToCart(product, `${suhu}, ${gula}`);
    });
  });
}

function addToCart(product, varian) {
  const existingIndex = cart.findIndex(
    (item) => item.product_id === product.id && item.varian === varian,
  );

  if (existingIndex > -1) {
    cart[existingIndex].jumlah += 1;
    cart[existingIndex].subtotal =
      cart[existingIndex].jumlah * cart[existingIndex].harga_satuan;
  } else {
    cart.push({
      product_id: product.id,
      nama_menu_snapshot: product.nama_menu,
      harga_satuan: Number(product.harga),
      jumlah: 1,
      varian,
      subtotal: Number(product.harga),
    });
  }

  renderCart();
}

function updateCartQty(index, delta) {
  if (!cart[index]) return;
  cart[index].jumlah += delta;
  if (cart[index].jumlah <= 0) {
    cart.splice(index, 1);
  } else {
    cart[index].subtotal = cart[index].jumlah * cart[index].harga_satuan;
  }
  renderCart();
}

function renderCart() {
  const cartItemsEl = document.getElementById("cartItems");
  const cartTotalEl = document.getElementById("cartTotal");
  const btnCheckout = document.getElementById("btnCheckout");

  if (!cart.length) {
    cartItemsEl.innerHTML = `<p class="empty-cart">Keranjang masih kosong.</p>`;
    cartTotalEl.textContent = formatRupiah(0);
    btnCheckout.disabled = true;
    return;
  }

  const total = cart.reduce((acc, item) => acc + item.subtotal, 0);
  btnCheckout.disabled = false;
  cartTotalEl.textContent = formatRupiah(total);

  cartItemsEl.innerHTML = cart
    .map(
      (item, idx) => `
      <div class="cart-item">
        <div>
          <strong>${escapeHtml(item.nama_menu_snapshot)}</strong>
          <div class="cart-variant">${escapeHtml(item.varian)}</div>
          <div class="cart-sub">${formatRupiah(item.subtotal)}</div>
        </div>
        <div class="qty-box">
          <button type="button" class="qty-btn" data-idx="${idx}" data-delta="-1">−</button>
          <span>${item.jumlah}</span>
          <button type="button" class="qty-btn" data-idx="${idx}" data-delta="1">+</button>
        </div>
      </div>
    `,
    )
    .join("");

  cartItemsEl.querySelectorAll(".qty-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      updateCartQty(Number(btn.dataset.idx), Number(btn.dataset.delta));
    });
  });
}

async function handleCheckoutSubmit(e) {
  e.preventDefault();
  if (!cart.length) return;

  const btnCheckout = document.getElementById("btnCheckout");
  const orderSuccessBox = document.getElementById("orderSuccessBox");
  btnCheckout.disabled = true;
  btnCheckout.textContent = "Menyimpan Pesanan...";

  try {
    const namaPelanggan = document.getElementById("namaPelanggan").value.trim();
    const tipePesanan = document.getElementById("tipePesanan").value;
    const nomorMeja = document.getElementById("nomorMeja").value.trim() || null;
    const catatan =
      document.getElementById("catatanPesanan").value.trim() || null;
    const totalHarga = cart.reduce((acc, item) => acc + item.subtotal, 0);

    // Insert order (nomor_pesanan otomatis dibuat oleh trigger database)
    const { data: orderData, error: orderError } = await supabaseClient
      .from("orders")
      .insert({
        nomor_pesanan: "",
        user_id: currentUser?.id || null,
        nama_pelanggan: namaPelanggan,
        tipe_pesanan: tipePesanan,
        nomor_meja: nomorMeja,
        catatan,
        total_harga: totalHarga,
        status_pesanan: "Pending",
      })
      .select()
      .single();

    if (orderError) throw new Error(orderError.message);

    const itemsPayload = cart.map((item) => ({
      order_id: orderData.id,
      product_id: item.product_id,
      nama_menu_snapshot: item.nama_menu_snapshot,
      harga_satuan: item.harga_satuan,
      jumlah: item.jumlah,
      varian: item.varian,
      subtotal: item.subtotal,
    }));

    const { error: itemsError } = await supabaseClient
      .from("order_items")
      .insert(itemsPayload);
    if (itemsError) throw new Error(itemsError.message);

    orderSuccessBox.innerHTML = `
      <h4>✅ Pesanan Berhasil Dibuat!</h4>
      <p>Nomor Pesanan Anda:</p>
      <div class="ticket-code">${escapeHtml(orderData.nomor_pesanan)}</div>
      <p>Total: <strong>${formatRupiah(orderData.total_harga)}</strong> • Status: <strong>${escapeHtml(orderData.status_pesanan)}</strong></p>
      <button type="button" id="btnTrackCreatedOrder" class="btn btn-sm btn-secondary">
        Pantau Status Pesanan Ini
      </button>
    `;
    orderSuccessBox.classList.remove("hidden");

    document
      .getElementById("btnTrackCreatedOrder")
      ?.addEventListener("click", () => {
        document.getElementById("inputNomorPesanan").value =
          orderData.nomor_pesanan;
        cekPesananByNomor(orderData.nomor_pesanan);
        document
          .getElementById("cek-pesanan")
          .scrollIntoView({ behavior: "smooth" });
      });

    cart = [];
    document.getElementById("nomorMeja").value = "";
    document.getElementById("catatanPesanan").value = "";
    renderCart();

    if (currentUser) {
      loadMyOrderHistory(currentUser.id);
    }
  } catch (err) {
    alert("Gagal membuat pesanan: " + err.message);
  } finally {
    btnCheckout.disabled = cart.length === 0;
    btnCheckout.textContent = "Buat Pesanan";
  }
}

async function cekPesananByNomor(nomorPesanan) {
  const resultBox = document.getElementById("statusPesananResult");
  resultBox.innerHTML = `<p class="loading-text">Mencari pesanan...</p>`;

  const { data, error } = await supabaseClient.rpc("cek_status_pesanan", {
    p_nomor_pesanan: nomorPesanan.trim(),
  });

  if (error) {
    resultBox.innerHTML = `<p class="error-text">Gagal mengecek status: ${escapeHtml(error.message)}</p>`;
    return;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    resultBox.innerHTML = `<p class="error-text">Nomor pesanan <strong>${escapeHtml(nomorPesanan)}</strong> tidak ditemukan.</p>`;
    return;
  }

  renderOrderStatusCard(row);
  subscribeOrderRealtime(row.nomor_pesanan);
}

function renderOrderStatusCard(order) {
  const resultBox = document.getElementById("statusPesananResult");
  resultBox.innerHTML = `
    <div class="status-card">
      <div class="status-card-top">
        <div>
          <strong>No. Pesanan: ${escapeHtml(order.nomor_pesanan)}</strong>
          <div>Pemesan: ${escapeHtml(order.nama_pelanggan)} (${escapeHtml(order.tipe_pesanan)}${order.nomor_meja ? ` • Meja ${escapeHtml(order.nomor_meja)}` : ""})</div>
        </div>
        <span class="status-badge ${getStatusBadgeClass(order.status_pesanan)}">
          ${escapeHtml(order.status_pesanan)}
        </span>
      </div>
      <div class="status-card-bottom">
        <span>Total: <strong>${formatRupiah(order.total_harga)}</strong></span>
        <small>Update otomatis aktif (Real-time)</small>
      </div>
    </div>
  `;
}

function subscribeOrderRealtime(nomorPesanan) {
  if (trackedOrderChannel) {
    supabaseClient.removeChannel(trackedOrderChannel);
    trackedOrderChannel = null;
  }

  trackedOrderChannel = supabaseClient
    .channel(`order-track-${nomorPesanan}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "orders",
        filter: `nomor_pesanan=eq.${nomorPesanan}`,
      },
      (payload) => {
        if (payload.new) {
          renderOrderStatusCard(payload.new);
        }
      },
    )
    .subscribe();
}

async function loadMyOrderHistory(userId) {
  const listEl = document.getElementById("riwayatList");
  if (!listEl) return;

  const { data, error } = await supabaseClient
    .from("orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    listEl.innerHTML = `<p class="error-text">Gagal memuat riwayat: ${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data || !data.length) {
    listEl.innerHTML = `<p class="empty-cart">Belum ada riwayat pesanan.</p>`;
    return;
  }

  listEl.innerHTML = data
    .map(
      (ord) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(ord.nomor_pesanan)}</strong> • ${escapeHtml(ord.tipe_pesanan)}
          <div class="cart-variant">${new Date(ord.created_at).toLocaleString("id-ID")}</div>
        </div>
        <div class="history-right">
          <span class="status-badge ${getStatusBadgeClass(ord.status_pesanan)}">${escapeHtml(ord.status_pesanan)}</span>
          <strong>${formatRupiah(ord.total_harga)}</strong>
        </div>
      </div>
    `,
    )
    .join("");
}

document.addEventListener("DOMContentLoaded", async () => {
  renderCart();
  await initNavbarUser();
  await loadCategoriesAndProducts();

  document
    .getElementById("checkoutForm")
    .addEventListener("submit", handleCheckoutSubmit);
  document.getElementById("cekPesananForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("inputNomorPesanan").value.trim();
    if (val) cekPesananByNomor(val);
  });
});
