(function (global) {
  "use strict";

  function isGoogleLoginRedirect(response, text) {
    return /accounts\.google\.com|\/signin\//i.test(String(response.url || "")) ||
      (response.redirected && /accounts\.google\.com|sign in|authorization required/i.test(text));
  }

  function describeHttpError(status, data) {
    if (status === 401) {
      return "Apps Script menolak akses (HTTP 401). Periksa otorisasi dan akses deployment Web App.";
    }
    if (status === 403) {
      return "Apps Script melarang akses (HTTP 403). Periksa Execute as dan Who has access pada deployment Web App.";
    }
    return data && data.error
      ? String(data.error)
      : "Apps Script merespons HTTP " + status + ".";
  }

  async function request(url, options, operation) {
    let response;
    try {
      response = await global.fetch(url, options || {});
    } catch (error) {
      const cause = error && error.message ? " Detail browser: " + error.message : "";
      throw new Error(
        "Tidak dapat membaca respons Apps Script untuk " + operation +
        ". Browser melaporkan gagal fetch; kemungkinan CORS, jaringan, atau redirect otorisasi Google. " +
        "Periksa akses deployment Web App /exec." + cause + " Sesi aplikasi tidak diubah."
      );
    }

    let text;
    try {
      text = await response.text();
    } catch (error) {
      throw new Error("Respons Apps Script untuk " + operation + " gagal dibaca: " + error.message);
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      const contentType = response.headers.get("content-type") || "";
      const looksLikeHtml = /text\/html/i.test(contentType) || /^\s*(?:<!doctype html|<html\b)/i.test(text);
      if (isGoogleLoginRedirect(response, text) || looksLikeHtml) {
        throw new Error(
          "Apps Script mengembalikan halaman HTML/login, bukan JSON untuk " + operation +
          " (HTTP " + response.status + "). Periksa otorisasi dan akses deployment Web App."
        );
      }
      throw new Error(
        "Respons Apps Script untuk " + operation + " bukan JSON yang valid (HTTP " +
        response.status + ")."
      );
    }

    if (!response.ok) throw new Error(describeHttpError(response.status, data));
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Struktur JSON Apps Script untuk " + operation + " tidak valid.");
    }
    if (data.ok !== true) {
      throw new Error(data.error ? String(data.error) : "Apps Script menolak " + operation + ".");
    }
    return data;
  }

  global.ResorAppsScriptApi = Object.freeze({ request: request });
}(window));
