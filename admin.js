(function () {
  var ADMIN_KEY_STORAGE = "gnt_admin_access_code";
  var currentAdminKey = "";

  function byId(id) {
    return document.getElementById(id);
  }

  function setStatus(id, text, type) {
    var el = byId(id);
    if (!el) return;
    el.textContent = text || "";
    el.className = "status-msg" + (type ? " " + type : "");
  }

  function callAdminApi(action, payload) {
    var body = Object.assign(
      { action: action, adminKey: currentAdminKey },
      payload || {}
    );
    if (typeof GNT !== "undefined" && typeof GNT.apiPost === "function") {
      return GNT.apiPost(body);
    }
    return Promise.reject(new Error("GNT.apiPost is not available. Check portal.js."));
  }

  function slugifyClientId(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
  }

  function copyText(value, msgId, label) {
    var text = String(value || "");
    if (!text) return;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        setStatus(msgId, (label || "Value") + " copied to clipboard.", "ok");
      }).catch(function () {
        fallbackCopy(text, msgId, label);
      });
    } else {
      fallbackCopy(text, msgId, label);
    }
  }

  function fallbackCopy(text, msgId, label) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      setStatus(msgId, (label || "Value") + " copied to clipboard.", "ok");
    } catch (e) {
      setStatus(msgId, "Could not copy automatically: " + text, "err");
    }
    document.body.removeChild(ta);
  }

  function renderConsultLink(url) {
    var wrap = byId("consult-wrap");
    if (!wrap) return;
    wrap.textContent = "";

    var clean = String(url || "").trim();
    if (!/^https?:\/\//i.test(clean)) return;

    var sep = document.createTextNode(" | ");
    var a = document.createElement("a");
    a.href = clean;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Support Link";
    wrap.appendChild(sep);
    wrap.appendChild(a);
  }

  function populateDevSettings(settings) {
    var dev = settings || {};
    if (byId("dev-prefix")) byId("dev-prefix").value = dev.licensePrefix || "GNT";
    if (byId("dev-sheet-mode") && dev.sheetMode) {
      byId("dev-sheet-mode").value = dev.sheetMode;
    }
    if (byId("dev-consult-url")) byId("dev-consult-url").value = dev.consultUrl || "";
    renderConsultLink(dev.consultUrl || "");
  }

  function renderTenants(tenants) {
    var tbody = byId("tenants-body");
    if (!tbody) return;
    tbody.textContent = "";

    var list = Array.isArray(tenants) ? tenants : [];
    if (!list.length) {
      var emptyTr = document.createElement("tr");
      var emptyTd = document.createElement("td");
      emptyTd.colSpan = 7;
      emptyTd.textContent = "No registered clients yet.";
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
      return;
    }

    list.forEach(function (t) {
      var cid = String(t.clientId || t.id || "");
      var licenseKey = String(t.licenseKey || "");
      var status = String(t.status || "ACTIVE");

      var tr = document.createElement("tr");

      function addCell(text) {
        var td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
        return td;
      }

      addCell(cid);
      addCell(t.businessName || t.name || "");
      addCell(t.email || "");
      addCell(licenseKey);
      addCell(t.expiryDate || t.expiry || "");
      addCell(status);

      var actionTd = document.createElement("td");
      actionTd.className = "row";

      var copyIdBtn = document.createElement("button");
      copyIdBtn.type = "button";
      copyIdBtn.textContent = "Copy ID";
      copyIdBtn.addEventListener("click", function () {
        copyText(cid, "create-msg", "Client ID");
      });

      var copyKeyBtn = document.createElement("button");
      copyKeyBtn.type = "button";
      copyKeyBtn.textContent = "Copy Key";
      copyKeyBtn.addEventListener("click", function () {
        copyText(licenseKey, "create-msg", "License Key");
      });

      var toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      var nextStatus = status.toUpperCase() === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
      toggleBtn.textContent = nextStatus === "ACTIVE" ? "Activate" : "Suspend";
      toggleBtn.addEventListener("click", function () {
        toggleBtn.disabled = true;
        callAdminApi("admin_setTenantStatus", {
          clientId: cid,
          status: nextStatus
        }).then(function (res) {
          if (!res || !res.ok) {
            setStatus("create-msg", (res && res.error) || "Could not update status.", "err");
            return;
          }
          setStatus("create-msg", cid + " set to " + nextStatus + ".", "ok");
          loadRegistry();
        }).catch(function (err) {
          setStatus("create-msg", (err && err.message) || "Status update failed.", "err");
        }).finally(function () {
          toggleBtn.disabled = false;
        });
      });

      actionTd.appendChild(copyIdBtn);
      actionTd.appendChild(copyKeyBtn);
      actionTd.appendChild(toggleBtn);
      tr.appendChild(actionTd);

      tbody.appendChild(tr);
    });
  }

  function loadRegistry() {
    var keyInput = byId("admin-key");
    var typedKey = keyInput ? keyInput.value.trim() : "";
    if (typedKey) currentAdminKey = typedKey;

    if (!currentAdminKey) {
      setStatus("overview-status", "Enter Developer Access Code first.", "err");
      return;
    }

    var loadBtn = byId("load-btn");
    if (loadBtn) loadBtn.disabled = true;
    setStatus("overview-status", "Loading registry...", "");

    callAdminApi("admin_registryOverview", {})
      .then(function (res) {
        if (!res || !res.ok) {
          setStatus("overview-status", (res && res.error) || "Access denied.", "err");
          return;
        }
        try {
          sessionStorage.setItem(ADMIN_KEY_STORAGE, currentAdminKey);
        } catch (e) {}

        populateDevSettings(res.devSettings || res.settings || {});
        renderTenants(res.tenants || res.clients || []);
        var count = (res.tenants || res.clients || []).length;
        setStatus("overview-status", "Registry loaded (" + count + " clients).", "ok");
      })
      .catch(function (err) {
        setStatus("overview-status", (err && err.message) || "Failed to load registry.", "err");
      })
      .finally(function () {
        if (loadBtn) loadBtn.disabled = false;
      });
  }

  function saveDevSettings() {
    if (!currentAdminKey) {
      setStatus("dev-msg", "Unlock the registry first.", "err");
      return;
    }

    var newCode = byId("dev-new-code") ? byId("dev-new-code").value.trim() : "";
    var payload = {
      devSettings: {
        licensePrefix: byId("dev-prefix") ? byId("dev-prefix").value.trim() : "GNT",
        sheetMode: byId("dev-sheet-mode") ? byId("dev-sheet-mode").value : "AUTO_GENERATED_SHEET",
        consultUrl: byId("dev-consult-url") ? byId("dev-consult-url").value.trim() : ""
      },
      newAccessCode: newCode
    };

    var btn = byId("save-dev-btn");
    if (btn) btn.disabled = true;
    setStatus("dev-msg", "Saving...", "");

    callAdminApi("admin_saveDevSettings", payload)
      .then(function (res) {
        if (!res || !res.ok) {
          setStatus("dev-msg", (res && res.error) || "Could not save settings.", "err");
          return;
        }
        if (newCode) {
          currentAdminKey = newCode;
          try {
            sessionStorage.setItem(ADMIN_KEY_STORAGE, currentAdminKey);
          } catch (e) {}
          if (byId("admin-key")) byId("admin-key").value = currentAdminKey;
          if (byId("dev-new-code")) byId("dev-new-code").value = "";
        }
        renderConsultLink(payload.devSettings.consultUrl);
        setStatus("dev-msg", "Developer settings saved.", "ok");
      })
      .catch(function (err) {
        setStatus("dev-msg", (err && err.message) || "Save failed.", "err");
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  function createTenant() {
    if (!currentAdminKey) {
      setStatus("create-msg", "Unlock the registry first.", "err");
      return;
    }

    var name = byId("new-name") ? byId("new-name").value.trim() : "";
    if (!name) {
      setStatus("create-msg", "Business / Organization Name is required.", "err");
      return;
    }

    var rawCid = byId("new-cid") ? byId("new-cid").value.trim() : "";
    var clientId = rawCid || slugifyClientId(name);
    var tenant = {
      clientId: clientId,
      businessName: name,
      email: byId("new-email") ? byId("new-email").value.trim() : "",
      phone: byId("new-phone") ? byId("new-phone").value.trim() : "",
      pin: byId("new-pin") ? byId("new-pin").value.trim() : "1234",
      expiryDate: byId("new-expiry") ? byId("new-expiry").value : ""
    };

    var btn = byId("create-tenant-btn");
    if (btn) btn.disabled = true;
    setStatus("create-msg", "Provisioning client and license...", "");

    callAdminApi("admin_createTenant", { tenant: tenant })
      .then(function (res) {
        if (!res || !res.ok) {
          setStatus("create-msg", (res && res.error) || "Could not create client.", "err");
          return;
        }
        var createdId = res.clientId || clientId;
        var key = res.licenseKey || "";
        setStatus(
          "create-msg",
          "Created " + createdId + (key ? " | License Key: " + key : ""),
          "ok"
        );
        ["new-cid", "new-name", "new-email", "new-phone", "new-expiry"].forEach(function (id) {
          if (byId(id)) byId(id).value = "";
        });
        loadRegistry();
      })
      .catch(function (err) {
        setStatus("create-msg", (err && err.message) || "Provisioning failed.", "err");
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (byId("load-btn")) byId("load-btn").addEventListener("click", loadRegistry);
    if (byId("save-dev-btn")) byId("save-dev-btn").addEventListener("click", saveDevSettings);
    if (byId("create-tenant-btn")) byId("create-tenant-btn").addEventListener("click", createTenant);

    if (byId("admin-key")) {
      byId("admin-key").addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          loadRegistry();
        }
      });
    }

    try {
      var saved = sessionStorage.getItem(ADMIN_KEY_STORAGE);
      if (saved) {
        currentAdminKey = saved;
        if (byId("admin-key")) byId("admin-key").value = saved;
        loadRegistry();
      }
    } catch (e) {}
  });
})();
