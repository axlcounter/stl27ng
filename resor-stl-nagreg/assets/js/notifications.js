(function (global) {
  "use strict";

  const DEFAULT_DURATION = 3800;
  const tones = {
    info: { background: "#eff6ff", border: "#bfdbfe", text: "#1e3a8a" },
    success: { background: "#f0fdf4", border: "#bbf7d0", text: "#14532d" },
    warning: { background: "#fffbeb", border: "#fcd34d", text: "#1f2937" },
    error: { background: "#fef2f2", border: "#fecaca", text: "#7f1d1d" }
  };
  let toast = null;
  let messageElement = null;
  let timer = null;

  function hide() {
    if (timer !== null) {
      global.clearTimeout(timer);
      timer = null;
    }
    if (!toast) return;
    toast.hidden = true;
    toast.style.display = "none";
  }

  function createToast() {
    toast = global.document.createElement("div");
    toast.setAttribute("data-resor-toast", "");
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.setAttribute("aria-atomic", "true");
    toast.hidden = true;
    Object.assign(toast.style, {
      position: "fixed",
      top: "1rem",
      left: "50%",
      transform: "translateX(-50%)",
      zIndex: "10000",
      display: "none",
      alignItems: "flex-start",
      gap: "0.75rem",
      width: "max-content",
      maxWidth: "calc(100vw - 2rem)",
      boxSizing: "border-box",
      padding: "0.75rem 1rem",
      border: "1px solid",
      borderRadius: "0.5rem",
      boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
      font: "inherit",
      fontSize: "0.875rem",
      lineHeight: "1.25rem"
    });

    messageElement = global.document.createElement("p");
    Object.assign(messageElement.style, {
      flex: "1 1 auto",
      minWidth: "0",
      margin: "0",
      whiteSpace: "pre-line",
      overflowWrap: "anywhere"
    });

    const closeButton = global.document.createElement("button");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Tutup notifikasi");
    closeButton.textContent = "×";
    Object.assign(closeButton.style, {
      flex: "0 0 auto",
      margin: "-0.125rem -0.25rem 0 0",
      padding: "0 0.25rem",
      border: "0",
      borderRadius: "0.25rem",
      background: "transparent",
      color: "inherit",
      font: "inherit",
      fontSize: "1.25rem",
      lineHeight: "1",
      cursor: "pointer"
    });
    closeButton.addEventListener("click", hide);
    toast.append(messageElement, closeButton);
    global.document.body.appendChild(toast);
  }

  function show(message, type, duration) {
    const text = message == null ? "" : String(message);
    if (!text.trim()) return;

    if (!toast || !toast.isConnected) createToast();
    hide();

    const tone = tones[type] || tones.info;
    messageElement.textContent = text;
    toast.style.backgroundColor = tone.background;
    toast.style.borderColor = tone.border;
    toast.style.color = tone.text;
    toast.setAttribute("role", type === "warning" || type === "error" ? "alert" : "status");
    toast.setAttribute("aria-live", type === "warning" || type === "error" ? "assertive" : "polite");
    toast.hidden = false;
    toast.style.display = "flex";

    const timeout = Number.isFinite(duration) ? Math.max(0, duration) : DEFAULT_DURATION;
    timer = global.setTimeout(hide, timeout);
  }

  global.ResorNotifications = Object.freeze({ show: show, hide: hide });
}(window));
