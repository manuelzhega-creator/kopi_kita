// Helper Autentikasi & Profil Pengguna - Aplikasi Kopi Kita

async function getCurrentSession() {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    console.error("Gagal mengambil session:", error.message);
    return null;
  }
  return data.session;
}

async function getCurrentUserWithProfile() {
  const session = await getCurrentSession();
  if (!session || !session.user) {
    return { user: null, profile: null };
  }

  const { data: profile, error } = await supabaseClient
    .from("profiles")
    .select("id, nama_lengkap, role, created_at")
    .eq("id", session.user.id)
    .single();

  if (error) {
    console.warn("Profil belum ditemukan atau gagal dimuat:", error.message);
    return { user: session.user, profile: null };
  }

  return { user: session.user, profile };
}

async function loginWithEmail(email, password) {
  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  const { profile } = await getCurrentUserWithProfile();
  return { user: data.user, profile };
}

async function registerPelanggan(namaLengkap, email, password) {
  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      data: {
        nama_lengkap: namaLengkap,
        role: "pelanggan",
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

async function logoutUser() {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
  window.location.href = "/login.html";
}

// Proteksi halaman berdasarkan role yang diizinkan, misal: ['admin', 'kasir', 'barista']
async function requireRole(allowedRoles = [], redirectTo = "/login.html") {
  const { user, profile } = await getCurrentUserWithProfile();

  if (!user) {
    window.location.href = redirectTo;
    return null;
  }

  if (
    allowedRoles.length > 0 &&
    (!profile || !allowedRoles.includes(profile.role))
  ) {
    alert("Anda tidak memiliki hak akses untuk halaman ini.");
    window.location.href = "/index.html";
    return null;
  }

  return { user, profile };
}
