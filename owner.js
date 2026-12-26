(function () {
  var session = null;
  var cachedItems = [];
  var cachedPhoto = "";

  function safeSrc(src) {
    var s = String(src || "").trim();
    if (/^https:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
    return "";
  }

  function setMsg(id, text, type) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = "msg" + (type ? " " + type : "");
  }

  function switchTab(name) {
    ["catalog", "orders", "settings"].forEach(function (t) {
      document.getElementById("tab-" + t).classList.toggle("hidden", t !== name);
      document.getElementById("tab-" + t + "-btn").classList.toggle("active", t === name);
    });
  }

  document.getElementById("tab-catalog-btn").onclick = function () { switchTab("catalog"); };
  document.getElementById("tab-orders-btn").onclick = function () { switchTab("orders"); };
  document.getElementById("tab-settings-btn").onclick = function () { switchTab("settings"); };

  document.getElementById("lock-btn").onclick = function () {
    session = null;
    cachedItems = [];
    document.getElementById("portal").classList.add("hidden");
    document.getElementById("login-card").classList.remove("hidden");
  };

  document.getElementById("item-file").addEventListener("change", function () {
    var file = this.files && this.files[0];
    var img = document.getElementById("item-preview");
    if (!file) {
      cachedPhoto = "";
      img.style.display = "none";
      return;
    }
    GNT.compressImageFile(file, 900, 0.82).then(function (dataUrl) {
      cachedPhoto = dataUrl;
      img.src = dataUrl;
      img.style.display = "block";
    }).catch(function (err) {
      setMsg("save-msg", err.message || "Could not read photo.", "err");
    });
  });

  function renderCatalog(items) {
    var el = document.getElementById("catalog-list");
    el.textContent = "";
    if (!items || !items.length) {
      el.textContent = "No catalog items yet.";
      return;
    }
    items.forEach(function (it) {
      var row = document.createElement("div");
      row.className = "order-row";
      var strong = document.createElement("strong");
      strong.textContent = it.name || "";
      row.appendChild(strong);
      row.appendChild(document.createTextNode(" - " + Number(it.price || 0).toLocaleString()));
      if (it.description) {
        var desc = document.createElement("div");
        desc.textContent = it.description;
        row.appendChild(desc);
      }
      var src = safeSrc(it.imageUrl);
      if (src) {
        var img = document.createElement("img");
        img.src = src;
        img.alt = it.name || "Item";
        row.appendChild(img);
      }
      el.appendChild(row);
    });
  }

  function renderOrders(orders) {
    var el = document.getElementById("orders-list");
    el.textContent = "";
    if (!orders || !orders.length) {
      el.textContent = "No orders yet.";
      return;
    }
    orders.forEach(function (o) {
      var row = document.createElement("div");
      row.className = "order-row";
      var strong = document.createElement("strong");
      strong.textContent = o.orderId || "";
      row.appendChild(strong);
      row.appendChild(document.createTextNode(" - " + (o.customerName || "") + " (" + (o.customerPhone || "") + ")"));
      row.appendChild(document.createElement("br"));
      row.appendChild(document.createTextNode(
        (o.itemName || "") + " x " + Number(o.qty || 1) + " = " +
        Number(o.total || 0).toLocaleString() + " [" + (o.status || "NEW") + "]"
      ));
      if (o.notes) {
        var notes = document.createElement("div");
        notes.textContent = "Notes: " + o.notes;
        row.appendChild(notes);
      }
      var src = safeSrc(o.orderPhoto);
      if (src) {
        var img = document.createElement("img");
        img.src = src;
        img.alt = "Order reference photo";
        row.appendChild(img);
      }
      el.appendChild(row);
    });
  }

  document.getElementById("login-btn").onclick = function () {
    var clientId = document.getElementById("login-client").value.trim();
    var licenseKey = document.getElementById("login-license").value.trim();
    var pin = document.getElementById("login-pin").value.trim();
    if (!clientId || !licenseKey || !pin) {
      setMsg("login-msg", "Enter Client ID, License Key, and PIN.", "err");
      return;
    }
    var btn = document.getElementById("login-btn");
    btn.disabled = true;
    setMsg("login-msg", "Signing in...", "");

    GNT.apiPost({
      action: "owner_login",
      clientId: clientId,
      licenseKey: licenseKey,
      pin: pin
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("login-msg", (res && res.error) || "Sign in failed.", "err");
        return;
      }
      session = { clientId: clientId, licenseKey: licenseKey, pin: pin };
      var b = res.business || {};
      document.getElementById("login-card").classList.add("hidden");
      document.getElementById("portal").classList.remove("hidden");
      document.getElementById("owner-biz").textContent = b.name || clientId;
      document.getElementById("owner-meta").textContent =
        "Client: " + (b.clientId || clientId) + " | License: " + (b.licenseKey || licenseKey);
      document.getElementById("storefront-a").href =
        GNT.portalUrl("customer", { client: b.clientId || clientId });

      document.getElementById("set-name").value = b.name || "";
      document.getElementById("set-phone").value = b.phone || "";
      document.getElementById("set-tagline").value = b.tagline || "";

      cachedItems = res.items || [];
      renderCatalog(cachedItems);
      renderOrders(res.orders || []);
    }).catch(function (err) {
      setMsg("login-msg", (err && err.message) || "Network error.", "err");
    }).finally(function () {
      btn.disabled = false;
    });
  };

  document.getElementById("save-item-btn").onclick = function () {
    if (!session) return;
    var name = document.getElementById("item-name").value.trim();
    if (!name) {
      setMsg("save-msg", "Item name is required.", "err");
      return;
    }
    var btn = document.getElementById("save-item-btn");
    btn.disabled = true;
    setMsg("save-msg", "Saving item...", "");

    var urlVal = document.getElementById("item-url").value.trim();
    var photoPromise = cachedPhoto
      ? Promise.resolve(cachedPhoto)
      : GNT.resolvePhoto({
          fileInput: document.getElementById("item-file"),
          urlInput: document.getElementById("item-url"),
          onStatus: function (t) { setMsg("save-msg", t, ""); }
        });

    photoPromise.then(function (imageUrl) {
      return GNT.apiPost({
        action: "owner_saveCatalogItem",
        clientId: session.clientId,
        licenseKey: session.licenseKey,
        pin: session.pin,
        name: name,
        price: Number(document.getElementById("item-price").value || 0),
        imageUrl: imageUrl || urlVal,
        description: document.getElementById("item-desc").value.trim()
      });
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("save-msg", (res && res.error) || "Save failed.", "err");
        return;
      }
      setMsg("save-msg", "Saved and live for customers.", "ok");
      document.getElementById("item-name").value = "";
      document.getElementById("item-price").value = "";
      document.getElementById("item-file").value = "";
      document.getElementById("item-url").value = "";
      document.getElementById("item-desc").value = "";
      document.getElementById("item-preview").style.display = "none";
      cachedPhoto = "";
      cachedItems.unshift(res.item);
      renderCatalog(cachedItems);
    }).catch(function (err) {
      setMsg("save-msg", (err && err.message) || "Failed to save item.", "err");
    }).finally(function () {
      btn.disabled = false;
    });
  };

  document.getElementById("save-settings-btn").onclick = function () {
    if (!session) return;
    var btn = document.getElementById("save-settings-btn");
    btn.disabled = true;
    setMsg("settings-msg", "Saving...", "");
    GNT.apiPost({
      action: "owner_saveSettings",
      clientId: session.clientId,
      licenseKey: session.licenseKey,
      pin: session.pin,
      name: document.getElementById("set-name").value.trim(),
      phone: document.getElementById("set-phone").value.trim(),
      tagline: document.getElementById("set-tagline").value.trim()
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("settings-msg", (res && res.error) || "Save failed.", "err");
        return;
      }
      document.getElementById("owner-biz").textContent = res.business.name || session.clientId;
      setMsg("settings-msg", "Settings saved.", "ok");
    }).catch(function (err) {
      setMsg("settings-msg", (err && err.message) || "Network error.", "err");
    }).finally(function () {
      btn.disabled = false;
    });
  };
})();
