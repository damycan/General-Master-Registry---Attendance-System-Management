(function () {
  function slugify(v) {
    return String(v || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function getAdminKey() {
    var el = document.getElementById("admin-key");
    return (el && el.value.trim()) || (window.GNT && GNT.CFG && GNT.CFG.ADMIN_KEY) || "";
  }

  function setMsg(id, text, isErr) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = "status-msg " + (isErr ? "err" : "ok");
  }

  function cell(text) {
    var td = document.createElement("td");
    td.textContent = text == null ? "" : String(text);
    return td;
  }

  var ownerLink = document.getElementById("owner-portal-link");
  if (ownerLink && window.GNT && typeof GNT.portalUrl === "function") {
    ownerLink.href = GNT.portalUrl("owner");
  }

  function renderRow(t, adminKey) {
    var nextStatus = t.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    var tr = document.createElement("tr");

    tr.appendChild(cell(t.clientId));
    tr.appendChild(cell(t.name));
    tr.appendChild(cell(t.email || ""));

    var codeTd = document.createElement("td");
    var codeEl = document.createElement("code");
    codeEl.textContent = t.licenseKey || "";
    codeTd.appendChild(codeEl);
    tr.appendChild(codeTd);

    tr.appendChild(cell(t.expiryDate || "-"));
    tr.appendChild(cell(t.status));

    var actionTd = document.createElement("td");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = nextStatus === "SUSPENDED" ? "Suspend" : "Activate";
    btn.onclick = function () {
      btn.disabled = true;
      GNT.apiPost({
        action: "admin_setTenantStatus",
        adminKey: adminKey,
        clientId: t.clientId,
        status: nextStatus
      }).then(function (upd) {
        if (!upd || !upd.ok) {
          setMsg("overview-status", (upd && upd.error) || "Status update failed.", true);
          btn.disabled = false;
          return;
        }
        loadOverview();
      }).catch(function (err) {
        setMsg("overview-status", (err && err.message) || "Network error.", true);
        btn.disabled = false;
      });
    };
    actionTd.appendChild(btn);
    tr.appendChild(actionTd);

    return tr;
  }

  function loadOverview() {
    var adminKey = getAdminKey();
    if (!adminKey) {
      setMsg("overview-status", "Enter Developer Access Code first.", true);
      return;
    }
    var btn = document.getElementById("load-btn");
    btn.disabled = true;
    setMsg("overview-status", "Loading registry...", false);

    GNT.apiGet("admin_overview", { adminKey: adminKey }).then(function (data) {
      if (!data || !data.ok) {
        setMsg("overview-status", (data && data.error) || "Unauthorized", true);
        return;
      }
      var s = data.settings || {};
      document.getElementById("dev-prefix").value = s.licensePrefix || "GNT";
      document.getElementById("dev-sheet-mode").value = s.defaultSheetMode || "AUTO_GENERATED_SHEET";
      document.getElementById("dev-consult-url").value = s.consultationUrl || "";

      var consultWrap = document.getElementById("consult-wrap");
      consultWrap.textContent = "";
      if (s.consultationUrl) {
        consultWrap.appendChild(document.createTextNode(" | "));
        var a = document.createElement("a");
        a.href = s.consultationUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "Consultation";
        consultWrap.appendChild(a);
      }

      var tbody = document.getElementById("tenants-body");
      tbody.textContent = "";
      var tenants = data.tenants || [];
      for (var i = 0; i < tenants.length; i++) {
        tbody.appendChild(renderRow(tenants[i], adminKey));
      }
      setMsg("overview-status", "Loaded " + tenants.length + " client(s).", false);
    }).catch(function (err) {
      setMsg("overview-status", (err && err.message) || "Failed to load registry.", true);
    }).finally(function () {
      btn.disabled = false;
    });
  }

  document.getElementById("load-btn").onclick = loadOverview;

  document.getElementById("save-dev-btn").onclick = function () {
    var adminKey = getAdminKey();
    if (!adminKey) {
      setMsg("dev-msg", "Enter Developer Access Code first.", true);
      return;
    }
    var btn = document.getElementById("save-dev-btn");
    btn.disabled = true;
    setMsg("dev-msg", "Saving settings...", false);

    var newCode = document.getElementById("dev-new-code").value.trim();
    GNT.apiPost({
      action: "admin_saveDevSettings",
      adminKey: adminKey,
      licensePrefix: document.getElementById("dev-prefix").value.trim(),
      defaultSheetMode: document.getElementById("dev-sheet-mode").value,
      consultationUrl: document.getElementById("dev-consult-url").value.trim(),
      newDevCode: newCode
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("dev-msg", (res && res.error) || "Save failed.", true);
        return;
      }
      if (newCode) {
        document.getElementById("admin-key").value = newCode;
        document.getElementById("dev-new-code").value = "";
      }
      setMsg("dev-msg", "Developer settings saved.", false);
    }).catch(function (err) {
      setMsg("dev-msg", (err && err.message) || "Network error.", true);
    }).finally(function () {
      btn.disabled = false;
    });
  };

  document.getElementById("create-tenant-btn").onclick = function () {
    var adminKey = getAdminKey();
    var name = document.getElementById("new-name").value.trim();
    var rawCid = document.getElementById("new-cid").value.trim();
    var clientId = slugify(rawCid || name);

    if (!adminKey) {
      setMsg("create-msg", "Developer Access Code is required.", true);
      return;
    }
    if (!name || !clientId) {
      setMsg("create-msg", "Business / Organization Name is required.", true);
      return;
    }

    var btn = document.getElementById("create-tenant-btn");
    btn.disabled = true;
    setMsg("create-msg", "Provisioning client...", false);

    GNT.apiPost({
      action: "admin_createTenant",
      adminKey: adminKey,
      clientId: clientId,
      name: name,
      email: document.getElementById("new-email").value.trim(),
      phone: document.getElementById("new-phone").value.trim(),
      pin: document.getElementById("new-pin").value.trim(),
      expiryDate: document.getElementById("new-expiry").value.trim()
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("create-msg", (res && res.error) || "Failed to create client.", true);
        return;
      }
      setMsg("create-msg", "Provisioned " + res.tenant.clientId + " - Key: " + res.tenant.licenseKey, false);
      document.getElementById("new-cid").value = "";
      document.getElementById("new-name").value = "";
      loadOverview();
    }).catch(function (err) {
      setMsg("create-msg", (err && err.message) || "Network error.", true);
    }).finally(function () {
      btn.disabled = false;
    });
  };
})();
