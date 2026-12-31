(function (global) {
  "use strict";

  const STORAGE_KEY = "resor-settings-v1";
  const MODULES = [
    { key: "dashboard", label: "Ringkasan" },
    { key: "work-order", label: "Work Order" },
    { key: "aset-overhaul", label: "Aset & Overhaul" },
    { key: "data-gangguan", label: "Data Gangguan" },
    { key: "ibpr", label: "Temuan IBPR" },
    { key: "peta-wilayah", label: "Peta Wilayah" },
    { key: "daftar-pekerja", label: "Daftar Pekerja" },
    { key: "sertifikasi", label: "Sertifikasi DJKA" },
    { key: "pengaturan", label: "Pengaturan" }
  ];
  const FREQUENCIES = {
    biweekly: { label: "2 mingguan", intervalMonths: 0.5 },
    monthly: { label: "Bulanan", intervalMonths: 1 },
    quarterly: { label: "3 bulanan", intervalMonths: 3 },
    semiannual: { label: "6 bulanan", intervalMonths: 6 },
    annual: { label: "Tahunan", intervalMonths: 12 }
  };
  const DEFAULT_ASSETS = [
    { key: "wesel", label: "Penggerak Wesel Elektrik/Mekanik", count: 29, frequency: "biweekly", csvHeader: "WESEL" },
    { key: "neg_cek", label: "Negative check interlocking", count: 4, frequency: "monthly", csvHeader: "NEG CEK" },
    { key: "p_dalam", label: "Peralatan Dalam Sinyal Elektrik/Mekanik", count: 17, frequency: "monthly", csvHeader: "P.DALAM" },
    { key: "cd", label: "Catu Daya", count: 12, frequency: "monthly", csvHeader: "CD" },
    { key: "sinyal", label: "Peraga Sinyal Elektrik/Mekanik", count: 49, frequency: "monthly", csvHeader: "SINYAL" },
    { key: "deteksi_ka", label: "Pendeteksi KA Axc Frausher dan Kontak Rel Mekanik", count: 41, frequency: "monthly", csvHeader: "DETEKSI KA" },
    { key: "sal_kawat", label: "Saluran Kawat", count: 45, frequency: "monthly", csvHeader: "SAL KAWAT" },
    { key: "coo_1m", label: "Saluran Blok COO 1 Bulan", count: 4, frequency: "monthly", csvHeader: "COO" },
    { key: "coo_6m", label: "Saluran Blok COO 6 Bulan", count: 4, frequency: "semiannual", csvHeader: "SAL BLOK 6 BLN" },
    { key: "pintu", label: "Peralatan Pintu Perlintasan", count: 8, frequency: "monthly", csvHeader: "PINTU" },
    { key: "t_jpl", label: "Peralatan Telekomunikasi di JPL", count: 13, frequency: "monthly", csvHeader: "T. JPL" },
    { key: "ptds", label: "Peralatan Telekomunikasi Dalam Stasiun", count: 38, frequency: "monthly", csvHeader: "PTDS" },
    { key: "ptls", label: "Peralatan Telekomunikasi Luar Stasiun", count: 11, frequency: "monthly", csvHeader: "PTLS" },
    { key: "optik", label: "Transmisi Fiber Optik", count: 13, frequency: "monthly", csvHeader: "OPTIK" },
    { key: "ws_3m", label: "Ways Station (3 bulanan)", count: 5, frequency: "quarterly", csvHeader: "WS 3 BLN" },
    { key: "base_6m", label: "Base Station (6 bulanan)", count: 1, frequency: "semiannual", csvHeader: "BASE 6 BLN" },
    { key: "ws_1y", label: "Ways Station (tahunan)", count: 5, frequency: "annual", csvHeader: "WS 1 TH" }
  ];
  const DEFAULT_RESORT = {
    name: "Resor STL 2.7",
    region: "DAOP 2",
    contextLabel: "Nagreg"
  };
  const FALLBACK_ADMIN = {
    nipp: "50330",
    nama: "DIKY NURHIKMAT",
    jabatan: "KEPALA RESOR",
    role: "Admin"
  };
  const MAINTENANCE_SETTINGS_KEY = "resor-stl-maintenance-settings-v1";
  const MAINTENANCE_SUMMARY_RULES = ["wsl_2x", "any_category", "all_required"];
  const MAINTENANCE_STATIONS = [
    { key: "CCL", label: "Cicalengka" },
    { key: "NG", label: "Nagreg" },
    { key: "LBJ", label: "Lebakjero" },
    { key: "LL", label: "Leles" },
    { key: "KRAI", label: "Karangsari" }
  ];
  const MAINTENANCE_CATEGORIES = [
    { key: "wesel", label: "Wesel 2 Mgg", shortCode: "WSL", cycle: "2w", monthlyFreq: 2, annualTarget: 696 },
    { key: "p_dalam", label: "PDSM 1 Bln", shortCode: "PDSM", cycle: "1m", monthlyFreq: 1, annualTarget: 204 },
    { key: "sinyal", label: "Peraga Sinyal", shortCode: "SNY", cycle: "1m", monthlyFreq: 1, annualTarget: 588 },
    { key: "pintu", label: "Pintu Perlintasan", shortCode: "PTL", cycle: "1m", monthlyFreq: 1, annualTarget: 96 },
    { key: "ws_3m", label: "Waystation 3 Bln", shortCode: "WS3", cycle: "3m", monthlyFreq: 1, annualTarget: 20 },
    { key: "ptds", label: "Telkom Sta", shortCode: "PTDS", cycle: "1m", monthlyFreq: 1, annualTarget: 456 },
    { key: "optik", label: "Fiber Optik", shortCode: "FO", cycle: "1m", monthlyFreq: 1, annualTarget: 156 },
    { key: "deteksi_ka", label: "Pendeteksi KA", shortCode: "DTK", cycle: "1m", monthlyFreq: 1, annualTarget: 492 },
    { key: "cd", label: "Catu Daya", shortCode: "CD", cycle: "1m", monthlyFreq: 1, annualTarget: 144 },
    { key: "sal_kawat", label: "Saluran Kawat", shortCode: "SKW", cycle: "1m", monthlyFreq: 1, annualTarget: 540 },
    { key: "base_6m", label: "Base Station", shortCode: "BS6", cycle: "6m", monthlyFreq: 1, annualTarget: 2 },
    { key: "t_jpl", label: "Telkom JPL", shortCode: "JPL", cycle: "1m", monthlyFreq: 1, annualTarget: 156 },
    { key: "ws_1y", label: "Waystation 1 Thn", shortCode: "WS1", cycle: "1y", monthlyFreq: 1, annualTarget: 5 },
    { key: "neg_cek", label: "Negative Check", shortCode: "NC", cycle: "1m", monthlyFreq: 1, annualTarget: 48 }
  ];
  const MAINTENANCE_CYCLES = ["2w", "1m", "3m", "6m", "1y"];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function defaultPermissions() {
    const permissions = {};
    MODULES.forEach(function (module) { permissions[module.key] = true; });
    return permissions;
  }

  function defaultUsers() {
    const source = typeof DATA_PEGAWAI !== "undefined" && Array.isArray(DATA_PEGAWAI)
      ? DATA_PEGAWAI
      : (Array.isArray(global.DATA_PEGAWAI) ? global.DATA_PEGAWAI : [FALLBACK_ADMIN]);
    return source.map(function (person) {
      const position = String(person.jabatan || person.role || "");
      return {
        nipp: String(person.nipp),
        nama: String(person.nama || person.name || ""),
        jabatan: position,
        role: String(person.nipp) === "50330" ? "Admin" : position,
        permissions: defaultPermissions()
      };
    });
  }

  function defaults() {
    return {
      version: 1,
      updatedAt: "",
      resort: clone(DEFAULT_RESORT),
      assets: clone(DEFAULT_ASSETS),
      users: defaultUsers()
    };
  }

  function normalizeText(value, label, maxLength) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text || text.length > maxLength) {
      throw new Error(label + " wajib diisi dan maksimal " + maxLength + " karakter.");
    }
    return text;
  }

  function normalizeConfig(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Format konfigurasi Resor tidak valid.");
    }
    const base = defaults();
    const resort = value.resort && typeof value.resort === "object" ? value.resort : {};
    const storedAssets = Array.isArray(value.assets) ? value.assets : base.assets;
    const storedUsers = Array.isArray(value.users) ? value.users : base.users;
    if (storedUsers.length > 100) throw new Error("Daftar user dibatasi maksimal 100 akun.");

    const assets = base.assets.map(function (defaultAsset) {
      const stored = storedAssets.find(function (asset) {
        return asset && asset.key === defaultAsset.key;
      }) || defaultAsset;
      const count = Number(stored.count);
      if (!Number.isInteger(count) || count < 0 || count > 1000000) {
        throw new Error("Jumlah aset " + defaultAsset.key + " harus bilangan bulat 0–1.000.000.");
      }
      if (!FREQUENCIES[stored.frequency]) {
        throw new Error("Frekuensi aset " + defaultAsset.key + " tidak dikenal.");
      }
      return {
        key: defaultAsset.key,
        label: normalizeText(stored.label, "Nama aset " + defaultAsset.key, 120),
        count: count,
        frequency: stored.frequency,
        csvHeader: defaultAsset.csvHeader
      };
    });

    const nippSet = new Set();
    const users = storedUsers.map(function (user) {
      if (!user || typeof user !== "object" || Array.isArray(user)) {
        throw new Error("Data user tidak valid.");
      }
      const nipp = normalizeText(String(user.nipp || ""), "NIPP", 12);
      if (!/^\d+$/.test(nipp) || nippSet.has(nipp)) {
        throw new Error("NIPP user harus unik dan hanya berisi angka.");
      }
      nippSet.add(nipp);
      const permissions = defaultPermissions();
      MODULES.forEach(function (module) {
        if (user.permissions && user.permissions[module.key] === false) {
          permissions[module.key] = false;
        }
      });
      if (nipp === FALLBACK_ADMIN.nipp) {
        MODULES.forEach(function (module) { permissions[module.key] = true; });
      }
      const jabatan = normalizeText(String(user.jabatan || user.role || ""), "Jabatan/role " + nipp, 100);
      return {
        nipp: nipp,
        nama: normalizeText(String(user.nama || ""), "Nama user " + nipp, 100),
        jabatan: jabatan,
        role: normalizeText(String(user.role || jabatan), "Role " + nipp, 100),
        permissions: permissions
      };
    });
    if (!nippSet.has(FALLBACK_ADMIN.nipp)) {
      const admin = defaultUsers().find(function (user) { return user.nipp === FALLBACK_ADMIN.nipp; }) ||
        Object.assign({}, FALLBACK_ADMIN, { permissions: defaultPermissions() });
      users.unshift(admin);
    }

    return {
      version: 1,
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
      resort: {
        name: normalizeText(String(resort.name || DEFAULT_RESORT.name), "Nama resor", 80),
        region: normalizeText(String(resort.region || DEFAULT_RESORT.region), "Wilayah/DAOP", 80),
        contextLabel: normalizeText(String(resort.contextLabel || DEFAULT_RESORT.contextLabel), "Label konteks", 80)
      },
      assets: assets,
      users: users
    };
  }

  function readStored(storageName) {
    try {
      const storage = storageName === "localStorage" ? global.localStorage : global.sessionStorage;
      const serialized = storage.getItem(STORAGE_KEY);
      if (!serialized) return null;
      return {
        config: normalizeConfig(JSON.parse(serialized)),
        storage: storageName,
        persisted: true
      };
    } catch (error) {
      console.error("Konfigurasi Resor dari " + storageName + " tidak dapat dibaca:", error);
      return null;
    }
  }

  function load() {
    const local = readStored("localStorage");
    const session = readStored("sessionStorage");
    const timestamp = function (entry) {
      const parsed = entry ? Date.parse(entry.config.updatedAt || "") : NaN;
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const stored = [local, session].filter(Boolean).sort(function (a, b) {
      return timestamp(b) - timestamp(a);
    })[0];
    return stored || { config: defaults(), storage: "default", persisted: false };
  }

  function calculateTargets(count, frequency) {
    const intervalMonths = FREQUENCIES[frequency].intervalMonths;
    const perYear = frequency === "biweekly" ? 24 : 12 / intervalMonths;
    return {
      monthly: count * perYear / 12,
      yearly: count * perYear
    };
  }

  function getMasterAssets() {
    return getConfig().assets.map(function (asset) {
      const frequency = FREQUENCIES[asset.frequency];
      const targets = calculateTargets(asset.count, asset.frequency);
      return Object.assign({}, asset, {
        cycle: frequency.label,
        monthly: targets.monthly,
        yearly: targets.yearly
      });
    });
  }

  function getSummary() {
    return getMasterAssets().reduce(function (summary, asset) {
      summary.count += asset.count;
      summary.monthly += asset.monthly;
      summary.yearly += asset.yearly;
      return summary;
    }, { count: 0, monthly: 0, yearly: 0 });
  }

  function getConfig() {
    return load().config;
  }

  function saveConfig(value) {
    const config = normalizeConfig(value);
    config.updatedAt = new Date().toISOString();
    const serialized = JSON.stringify(config);
    if (serialized.length > 200000) {
      throw new Error("Konfigurasi terlalu besar untuk penyimpanan browser (maksimal 200 KB).");
    }
    try {
      global.localStorage.setItem(STORAGE_KEY, serialized);
      global.dispatchEvent(new CustomEvent("resor-settings-change"));
      return { storage: "localStorage", message: "Konfigurasi tersimpan di browser ini." };
    } catch (localError) {
      try {
        global.sessionStorage.setItem(STORAGE_KEY, serialized);
        global.dispatchEvent(new CustomEvent("resor-settings-change"));
        return {
          storage: "sessionStorage",
          message: "Penyimpanan lokal penuh/ditolak. Konfigurasi tersimpan untuk sesi browser ini saja."
        };
      } catch (sessionError) {
        throw new Error("Konfigurasi gagal disimpan. localStorage: " + localError.message +
          "; sessionStorage: " + sessionError.message);
      }
    }
  }

  function getUser(nipp) {
    return getConfig().users.find(function (user) {
      return user.nipp === String(nipp);
    }) || null;
  }

  function hasModuleAccess(user, moduleKey) {
    const loaded = load();
    if (!loaded.persisted) return true;
    const configuredUser = loaded.config.users.find(function (entry) {
      return entry.nipp === String(user && user.nipp || "");
    });
    return Boolean(configuredUser && configuredUser.permissions[moduleKey] !== false);
  }

  function defaultMaintenanceSettings() {
    const categoryKeys = MAINTENANCE_CATEGORIES.map(function (category) { return category.key; });
    const stationAssets = {};
    MAINTENANCE_STATIONS.forEach(function (station) {
      stationAssets[station.key] = categoryKeys.slice();
    });
    return {
      summaryRule: "wsl_2x",
      categories: MAINTENANCE_CATEGORIES.map(function (category) {
        return Object.assign({}, category, { enabled: true, required: true });
      }),
      stationAssets: stationAssets
    };
  }

  function normalizeMaintenanceSettings(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Format pengaturan siklus perawatan tidak valid.");
    }

    const defaults = defaultMaintenanceSettings();
    const storedCategories = Array.isArray(value.categories) ? value.categories : [];
    const categories = MAINTENANCE_CATEGORIES.map(function (defaultCategory) {
      const stored = storedCategories.find(function (category) {
        return category && category.key === defaultCategory.key;
      }) || {};
      const monthlyFreq = Number(stored.monthlyFreq);
      const annualTarget = Number(stored.annualTarget);
      return {
        key: defaultCategory.key,
        label: defaultCategory.label,
        shortCode: defaultCategory.shortCode,
        cycle: MAINTENANCE_CYCLES.indexOf(stored.cycle) >= 0
          ? stored.cycle
          : defaultCategory.cycle,
        monthlyFreq: Number.isInteger(monthlyFreq) && monthlyFreq >= 0 && monthlyFreq <= 31
          ? monthlyFreq
          : defaultCategory.monthlyFreq,
        annualTarget: Number.isInteger(annualTarget) && annualTarget >= 0 && annualTarget <= 1000000
          ? annualTarget
          : defaultCategory.annualTarget,
        enabled: typeof stored.enabled === "boolean" ? stored.enabled : true,
        required: typeof stored.required === "boolean" ? stored.required : true
      };
    });

    const sourceStationAssets = value.stationAssets && typeof value.stationAssets === "object" &&
      !Array.isArray(value.stationAssets) ? value.stationAssets : null;
    const knownKeys = MAINTENANCE_CATEGORIES.map(function (category) { return category.key; });
    const stationAssets = {};
    MAINTENANCE_STATIONS.forEach(function (station) {
      const configured = sourceStationAssets && sourceStationAssets[station.key];
      stationAssets[station.key] = Array.isArray(configured)
        ? Array.from(new Set(configured.filter(function (key) { return knownKeys.indexOf(key) >= 0; })))
        : defaults.stationAssets[station.key].slice();
    });

    return {
      summaryRule: MAINTENANCE_SUMMARY_RULES.indexOf(value.summaryRule) >= 0
        ? value.summaryRule
        : defaults.summaryRule,
      categories: categories,
      stationAssets: stationAssets
    };
  }

  function readMaintenanceSettings() {
    try {
      const serialized = global.localStorage.getItem(MAINTENANCE_SETTINGS_KEY);
      if (serialized === null) return { config: defaultMaintenanceSettings(), error: "" };
      return { config: normalizeMaintenanceSettings(JSON.parse(serialized)), error: "" };
    } catch (error) {
      return {
        config: defaultMaintenanceSettings(),
        error: error.message || "Pengaturan siklus perawatan tidak dapat dibaca."
      };
    }
  }

  function saveMaintenanceSettings(value) {
    const config = normalizeMaintenanceSettings(value);
    try {
      global.localStorage.setItem(MAINTENANCE_SETTINGS_KEY, JSON.stringify(config));
    } catch (error) {
      throw new Error("Pengaturan siklus perawatan gagal disimpan: " + error.message);
    }
    global.dispatchEvent(new CustomEvent("resor-maintenance-settings-change"));
    return config;
  }

  global.ResorSettings = Object.freeze({
    storageKey: STORAGE_KEY,
    modules: Object.freeze(MODULES.map(function (module) { return Object.freeze(Object.assign({}, module)); })),
    frequencies: Object.freeze(Object.keys(FREQUENCIES).map(function (key) {
      return Object.freeze({ key: key, label: FREQUENCIES[key].label });
    })),
    getConfig: getConfig,
    getDefaultConfig: function () { return defaults(); },
    getMasterAssets: getMasterAssets,
    getSummary: getSummary,
    calculateTargets: calculateTargets,
    getUser: getUser,
    hasModuleAccess: hasModuleAccess,
    saveConfig: saveConfig
  });
  global.ResorMaintenanceSettings = Object.freeze({
    storageKey: MAINTENANCE_SETTINGS_KEY,
    stations: Object.freeze(MAINTENANCE_STATIONS.map(function (station) {
      return Object.freeze(Object.assign({}, station));
    })),
    categories: Object.freeze(MAINTENANCE_CATEGORIES.map(function (category) {
      return Object.freeze(Object.assign({}, category));
    })),
    cycles: Object.freeze(MAINTENANCE_CYCLES.slice()),
    getDefault: defaultMaintenanceSettings,
    normalize: normalizeMaintenanceSettings,
    read: readMaintenanceSettings,
    get: function () { return readMaintenanceSettings().config; },
    save: saveMaintenanceSettings
  });
}(window));
