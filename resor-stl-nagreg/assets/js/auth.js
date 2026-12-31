(function (global) {
  "use strict";

  const SESSION_KEY = "stl_user";
  const SETTINGS_KEY = "resor-settings-v1";
  const MODULE_BY_PAGE = {
    "dashboard.html": "dashboard",
    "work-order.html": "work-order",
    "aset-overhaul.html": "aset-overhaul",
    "data-gangguan.html": "data-gangguan",
    "ibpr.html": "ibpr",
    "peta-wilayah.html": "peta-wilayah",
    "daftar-pekerja.html": "daftar-pekerja",
    "DaftarPegawai.html": "sertifikasi",
    "pengaturan.html": "pengaturan"
  };
  const MODULE_LABELS = {
    dashboard: "Ringkasan",
    "work-order": "Work Order",
    "aset-overhaul": "Aset & Overhaul",
    "data-gangguan": "Data Gangguan",
    ibpr: "Temuan IBPR",
    "peta-wilayah": "Peta Wilayah",
    "daftar-pekerja": "Daftar Pekerja",
    sertifikasi: "Sertifikasi DJKA",
    pengaturan: "Pengaturan"
  };

  function notifySessionChange() {
    global.dispatchEvent(new CustomEvent("resor-auth-change"));
  }

  function readSession(storage) {
    try {
      const serialized = storage.getItem(SESSION_KEY);
      if (!serialized) return null;
      const user = JSON.parse(serialized);
      return user && typeof user === "object" && !Array.isArray(user) &&
        typeof user.nipp === "string" && user.nipp.trim() &&
        typeof user.nama === "string" && user.nama.trim()
        ? user
        : null;
    } catch (error) {
      console.error("Sesi Resor STL tidak dapat dibaca:", error);
      return null;
    }
  }

  function readStoredSettings(storage) {
    try {
      const serialized = storage.getItem(SETTINGS_KEY);
      if (!serialized) return null;
      const config = JSON.parse(serialized);
      if (!config || typeof config !== "object" || !Array.isArray(config.users)) return null;
      return config;
    } catch (error) {
      console.error("Izin modul dari Pengaturan tidak dapat dibaca:", error);
      return null;
    }
  }

  function getStoredSettings() {
    const localConfig = readStoredSettings(global.localStorage);
    const sessionConfig = readStoredSettings(global.sessionStorage);
    const timestamp = function (config) {
      const parsed = config ? Date.parse(config.updatedAt || "") : NaN;
      return Number.isFinite(parsed) ? parsed : 0;
    };
    if (!localConfig) return sessionConfig;
    if (!sessionConfig) return localConfig;
    return timestamp(sessionConfig) > timestamp(localConfig) ? sessionConfig : localConfig;
  }

  function getUser() {
    const sessionUser = readSession(global.localStorage) || readSession(global.sessionStorage);
    if (!sessionUser) return null;
    const config = getStoredSettings();
    const configuredUser = config && config.users.find(function (user) {
      return user && String(user.nipp) === sessionUser.nipp;
    });
    return configuredUser ? Object.assign({}, sessionUser, configuredUser) : sessionUser;
  }

  function hasModuleAccess(user, moduleKey) {
    const config = getStoredSettings();
    if (!config) return true;
    const configuredUser = config.users.find(function (entry) {
      return entry && String(entry.nipp) === String(user && user.nipp || "");
    });
    return Boolean(configuredUser && (!configuredUser.permissions ||
      configuredUser.permissions[moduleKey] !== false));
  }

  function getCurrentModule() {
    return MODULE_BY_PAGE[global.location.pathname.split("/").pop()] || "";
  }

  function redirectForAccessDenial(moduleKey) {
    try {
      global.sessionStorage.setItem("stl_access_denied", MODULE_LABELS[moduleKey] || moduleKey);
    } catch (error) {
      console.warn("Pesan penolakan akses tidak dapat disimpan:", error);
    }
    global.location.href = moduleKey === "dashboard" ? "index.html" : "dashboard.html";
  }

  function requireModuleAccess(moduleKey, user) {
    if (!moduleKey || hasModuleAccess(user || getUser(), moduleKey)) return true;
    redirectForAccessDenial(moduleKey);
    return false;
  }

  function clearSession() {
    global.localStorage.removeItem(SESSION_KEY);
    global.sessionStorage.removeItem(SESSION_KEY);
    notifySessionChange();
  }

  function saveSession(user, remember) {
    if (!user || typeof user !== "object" || Array.isArray(user) ||
      typeof user.nipp !== "string" || !user.nipp.trim() ||
      typeof user.nama !== "string" || !user.nama.trim()) {
      throw new Error("Data pengguna untuk sesi login tidak valid.");
    }
    clearSession();
    (remember ? global.localStorage : global.sessionStorage).setItem(SESSION_KEY, JSON.stringify(user));
    notifySessionChange();
  }

  function redirectToLogin() {
    global.location.href = "index.html";
  }

  function requireLogin() {
    const user = getUser();
    if (!user) {
      redirectToLogin();
      return false;
    }
    return requireModuleAccess(getCurrentModule(), user);
  }

  function guardPage() {
    return global.document.documentElement.hasAttribute("data-auth-required")
      ? requireLogin()
      : true;
  }

  global.ResorAuth = Object.freeze({
    getUser: getUser,
    isAuthenticated: function () { return Boolean(getUser()); },
    isAdmin: function () {
      const user = getUser();
      return Boolean(user && String(user.nipp) === "50330");
    },
    hasModuleAccess: hasModuleAccess,
    requireModuleAccess: requireModuleAccess,
    guardPage: guardPage,
    requireLogin: requireLogin,
    saveSession: saveSession,
    clearSession: clearSession,
    redirectToLogin: redirectToLogin
  });
  guardPage();
}(window));

