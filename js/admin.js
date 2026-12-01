// Logika Admin (Dashboard, CRUD Kategori & Menu + Upload Foto, serta Riwayat Penjualan) - Kopi Kita

let adminCategories = [];
let adminProducts = [];
let adminOrders = [];

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getStatusClass(status) {
  if (status === "Pending") return "status-pending";
  if (status === "Diproses") return "status-diproses";
  if (status === "Selesai") return "status-selesai";
  return "status-batal";
}

async function initAdminPage() {
  const auth = await requireRole(["admin"], "../login.html");
  if (!auth) return;

  const adminBadge = document.getElementById("adminInfo");
  if (adminBadge) {
    adminBadge.textContent = `${auth.profile?.nama_lengkap || auth.user.email} (admin)`;
  }

  document.getElementById("btnLogout")?.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login.html";
  });

  return auth;
}

async function loadDashboardStatsAndData() {
  const [{ data: cats }, { data: prods }, { data: orders }] = await Promise.all(
    [
      supabaseClient
        .from("categories")
        .select("*")
        .order("nama_kategori", { ascending: true }),
      supabaseClient
        .from("products")
        .select("*")
        .order("created_at", { ascending: false }),
      supabaseClient
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false }),
    ],
  );

  adminCategories = cats || [];
  adminProducts = prods || [];
  adminOrders = orders || [];

  const todayStr = new Date().toISOString().slice(0, 10);
  const validOrders = adminOrders.filter(
    (o) => o.status_pesanan !== "Dibatalkan",
  );
  const todayOrders = validOrders.filter(
    (o) => (o.created_at || "").slice(0, 10) === todayStr,
  );
  const todayRevenue = todayOrders.reduce(
    (sum, o) => sum + Number(o.total_harga || 0),
    0,
  );
  const activeQueue = adminOrders.filter((o) =>
    ["Pending", "Diproses"].includes(o.status_pesanan),
  ).length;

  const elTodayOrders = document.getElementById("statTodayOrders");
  const elTodayRevenue = document.getElementById("statTodayRevenue");
  const elTotalProducts = document.getElementById("statTotalProducts");
  const elActiveQueue = document.getElementById("statActiveQueue");

  if (elTodayOrders) elTodayOrders.textContent = todayOrders.length;
  if (elTodayRevenue) elTodayRevenue.textContent = formatRupiah(todayRevenue);
  if (elTotalProducts) elTotalProducts.textContent = adminProducts.length;
  if (elActiveQueue) elActiveQueue.textContent = activeQueue;

  populateCategorySelect();
  renderCategoryTable();
  renderProductTable();
}

function populateCategorySelect() {
  const select = document.getElementById("productCategory");
  if (!select) return;

  select.innerHTML =
    `<option value="">-- Pilih Kategori --</option>` +
    adminCategories
      .map(
        (c) =>
          `<option value="${c.id}">${escapeHtml(c.nama_kategori)}</option>`,
      )
      .join("");
}

