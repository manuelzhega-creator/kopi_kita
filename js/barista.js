// Logika Operasional Barista & Kasir - Aplikasi Kopi Kita

let ordersData = [];
let activeStatusFilter = "all";
let baristaChannel = null;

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

async function loadOrdersForBarista() {
  const container = document.getElementById("ordersContainer");
  container.innerHTML = `<p class="loading-text">Memuat antrean pesanan...</p>`;

  const { data, error } = await supabaseClient
    .from("orders")
    .select(
      `
      id,
      nomor_pesanan,
      nama_pelanggan,
      tipe_pesanan,
      nomor_meja,
      catatan,
      total_harga,
      status_pesanan,
      created_at,
      order_items (
        id,
        nama_menu_snapshot,
        jumlah,
        varian,
        subtotal
      )
    `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    container.innerHTML = `<p class="error-text">Gagal memuat pesanan: ${escapeHtml(error.message)}</p>`;
    return;
  }

  ordersData = data || [];
  updateBaristaSummary();
  renderOrders();
}

function updateBaristaSummary() {
  const pendingCount = ordersData.filter(
    (o) => o.status_pesanan === "Pending",
  ).length;
  const diprosesCount = ordersData.filter(
    (o) => o.status_pesanan === "Diproses",
  ).length;
  const selesaiCount = ordersData.filter(
    (o) => o.status_pesanan === "Selesai",
  ).length;

  document.getElementById("countPending").textContent = pendingCount;
  document.getElementById("countDiproses").textContent = diprosesCount;
  document.getElementById("countSelesai").textContent = selesaiCount;
}

function renderOrders() {
  const container = document.getElementById("ordersContainer");
  const filtered =
    activeStatusFilter === "all"
      ? ordersData
      : ordersData.filter((o) => o.status_pesanan === activeStatusFilter);

  if (!filtered.length) {
    container.innerHTML = `<p class="empty-cart">Tidak ada pesanan pada filter ini.</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((order) => {
      const items = order.order_items || [];
      const itemsHtml = items.length
        ? `<ul>${items
            .map(
              (it) =>
                `<li><strong>${escapeHtml(it.nama_menu_snapshot)}</strong> × ${it.jumlah}${
                  it.varian ? ` <em>(${escapeHtml(it.varian)})</em>` : ""
                }</li>`,
            )
            .join("")}</ul>`
        : `<p class="empty-cart">Rincian item tidak tersedia.</p>`;

      return `
        <article class="order-card">
          <div class="order-card-head">
            <div>
              <strong>${escapeHtml(order.nomor_pesanan)}</strong>
              <div>${escapeHtml(order.nama_pelanggan)}</div>
              <small class="cart-variant">
                ${escapeHtml(order.tipe_pesanan)}${
                  order.nomor_meja
                    ? ` • Meja ${escapeHtml(order.nomor_meja)}`
                    : ""
                } • ${new Date(order.created_at).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </div>
            <span class="status-badge ${getStatusClass(order.status_pesanan)}">
              ${escapeHtml(order.status_pesanan)}
            </span>
          </div>

          <div class="order-items-box">
            <strong>Pesanan:</strong>
            ${itemsHtml}
            ${
              order.catatan
                ? `<div style="margin-top:6px;"><strong>Catatan:</strong> ${escapeHtml(order.catatan)}</div>`
                : ""
            }
          </div>

          <div>Total: <strong>${formatRupiah(order.total_harga)}</strong></div>

          <div class="order-actions">
            <button
              type="button"
              class="btn btn-sm btn-secondary btn-set-status"
              data-id="${order.id}"
              data-status="Pending"
              ${order.status_pesanan === "Pending" ? "disabled" : ""}
            >
              Pending
            </button>
            <button
              type="button"
              class="btn btn-sm btn-primary btn-set-status"
              data-id="${order.id}"
              data-status="Diproses"
              ${order.status_pesanan === "Diproses" ? "disabled" : ""}
            >
              Diproses
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline btn-set-status"
              data-id="${order.id}"
              data-status="Selesai"
              ${order.status_pesanan === "Selesai" ? "disabled" : ""}
            >
              Selesai
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  container.querySelectorAll(".btn-set-status").forEach((btn) => {
    btn.addEventListener("click", () => {
      updateOrderStatus(btn.dataset.id, btn.dataset.status);
    });
  });
}

async function updateOrderStatus(orderId, newStatus) {
  const { error } = await supabaseClient
    .from("orders")
    .update({ status_pesanan: newStatus })
    .eq("id", orderId);

  if (error) {
    alert("Gagal memperbarui status pesanan: " + error.message);
    return;
  }

  await loadOrdersForBarista();
}

function subscribeBaristaRealtime() {
  if (baristaChannel) {
    supabaseClient.removeChannel(baristaChannel);
  }

  baristaChannel = supabaseClient
    .channel("barista-orders-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "orders" },
      () => {
        loadOrdersForBarista();
      },
    )
    .subscribe();
}

document.addEventListener("DOMContentLoaded", async () => {
  const auth = await requireRole(
    ["admin", "kasir", "barista"],
    "../login.html",
  );
  if (!auth) return;

  document.getElementById("staffInfo").textContent =
    `${auth.profile?.nama_lengkap || auth.user.email} (${auth.profile?.role})`;

  if (auth.profile?.role === "admin") {
    document.getElementById("linkAdminNav").classList.remove("hidden");
    document.getElementById("linkLaporanNav").classList.remove("hidden");
  }

  document.getElementById("btnLogout").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login.html";
  });

  document.querySelectorAll(".filter-btn[data-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".filter-btn[data-status]")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeStatusFilter = btn.dataset.status;
      renderOrders();
    });
  });

  await loadOrdersForBarista();
  subscribeBaristaRealtime();
});