document.addEventListener("DOMContentLoaded", function () {
  let deniedModule = "";
  try {
    deniedModule = window.sessionStorage.getItem("stl_access_denied") || "";
    window.sessionStorage.removeItem("stl_access_denied");
  } catch (error) {
    console.warn("Pesan penolakan akses tidak dapat dibaca:", error);
  }
  const form = document.getElementById("login-form");
  if (!form) {
    if (deniedModule) {
      window.ResorNotifications.show(
        "Akun ini tidak memiliki izin untuk membuka modul " + deniedModule + ".",
        "warning"
      );
    }
    return;
  }

  const nippInput = document.getElementById("nipp");
  const passwordInput = document.getElementById("password");
  const toggleBtn = document.getElementById("toggle-password");
  const eyeIcon = document.getElementById("eye-icon");
  const errorBox = document.getElementById("login-error");
  const errorText = document.getElementById("login-error-text");
  const lockIcon = document.getElementById("lock-icon");
  const rememberCheck = document.getElementById("remember-me");

  if (toggleBtn && passwordInput && eyeIcon) {
    toggleBtn.addEventListener("click", function () {
      const isHidden = passwordInput.type === "password";
      passwordInput.type = isHidden ? "text" : "password";
      eyeIcon.textContent = isHidden ? "visibility_off" : "visibility";
      toggleBtn.setAttribute("aria-pressed", String(isHidden));
      toggleBtn.setAttribute("aria-label", isHidden ? "Sembunyikan password" : "Tampilkan password");
    });
  }

  function showError(message) {
    errorText.textContent = message;
    errorBox.classList.remove("hidden");
    errorBox.classList.add("flex");
    passwordInput.classList.remove("border-light-outline-variant", "focus:border-light-primary", "focus:ring-light-primary/20");
    passwordInput.classList.add("border-light-error", "focus:border-light-error", "focus:ring-light-error/20");
    lockIcon.classList.remove("text-light-on-surface-variant");
    lockIcon.classList.add("text-light-error");
    passwordInput.focus();
  }

  function clearError() {
    errorBox.classList.add("hidden");
    errorBox.classList.remove("flex");
    passwordInput.classList.remove("border-light-error", "focus:border-light-error", "focus:ring-light-error/20");
    passwordInput.classList.add("border-light-outline-variant", "focus:border-light-primary", "focus:ring-light-primary/20");
    lockIcon.classList.remove("text-light-error");
    lockIcon.classList.add("text-light-on-surface-variant");
  }

  if (deniedModule) {
    errorText.textContent = "Akun ini tidak memiliki izin untuk membuka modul " + deniedModule + ".";
    errorBox.classList.remove("hidden");
    errorBox.classList.add("flex");
  }

  nippInput.addEventListener("input", clearError);
  passwordInput.addEventListener("input", clearError);

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const nipp = nippInput.value.trim();
    const password = passwordInput.value;

    if (!nipp || !password) {
      showError("NIPP dan Password wajib diisi.");
      return;
    }

    const userList = window.ResorSettings
      ? window.ResorSettings.getConfig().users
      : DATA_PEGAWAI;
    const user = userList.find(function (person) { return String(person.nipp) === nipp; });
    if (!user) {
      showError("NIPP tidak terdaftar di UPT Resor STL 2.7 Nagreg.");
      return;
    }

    if (password !== DEFAULT_PASS) {
      showError("Password salah. Silakan periksa kembali dan coba lagi.");
      return;
    }

    try {
      window.ResorAuth.saveSession(user, rememberCheck.checked);
    } catch (error) {
      console.error("Gagal menyimpan sesi login:", error);
      showError("Sesi login tidak dapat disimpan. Periksa izin penyimpanan browser lalu coba lagi.");
      return;
    }
    window.location.href = "dashboard.html";
  });
});