function renderCategoryTable() {
  const tbody = document.getElementById("categoryTableBody");
  if (!tbody) return;

  if (!adminCategories.length) {
    tbody.innerHTML = `<tr><td colspan="3">Belum ada kategori.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminCategories
    .map(
      (cat) => `
      <tr>
        <td><strong>${escapeHtml(cat.nama_kategori)}</strong></td>
        <td>${escapeHtml(cat.deskripsi || "-")}</td>
        <td>
          <button type="button" class="btn btn-sm btn-danger btn-del-cat" data-id="${cat.id}">Hapus</button>
        </td>
      </tr>
    `,
    )
    .join("");

  tbody.querySelectorAll(".btn-del-cat").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Hapus kategori ini?")) return;
      const { error } = await supabaseClient
        .from("categories")
        .delete()
        .eq("id", btn.dataset.id);
      if (error) {
        alert("Gagal menghapus kategori: " + error.message);
      } else {
        await loadDashboardStatsAndData();
      }
    });
  });
}

async function handleCategorySubmit(e) {
  e.preventDefault();
  const nama = document.getElementById("categoryName").value.trim();
  const deskripsi =
    document.getElementById("categoryDesc").value.trim() || null;
  if (!nama) return;

  const { error } = await supabaseClient
    .from("categories")
    .insert({ nama_kategori: nama, deskripsi });

  if (error) {
    alert("Gagal menambah kategori: " + error.message);
    return;
  }

  document.getElementById("categoryForm").reset();
  await loadDashboardStatsAndData();
}

async function uploadProductPhoto(file) {
  const fileExt = file.name.split(".").pop().toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
  const filePath = `products/${safeName}`;

  const { error: uploadError } = await supabaseClient.storage
    .from("menu-photos")
    .upload(filePath, file, { cacheControl: "3600", upsert: false });

  if (uploadError) {
    throw new Error("Upload foto gagal: " + uploadError.message);
  }

  const { data } = supabaseClient.storage
    .from("menu-photos")
    .getPublicUrl(filePath);
  return data.publicUrl;
}

async function handleProductSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("btnSaveProduct");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";

  try {
    const id = document.getElementById("productId").value || null;
    const namaMenu = document.getElementById("productName").value.trim();
    const categoryId = document.getElementById("productCategory").value || null;
    const harga = Number(document.getElementById("productPrice").value || 0);
    const deskripsi =
      document.getElementById("productDesc").value.trim() || null;
    const isAvailable = document.getElementById("productAvailable").checked;
    const fileInput = document.getElementById("productPhoto");
    let fotoUrl = document.getElementById("existingPhotoUrl").value || null;

    if (fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      if (!file.type.startsWith("image/")) {
        throw new Error("File harus berupa gambar (JPG, PNG, WEBP).");
      }
      if (file.size > 2 * 1024 * 1024) {
        throw new Error("Ukuran foto maksimal 2 MB.");
      }
      fotoUrl = await uploadProductPhoto(file);
    }

    const payload = {
      nama_menu: namaMenu,
      category_id: categoryId,
      harga,
      deskripsi,
      is_available: isAvailable,
      foto_url: fotoUrl,
    };

    if (id) {
      const { error } = await supabaseClient
        .from("products")
        .update(payload)
        .eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseClient.from("products").insert(payload);
      if (error) throw new Error(error.message);
    }

    resetProductForm();
    await loadDashboardStatsAndData();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Simpan Menu";
  }
}

function fillProductForm(prod) {
  document.getElementById("productId").value = prod.id;
  document.getElementById("productName").value = prod.nama_menu;
  document.getElementById("productCategory").value = prod.category_id || "";
  document.getElementById("productPrice").value = prod.harga;
  document.getElementById("productDesc").value = prod.deskripsi || "";
  document.getElementById("productAvailable").checked = Boolean(
    prod.is_available,
  );
  document.getElementById("existingPhotoUrl").value = prod.foto_url || "";
  document.getElementById("productPhoto").value = "";
  document.getElementById("productFormTitle").textContent = "Edit Menu Kopi";
  document.getElementById("btnCancelEdit").classList.remove("hidden");
}

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("productId").value = "";
  document.getElementById("existingPhotoUrl").value = "";
  document.getElementById("productFormTitle").textContent = "Tambah Menu Baru";
  document.getElementById("btnCancelEdit").classList.add("hidden");
}

function renderProductTable() {
  const tbody = document.getElementById("productTableBody");
  if (!tbody) return;

  if (!adminProducts.length) {
    tbody.innerHTML = `<tr><td colspan="5">Belum ada data menu.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminProducts
    .map((p) => {
      const cat = adminCategories.find((c) => c.id === p.category_id);
      const img =
        p.foto_url ||
        "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=200&q=60";

      return `
        <tr>
          <td><img src="${escapeHtml(img)}" alt="${escapeHtml(p.nama_menu)}" class="thumb-img" /></td>
          <td>
            <strong>${escapeHtml(p.nama_menu)}</strong>
            <div class="cart-variant">${escapeHtml(cat?.nama_kategori || "Tanpa Kategori")}</div>
          </td>
          <td>${formatRupiah(p.harga)}</td>
          <td>
            <span class="status-badge ${p.is_available ? "status-selesai" : "status-batal"}">
              ${p.is_available ? "Tersedia" : "Habis"}
            </span>
          </td>
          <td>
            <div class="action-row">
              <button type="button" class="btn btn-sm btn-secondary btn-edit-prod" data-id="${p.id}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger btn-del-prod" data-id="${p.id}">Hapus</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll(".btn-edit-prod").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = adminProducts.find((item) => item.id === btn.dataset.id);
      if (prod) fillProductForm(prod);
    });
  });

  tbody.querySelectorAll(".btn-del-prod").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Hapus menu ini?")) return;
      const { error } = await supabaseClient
        .from("products")
        .delete()
        .eq("id", btn.dataset.id);
      if (error) {
        alert("Gagal menghapus menu: " + error.message);
      } else {
        await loadDashboardStatsAndData();
      }
    });
  });
}

// Halaman Riwayat Penjualan
async function loadSalesReport() {
  const { data, error } = await supabaseClient
    .from("orders")
    .select(
      `
      id,
      nomor_pesanan,
      nama_pelanggan,
      tipe_pesanan,
      total_harga,
      status_pesanan,
      created_at,
      order_items (
        nama_menu_snapshot,
        jumlah,
        varian
      )
    `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    document.getElementById("reportTableBody").innerHTML =
      `<tr><td colspan="6" class="error-text">Gagal memuat laporan: ${escapeHtml(error.message)}</td></tr>`;
    return;
  }

  adminOrders = data || [];
  renderFilteredReport();
}

function renderFilteredReport() {
  const dateFilter = document.getElementById("filterDate")?.value || "";
  const statusFilter = document.getElementById("filterStatus")?.value || "all";

  const filtered = adminOrders.filter((o) => {
    const matchDate =
      !dateFilter || (o.created_at || "").slice(0, 10) === dateFilter;
    const matchStatus =
      statusFilter === "all" || o.status_pesanan === statusFilter;
    return matchDate && matchStatus;
  });

  const validSales = filtered.filter((o) => o.status_pesanan !== "Dibatalkan");
  const totalOmzet = validSales.reduce(
    (acc, o) => acc + Number(o.total_harga || 0),
    0,
  );

  document.getElementById("reportOrderCount").textContent = filtered.length;
  document.getElementById("reportOmzet").textContent = formatRupiah(totalOmzet);

  const tbody = document.getElementById("reportTableBody");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6">Tidak ada data transaksi sesuai filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((o) => {
      const itemsText = (o.order_items || [])
        .map(
          (it) =>
            `${it.nama_menu_snapshot} (${it.jumlah}x${it.varian ? `, ${it.varian}` : ""})`,
        )
        .join(", ");

      return `
        <tr>
          <td><strong>${escapeHtml(o.nomor_pesanan)}</strong></td>
          <td>${new Date(o.created_at).toLocaleString("id-ID")}</td>
          <td>${escapeHtml(o.nama_pelanggan)} (${escapeHtml(o.tipe_pesanan)})</td>
          <td>${escapeHtml(itemsText || "-")}</td>
          <td><span class="status-badge ${getStatusClass(o.status_pesanan)}">${escapeHtml(o.status_pesanan)}</span></td>
          <td><strong>${formatRupiah(o.total_harga)}</strong></td>
        </tr>
      `;
    })
    .join("");
}

document.addEventListener("DOMContentLoaded", async () => {
  const auth = await initAdminPage();
  if (!auth) return;

  if (document.getElementById("productForm")) {
    document
      .getElementById("productForm")
      .addEventListener("submit", handleProductSubmit);
    document
      .getElementById("btnCancelEdit")
      .addEventListener("click", resetProductForm);
    document
      .getElementById("categoryForm")
      .addEventListener("submit", handleCategorySubmit);
    await loadDashboardStatsAndData();
  }

  if (document.getElementById("reportTableBody")) {
    document
      .getElementById("filterDate")
      .addEventListener("change", renderFilteredReport);
    document
      .getElementById("filterStatus")
      .addEventListener("change", renderFilteredReport);
    document.getElementById("btnResetFilter").addEventListener("click", () => {
      document.getElementById("filterDate").value = "";
      document.getElementById("filterStatus").value = "all";
      renderFilteredReport();
    });
    document
      .getElementById("btnPrintPdf")
      .addEventListener("click", () => window.print());
    await loadSalesReport();
  }
});
