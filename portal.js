(function () {
  "use strict";

  var DEFAULT_API_URL =
    "https://script.google.com/macros/s/AKfycbzzmCYAdPNygM99zAOabtkYBUdY7xM-amw_xQoSY_3pDGYrzbe0BWpatmlju1BuhyS-/exec";

  function getApiUrl() {
    var saved = "";
    try {
      saved = (window.localStorage && localStorage.getItem("GNT_API_URL")) || "";
    } catch (_) {
      saved = "";
    }
    var candidate = (saved || window.GNT_API_URL || DEFAULT_API_URL || "").trim();
    return candidate || DEFAULT_API_URL;
  }

  function setApiUrl(url) {
    var clean = String(url || "").trim();
    window.GNT_API_URL = clean;
    try {
      if (window.localStorage) {
        if (clean) localStorage.setItem("GNT_API_URL", clean);
        else localStorage.removeItem("GNT_API_URL");
      }
    } catch (_) {}
  }

  function getAdminKey() {
    try {
      return (window.sessionStorage && sessionStorage.getItem("GNT_ADMIN_KEY")) || "";
    } catch (_) {
      return "";
    }
  }

  function setAdminKey(key) {
    try {
      if (window.sessionStorage) {
        if (key) sessionStorage.setItem("GNT_ADMIN_KEY", String(key));
        else sessionStorage.removeItem("GNT_ADMIN_KEY");
      }
    } catch (_) {}
  }

  async function postPortal(action, payload) {
    var actionName = typeof action === "string" ? action : (payload && payload.action) || "";
    var body = Object.assign({}, payload || {}, { action: actionName });
    var url = getApiUrl();

    var res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow"
    });

    var rawText = await res.text();
    var data;
    try {
      data = JSON.parse(rawText);
    } catch (_) {
      throw new Error("Non-JSON response (HTTP " + res.status + "): " + rawText.slice(0, 180));
    }

    if (!res.ok || (data && data.ok === false)) {
      throw new Error((data && data.error) || ("Request failed (HTTP " + res.status + ")"));
    }
    return data;
  }

  async function pingPortal() {
    var url = getApiUrl();
    var sep = url.indexOf("?") === -1 ? "?" : "&";
    var res = await fetch(url + sep + "action=ping", {
      method: "GET",
      redirect: "follow"
    });
    var rawText = await res.text();
    try {
      return JSON.parse(rawText);
    } catch (_) {
      throw new Error("Ping failed (HTTP " + res.status + "): " + rawText.slice(0, 180));
    }
  }

  var GNTBridge = window.GNT || {};
  GNTBridge.DEFAULT_API_URL = DEFAULT_API_URL;
  GNTBridge.getApiUrl = getApiUrl;
  GNTBridge.setApiUrl = setApiUrl;
  GNTBridge.getAdminKey = getAdminKey;
  GNTBridge.setAdminKey = setAdminKey;
  GNTBridge.ping = pingPortal;
  GNTBridge.apiPost = function (action, payload) {
    return postPortal(action, payload);
  };

  window.GNT = GNTBridge;
  window.DEFAULT_API_URL = DEFAULT_API_URL;
  window.GNTPortal = {
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl,
    getAdminKey: getAdminKey,
    setAdminKey: setAdminKey,
    post: postPortal,
    ping: pingPortal
  };
})();
