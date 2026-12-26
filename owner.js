(function () {
  var ACTIVATION_KEY = "gnt_device_activation";
  var SESSION_KEY = "gnt_owner_session_token";

  var currentToken = "";
  var currentClientId = "";
  var itemImageData = "";
  var itemImageName = "";

  function callOwnerApi(action, payload) {
    var body = Object.assign({ action: action }, payload || {});
    if (typeof GNT !== "undefined" && typeof GNT.apiPost === "function") {
      return GNT.apiPost(body);
    }

    return new Promise(function (resolve, reject) {
      if (
        typeof google === "undefined" ||
        !google.script ||
        !google.script.run ||
        typeof google.script.run[action] !== "function"
      ) {
        reject(new Error("API transport unavailable (GNT.apiPost missing)."));
        return;
      }
      var args = payload && Array.isArray(payload.args) ? payload.args : [];
      google.script.run
        .withSuccessHandler(resolve)
        .withFailureHandler(reject)[action].apply(google.script.run, args);
    });
  }

  function getActivation() {
    try {
      return JSON.parse(localStorage.getItem(ACTIVATION_KEY) || "null");
    } catch (e) {
      return null;
    }
  }

  function setActivation(data) {
    localStorage.setItem(ACTIVATION_KEY, JSON.stringify(data));
  }

  function clearActivation() {
    localStorage.removeItem(ACTIVATION_KEY);
  }

  function setMsg(id, text, type) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
    el.className = "msg" + (type ? " " + type : "");
  }

  function setLockView(mode, info) {
    var actCard = document.getElementById("activationCard");
    var pinCard = document.getElementById("pinLockScreen");
    var portal = document.getElementById("portal");
    var bizTitle = document.getElementById("owner-biz");
    var metaEl = document.getElementById("owner-meta");
    var storeLink = document.getElementById("storefront-a");

    if (actCard) actCard.hidden = mode !== "activate";
    if (pinCard) pinCard.hidden = mode !== "pin";
    if (portal) portal.classList.toggle("hidden", mode !== "unlocked");

    if (info) {
      var bizName = info.businessName || info.clientId || "Owner Portal";
      var cid = info.clientId || currentClientId || "";
      if (bizTitle) bizTitle.textContent = bizName;
      if (metaEl) metaEl.textContent = cid ? "Client ID: " + cid : "";
      if (storeLink && cid) {
        storeLink.href = "./store.html?client=" + encodeURIComponent(cid);
      }
    }
  }

  function switchTab(tabName) {
    var tabs = ["catalog", "orders", "settings"];
    tabs.forEach(function (name) {
      var panel = document.getElementById("tab-" + name);
      var btn = document.getElementById("tab-" + name + "-btn");
      if (panel) panel.classList.toggle("hidden", name !== tabName);
      if (btn) btn.classList.toggle("active", name === tabName);
    });
  }

  function renderCatalogList(items) {
    var list = document.getElementById("catalog-list");
    if (!list) return;
    list.textContent = "";

    if (!items || !items.length) {
      list.textContent = "No catalog items yet.";
      return;
    }

    items.forEach(function (item, idx) {
      var row = document.createElement("div");
      row.className = "catalog-card";
      row.style.animationDelay = Math.min(idx * 50, 350) + "ms";

      var title = document.createElement("strong");
      title.textContent = item.name || "Untitled Item";
      row.appendChild(title);

      var meta = document.createElement("div");
      meta.style.fontSize = "13px";
      meta.style.color = "#4b5563";
      meta.textContent = "Price: " + Number(item.price || 0).toLocaleString();
      row.appendChild(meta);

      if (item.description) {
        var desc = document.createElement("div");
        desc.style.fontSize = "13px";
        desc.textContent = item.description;
        row.appendChild(desc);
      }

      if (item.videoUrl) {
        var vid = document.createElement("div");
        vid.style.fontSize = "12px";
        vid.textContent = "Video: " + item.videoUrl;
        row.appendChild(vid);
      }

      list.appendChild(row);
    });
  }

  function renderOrdersList(orders) {
    var list = document.getElementById("orders-list");
    if (!list) return;
    list.textContent = "";

    if (!orders || !orders.length) {
      list.textContent = "No orders yet.";
      return;
    }

    orders.forEach(function (order) {
      var row = document.createElement("div");
      row.className = "order-card";
      row.textContent =
        (order.orderId || "Order") +
        " — " +
        (order.itemName || "Item") +
        " x" +
        (order.qty || 1) +
        " (" +
        (order.fulfillment || "delivery") +
        ") — " +
        (order.customerName || "") +
        " " +
        (order.customerPhone || "");
      list.appendChild(row);
    });
  }

  function loadOwnerDashboard(token) {
    currentToken = token;
    callOwnerApi("owner_dashboard", {
      token: token,
      clientId: currentClientId,
      args: [token]
    }).then(function (res) {
      if (!res || !res.ok) return;

      var biz = res.business || {};
      currentClientId = res.clientId || currentClientId;
      setLockView("unlocked", {
        clientId: currentClientId,
        businessName: biz.name || res.businessName || currentClientId
      });

      var nameEl = document.getElementById("set-name");
      var phoneEl = document.getElementById("set-phone");
      var tagEl = document.getElementById("set-tagline");
      var fulEl = document.getElementById("set-fulfillment");
      if (nameEl) nameEl.value = biz.name || "";
      if (phoneEl) phoneEl.value = biz.phone || "";
      if (tagEl) tagEl.value = biz.tagline || "";
      if (fulEl) fulEl.value = biz.fulfillment || biz.fulfillmentMode || "both";

      renderCatalogList(res.items || []);
      renderOrdersList(res.orders || []);
    }).catch(function () {});
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("tab-catalog-btn").addEventListener("click", function () { switchTab("catalog"); });
    document.getElementById("tab-orders-btn").addEventListener("click", function () { switchTab("orders"); });
    document.getElementById("tab-settings-btn").addEventListener("click", function () { switchTab("settings"); });

    var itemFile = document.getElementById("item-file");
    if (itemFile) {
      itemFile.addEventListener("change", function () {
        var file = this.files && this.files[0];
        var preview = document.getElementById("item-preview");
        if (!file) {
          itemImageData = "";
          itemImageName = "";
          if (preview) preview.style.display = "none";
          return;
        }
        itemImageName = file.name || "item.jpg";
        var reader = new FileReader();
        reader.onload = function (ev) {
          itemImageData = ev.target.result || "";
          if (preview) {
            preview.src = itemImageData;
            preview.style.display = "block";
          }
        };
        reader.readAsDataURL(file);
      });
    }

    var activationForm = document.getElementById("activationForm");
    if (activationForm) {
      activationForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var clientId = document.getElementById("act-client-id").value.trim();
        var licenseKey = document.getElementById("act-license-key").value.trim();
        setMsg("activation-msg", "", "");

        callOwnerApi("owner_activateDevice", {
          clientId: clientId,
          licenseKey: licenseKey,
          args: [clientId, licenseKey]
        }).then(function (res) {
          if (!res || !res.ok) {
            setMsg("activation-msg", (res && res.error) || "Activation failed.", "err");
            return;
          }
          currentClientId = res.clientId || clientId;
          setActivation({
            clientId: currentClientId,
            businessName: res.businessName || currentClientId,
            token: res.activationToken || ""
          });
          var badge = document.getElementById("tenantBadge");
          if (badge) {
            badge.textContent = "Activated: " + currentClientId + " — enter PIN to unlock.";
          }
          setLockView("pin", { clientId: currentClientId, businessName: res.businessName });
        }).catch(function (err) {
          setMsg("activation-msg", (err && err.message) || "Server error.", "err");
        });
      });
    }

    var pinForm = document.getElementById("pinForm");
    if (pinForm) {
      pinForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var pinInput = document.getElementById("ownerPin");
        var pin = pinInput ? pinInput.value : "";
        var act = getActivation() || {};
        setMsg("pinError", "", "");

        callOwnerApi("owner_loginWithPin", {
          pin: pin,
          clientId: act.clientId || "",
          activationToken: act.token || "",
          args: [pin, act.token || ""]
        }).then(function (res) {
          if (!res || !res.ok) {
            if (res && res.needsActivation) {
              clearActivation();
              setLockView("activate");
              return;
            }
            setMsg("pinError", (res && res.error) || "Invalid PIN.", "err");
            return;
          }
          currentToken = res.token;
          currentClientId = res.clientId || act.clientId || "";
          sessionStorage.setItem(SESSION_KEY, res.token);
          if (pinInput) pinInput.value = "";
          setLockView("unlocked", {
            clientId: currentClientId,
            businessName: res.businessName || act.businessName || currentClientId
          });
          loadOwnerDashboard(res.token);
        }).catch(function (err) {
          setMsg("pinError", (err && err.message) || "Server error.", "err");
        });
      });
    }

    var resetActBtn = document.getElementById("reset-activation-btn");
    if (resetActBtn) {
      resetActBtn.addEventListener("click", function () {
        clearActivation();
        sessionStorage.removeItem(SESSION_KEY);
        currentToken = "";
        currentClientId = "";
        setLockView("activate");
      });
    }

    var logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        var token = sessionStorage.getItem(SESSION_KEY) || currentToken;
        sessionStorage.removeItem(SESSION_KEY);
        currentToken = "";
        callOwnerApi("owner_logout", { token: token, args: [token] }).catch(function () {});
        var act = getActivation();
        if (act && act.clientId) {
          setLockView("pin", act);
        } else {
          setLockView("activate");
        }
      });
    }

    var saveItemBtn = document.getElementById("save-item-btn");
    if (saveItemBtn) {
      saveItemBtn.addEventListener("click", function () {
        var name = document.getElementById("item-name").value.trim();
        var price = Number(document.getElementById("item-price").value || 0);
        var urlFallback = document.getElementById("item-url").value.trim();
        var videoUrl = document.getElementById("item-video-url").value.trim();
        var description = document.getElementById("item-desc").value.trim();

        if (!name) {
          setMsg("save-msg", "Item name is required.", "err");
          return;
        }

        callOwnerApi("owner_saveItem", {
          token: currentToken || sessionStorage.getItem(SESSION_KEY) || "",
          clientId: currentClientId,
          item: {
            name: name,
            price: price,
            imageData: itemImageData,
            imageName: itemImageName,
            imageUrl: itemImageData || urlFallback,
            videoUrl: videoUrl,
            description: description
          }
        }).then(function (res) {
          if (!res || !res.ok) {
            setMsg("save-msg", (res && res.error) || "Could not save item.", "err");
            return;
          }
          setMsg("save-msg", "Item saved.", "ok");
          document.getElementById("item-name").value = "";
          document.getElementById("item-price").value = "";
          document.getElementById("item-url").value = "";
          document.getElementById("item-video-url").value = "";
          document.getElementById("item-desc").value = "";
          if (itemFile) itemFile.value = "";
          itemImageData = "";
          itemImageName = "";
          var preview = document.getElementById("item-preview");
          if (preview) preview.style.display = "none";
          loadOwnerDashboard(currentToken || sessionStorage.getItem(SESSION_KEY) || "");
        }).catch(function (err) {
          setMsg("save-msg", (err && err.message) || "Server error.", "err");
        });
      });
    }

    var saveSettingsBtn = document.getElementById("save-settings-btn");
    if (saveSettingsBtn) {
      saveSettingsBtn.addEventListener("click", function () {
        var payload = {
          token: currentToken || sessionStorage.getItem(SESSION_KEY) || "",
          clientId: currentClientId,
          business: {
            name: document.getElementById("set-name").value.trim(),
            phone: document.getElementById("set-phone").value.trim(),
            tagline: document.getElementById("set-tagline").value.trim(),
            fulfillment: document.getElementById("set-fulfillment").value
          }
        };

        callOwnerApi("owner_saveSettings", payload).then(function (res) {
          if (!res || !res.ok) {
            setMsg("settings-msg", (res && res.error) || "Could not save settings.", "err");
            return;
          }
          setMsg("settings-msg", "Settings saved.", "ok");
          setLockView("unlocked", {
            clientId: currentClientId,
            businessName: payload.business.name || currentClientId
          });
        }).catch(function (err) {
          setMsg("settings-msg", (err && err.message) || "Server error.", "err");
        });
      });
    }

    // Initial boot check
    var act = getActivation();
    if (!act || !act.clientId) {
      setLockView("activate");
      return;
    }

    currentClientId = act.clientId;
    var badge = document.getElementById("tenantBadge");
    if (badge) {
      badge.textContent = "Activated: " + act.clientId + " — enter PIN to unlock.";
    }

    var savedSession = sessionStorage.getItem(SESSION_KEY);
    if (!savedSession) {
      setLockView("pin", act);
      return;
    }

    callOwnerApi("owner_verifySession", {
      token: savedSession,
      clientId: act.clientId,
      args: [savedSession]
    }).then(function (res) {
      if (res && res.ok) {
        currentToken = savedSession;
        setLockView("unlocked", {
          clientId: res.clientId || act.clientId,
          businessName: res.businessName || act.businessName || act.clientId
        });
        loadOwnerDashboard(savedSession);
      } else {
        sessionStorage.removeItem(SESSION_KEY);
        setLockView("pin", act);
      }
    }).catch(function () {
      setLockView("pin", act);
    });
  });
})();
