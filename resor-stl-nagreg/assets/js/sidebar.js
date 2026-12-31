(function () {
  "use strict";

  const menuItems = [
    { href: "dashboard.html", label: "Ringkasan", icon: "dashboard", module: "dashboard" },
    {
      href: "work-order.html",
      label: "Work Order",
      icon: "assignment",
      module: "work-order",
      subItems: [
        { href: "status-stasiun.html", label: "Status per Stasiun", icon: "location_on" }
      ]
    },
    { href: "aset-overhaul.html", label: "Aset & Overhaul", icon: "precision_manufacturing", module: "aset-overhaul" },
    { href: "data-gangguan.html", label: "Data Gangguan", icon: "warning", module: "data-gangguan" },
    { href: "ibpr.html", label: "Temuan IBPR", icon: "health_and_safety", module: "ibpr" },
    { href: "peta-wilayah.html", label: "Peta Wilayah", icon: "alt_route", module: "peta-wilayah" },
    { href: "daftar-pekerja.html", label: "Daftar Pekerja", icon: "groups", module: "daftar-pekerja" },
    { href: "DaftarPegawai.html", label: "Sertifikasi DJKA", icon: "badge", module: "sertifikasi" }
  ];
  const sourceSidebar = document.querySelector("[data-app-sidebar]");
  if (!sourceSidebar) return;

  const sourceNav = sourceSidebar.querySelector("[data-app-navigation]");
  if (!sourceNav) return;

  const currentPage = window.location.pathname.split("/").pop();
  const moduleByHref = {
    "dashboard.html": "dashboard",
    "work-order.html": "work-order",
    "status-stasiun.html": "work-order",
    "aset-overhaul.html": "aset-overhaul",
    "data-gangguan.html": "data-gangguan",
    "ibpr.html": "ibpr",
    "peta-wilayah.html": "peta-wilayah",
    "daftar-pekerja.html": "daftar-pekerja",
    "DaftarPegawai.html": "sertifikasi",
    "pengaturan.html": "pengaturan"
  };
  try {
    const deniedModule = window.sessionStorage.getItem("stl_access_denied");
    if (deniedModule) {
      window.sessionStorage.removeItem("stl_access_denied");
      const notice = document.createElement("div");
      notice.className = "fixed left-1/2 top-4 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded border border-light-error bg-light-error-container px-4 py-3 font-body text-body-sm text-light-on-error-container shadow-lg";
      notice.textContent = "Akun ini tidak memiliki izin untuk membuka modul " + deniedModule + ".";
      document.body.prepend(notice);
    }
  } catch (error) {
    console.warn("Pesan penolakan akses tidak dapat ditampilkan:", error);
  }

  function applyResortIdentity(sidebar) {
    const config = window.ResorSettings ? window.ResorSettings.getConfig() : null;
    if (!config) return;
    const title = sidebar.querySelector("p.font-headline.text-title-md");
    const context = sidebar.querySelector("p.font-mono.text-mono-sm");
    if (title) title.textContent = config.resort.name;
    if (context) context.textContent = config.resort.contextLabel + " • " + config.resort.region;
    const mobileHeader = document.querySelector("[data-sidebar-mobile-header]");
    const mobileTitle = mobileHeader && mobileHeader.querySelector("h1");
    if (mobileTitle) mobileTitle.textContent = config.resort.name;
    const mobileContext = mobileHeader && mobileHeader.querySelector("p");
    if (mobileContext) {
      if (!mobileContext.dataset.moduleLabel) mobileContext.dataset.moduleLabel = mobileContext.textContent.trim();
      mobileContext.textContent = [mobileContext.dataset.moduleLabel, config.resort.contextLabel]
        .filter(Boolean).join(" • ");
    }
  }

  function getInitials(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map(function (part) {
      return part.charAt(0);
    }).join("").toUpperCase() || "?";
  }

  function renderProfile(sidebar) {
    const profilePanel = sidebar.querySelector("[data-sidebar-profile]");
    if (!profilePanel) return;

    const user = window.ResorAuth ? window.ResorAuth.getUser() : null;
    const card = document.createElement("div");
    card.className = "flex items-center gap-3 rounded border border-light-on-primary/15 bg-light-inverse-surface/70 p-3";

    const avatar = document.createElement("div");
    avatar.className = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-kai-orange font-label text-label-sm text-on-kai-orange";
    avatar.setAttribute("aria-label", user ? "Profil " + user.nama : "Pengguna tamu");
    avatar.textContent = user ? getInitials(user.nama) : "TA";

    const details = document.createElement("div");
    details.className = "min-w-0";
    const name = document.createElement("p");
    name.className = "truncate font-label text-label-lg text-light-on-primary";
    name.textContent = user ? user.nama : "Tamu";
    const description = document.createElement("p");
    description.className = "truncate font-body text-body-sm text-light-on-primary-container";
    const position = user && (user.jabatan || user.role);
    description.textContent = user
      ? "NIPP " + user.nipp + (position ? " • " + position : "")
      : "Akses baca publik";
    details.append(name, description);
    card.append(avatar, details);

    profilePanel.replaceChildren(card);
    if (user) {
      const logout = document.createElement("button");
      logout.type = "button";
      logout.className = "flex w-full items-center justify-center gap-1.5 rounded bg-light-on-primary/10 px-3 py-2 text-xs font-semibold text-light-on-primary transition-colors hover:bg-light-error";
      const icon = document.createElement("span");
      icon.className = "material-symbols-outlined text-[16px]";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "logout";
      const label = document.createElement("span");
      label.textContent = "Keluar";
      logout.append(icon, label);
      logout.addEventListener("click", function () {
        window.ResorAuth.clearSession();
        if (currentPage === "dashboard.html") {
          window.location.href = "index.html";
        }
      });
      profilePanel.append(logout);
      return;
    }

    const login = document.createElement("a");
    login.href = "index.html";
    login.className = "flex w-full items-center justify-center gap-1.5 rounded bg-light-on-primary/10 px-3 py-2 text-xs font-semibold text-light-on-primary transition-colors hover:bg-light-on-primary/20";
    login.textContent = "Masuk";
    profilePanel.append(login);
  }

  function populateNavigation(nav) {
    nav.replaceChildren();
    const user = window.ResorAuth ? window.ResorAuth.getUser() : null;
    menuItems.forEach(function (item) {
      if (user && window.ResorSettings && !window.ResorSettings.hasModuleAccess(user, item.module)) return;
      const itemContainer = document.createElement("div");
      itemContainer.className = "flex flex-col gap-1";
      const link = document.createElement("a");
      const active = item.href === currentPage;
      link.href = item.href;
      link.className = active
        ? "flex items-center gap-3 rounded bg-kai-orange px-3 py-2.5 font-label text-label-lg text-on-kai-orange"
        : "flex items-center gap-3 rounded px-3 py-2.5 font-label text-label-lg text-light-on-primary/85 transition-colors hover:bg-light-on-primary/10 hover:text-light-on-primary";
      if (active) link.setAttribute("aria-current", "page");
      const icon = document.createElement("span");
      icon.className = "material-symbols-outlined text-[20px]";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = item.icon;
      const label = document.createElement("span");
      label.textContent = item.label;
      link.append(icon, label);
      itemContainer.appendChild(link);

      (item.subItems || []).forEach(function (subItem) {
        const subLink = document.createElement("a");
        const subActive = subItem.href === currentPage;
        subLink.href = subItem.href;
        subLink.className = subActive
          ? "ml-5 flex items-center gap-2 rounded bg-kai-orange px-3 py-2 font-label text-label-sm text-on-kai-orange"
          : "ml-5 flex items-center gap-2 rounded px-3 py-2 font-label text-label-sm text-light-on-primary/75 transition-colors hover:bg-light-on-primary/10 hover:text-light-on-primary";
        if (subActive) subLink.setAttribute("aria-current", "page");
        const subIcon = document.createElement("span");
        subIcon.className = "material-symbols-outlined text-[16px]";
        subIcon.setAttribute("aria-hidden", "true");
        subIcon.textContent = subItem.icon;
        const subLabel = document.createElement("span");
        subLabel.textContent = subItem.label;
        subLink.append(subIcon, subLabel);
        itemContainer.appendChild(subLink);
      });

      nav.appendChild(itemContainer);
    });
  }

  function populateSettingsNavigation(sidebar) {
    const user = window.ResorAuth ? window.ResorAuth.getUser() : null;
    let secondary = sidebar.querySelector("[data-settings-navigation]");
    if (user && window.ResorSettings && !window.ResorSettings.hasModuleAccess(user, "pengaturan")) {
      if (secondary) secondary.remove();
      return;
    }
    if (!secondary) {
      secondary = document.createElement("nav");
      secondary.setAttribute("aria-label", "Pengaturan tambahan");
      secondary.setAttribute("data-settings-navigation", "");
      secondary.className = "mt-1 flex flex-col gap-1 border-t border-light-on-primary/15 pt-4";
      sidebar.querySelector("[data-app-navigation]").insertAdjacentElement("afterend", secondary);
    }
    secondary.replaceChildren();
    const link = document.createElement("a");
    link.href = "pengaturan.html";
    link.className = currentPage === "pengaturan.html"
      ? "flex items-center gap-3 rounded bg-kai-orange px-3 py-2.5 font-label text-label-lg text-on-kai-orange"
      : "flex items-center gap-3 rounded px-3 py-2.5 font-label text-label-lg text-light-on-primary/85 transition-colors hover:bg-light-on-primary/10 hover:text-light-on-primary";
    if (currentPage === "pengaturan.html") link.setAttribute("aria-current", "page");
    const icon = document.createElement("span");
    icon.className = "material-symbols-outlined text-[20px]";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "settings";
    const label = document.createElement("span");
    label.textContent = "Pengaturan";
    link.append(icon, label);
    secondary.appendChild(link);
  }

  function applyModuleLinkVisibility() {
    const user = window.ResorAuth ? window.ResorAuth.getUser() : null;
    if (!user || !window.ResorSettings) return;
    document.querySelectorAll("a[href]").forEach(function (link) {
      const fileName = link.getAttribute("href").split("?")[0].split("/").pop();
      const moduleKey = moduleByHref[fileName];
      if (moduleKey) link.hidden = !window.ResorSettings.hasModuleAccess(user, moduleKey);
    });
  }

  applyResortIdentity(sourceSidebar);
  populateNavigation(sourceNav);
  populateSettingsNavigation(sourceSidebar);
  renderProfile(sourceSidebar);

  const isMobileDrawer = sourceSidebar.hasAttribute("data-mobile-drawer");
  const drawer = isMobileDrawer ? sourceSidebar : sourceSidebar.cloneNode(true);
  if (!isMobileDrawer) {
    drawer.id = "mobile-sidebar";
    drawer.removeAttribute("data-app-sidebar");
    drawer.className = "fixed inset-y-0 left-0 z-40 flex h-screen w-60 shrink-0 -translate-x-full flex-col justify-between bg-light-primary text-light-on-primary transition-transform duration-200 lg:hidden";
    document.body.appendChild(drawer);
  }
  renderProfile(drawer);
  if (drawer !== sourceSidebar) populateSettingsNavigation(drawer);
  applyModuleLinkVisibility();

  drawer.setAttribute("aria-label", "Menu utama Resor STL 2.7");
  const backdrop = document.querySelector("[data-sidebar-backdrop]") || document.createElement("div");
  if (!backdrop.isConnected) {
    backdrop.className = "fixed inset-0 z-30 hidden bg-light-inverse-surface/50 lg:hidden";
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("data-sidebar-backdrop", "");
    document.body.appendChild(backdrop);
  }

  const mobileHeader = document.querySelector("[data-sidebar-mobile-header]");
  let toggle = document.getElementById("menu-toggle");
  if (!toggle && mobileHeader) {
    const backLink = mobileHeader.querySelector('a[aria-label="Kembali ke Ringkasan"]');
    toggle = document.createElement("button");
    toggle.id = "menu-toggle";
    toggle.type = "button";
    toggle.className = backLink
      ? backLink.className
      : "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-light-on-primary hover:bg-light-on-primary/10";
    if (backLink) backLink.replaceWith(toggle);
    else mobileHeader.prepend(toggle);
    const icon = document.createElement("span");
    icon.className = "material-symbols-outlined text-[22px]";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "menu";
    toggle.appendChild(icon);
  }
  if (!toggle) return;

  toggle.setAttribute("aria-label", "Buka navigasi");
  toggle.setAttribute("aria-controls", drawer.id);
  toggle.setAttribute("aria-expanded", "false");

  function closeDrawer() {
    drawer.classList.add("-translate-x-full");
    drawer.classList.remove("translate-x-0");
    backdrop.classList.add("hidden");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Buka navigasi");
  }

  function openDrawer() {
    drawer.classList.remove("-translate-x-full");
    drawer.classList.add("translate-x-0");
    backdrop.classList.remove("hidden");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "Tutup navigasi");
    window.dispatchEvent(new CustomEvent("resor-sidebar-open"));
  }

  toggle.addEventListener("click", function () {
    if (toggle.getAttribute("aria-expanded") === "true") closeDrawer();
    else openDrawer();
  });
  backdrop.addEventListener("click", closeDrawer);
  window.addEventListener("resor-more-open", closeDrawer);
  drawer.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", closeDrawer);
  });
  window.addEventListener("resor-auth-change", function () {
    renderProfile(sourceSidebar);
    if (drawer !== sourceSidebar) renderProfile(drawer);
    populateNavigation(sourceNav);
    populateSettingsNavigation(sourceSidebar);
    if (drawer !== sourceSidebar) {
      populateNavigation(drawer.querySelector("[data-app-navigation]"));
      populateSettingsNavigation(drawer);
    }
    applyModuleLinkVisibility();
  });
  window.addEventListener("storage", function (event) {
    if (event.key === "stl_user") {
      renderProfile(sourceSidebar);
      if (drawer !== sourceSidebar) renderProfile(drawer);
    }
  });
  window.addEventListener("resor-settings-change", function () {
    applyResortIdentity(sourceSidebar);
    if (drawer !== sourceSidebar) applyResortIdentity(drawer);
    populateNavigation(sourceNav);
    populateSettingsNavigation(sourceSidebar);
    if (drawer !== sourceSidebar) {
      populateNavigation(drawer.querySelector("[data-app-navigation]"));
      populateSettingsNavigation(drawer);
    }
    applyModuleLinkVisibility();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeDrawer();
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth >= 1024) closeDrawer();
  });
}());
