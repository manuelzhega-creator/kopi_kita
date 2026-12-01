// Konfigurasi Koneksi Supabase - Aplikasi Kopi Kita
const SUPABASE_URL = "https://swloqmiqayikmawqlvzk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ggc2kLoj7VX1ODzJHl12UA_eO805hU9";

// Pastikan library @supabase/supabase-js sudah dimuat sebelum config.js
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

// Helper format Rupiah
function formatRupiah(angka) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number(angka || 0));
}