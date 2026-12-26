(function () {
  var params = new URLSearchParams(window.location.search);
  var clientId = (params.get("client") || params.get("clientId") || "").trim();
  var catalogItems = [];
  var businessInfo = null;
  var orderPhotoData = "";
  var orderPhotoName = "";

  function safeSrc(src) {
    var s = String(src || "").trim();
    if (/^https:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
    return "";
  }

  function safeVideoUrl(url) {
    var s = String(url || "").trim();
    if (/^https:\/\//i.test(s)) return s;
    return "";
  }

  function setMsg(id, text, type) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = "msg" + (type ? " " + type : "");
  }

  function applyFulfillmentMode(mode) {
    var sel = document.getElementById("order-fulfillment");
    if (!sel) return;
    var normalized = String(mode || "both").toLowerCase();
    var options = Array.prototype.slice.call(sel.options);

    options.forEach(function (opt) {
      var hide = normalized !== "both" && opt.value !== normalized;
      opt.hidden = hide;
      opt.disabled = hide;
    });

    if (normalized === "delivery" || normalized === "pickup") {
      sel.value = normalized;
    } else if (!sel.value) {
      sel.value = "delivery";
    }
  }

  document.getElementById("order-photo").addEventListener("change", function () {
    var file = this.files && this.files[0];
    var preview = document.getElementById("order-photo-preview");
    if (!file) {
      orderPhotoData = "";
      orderPhotoName = "";
      preview.style.display = "none";
      return;
    }
    orderPhotoName = file.name || "order-photo.jpg";
    GNT.compressImageFile(file, 800, 0.8).then(function (dataUrl) {
      orderPhotoData = dataUrl;
      preview.src = dataUrl;
      preview.style.display = "block";
    }).catch(function (err) {
      setMsg("order-msg", (err && err.message) || "Could not read photo.", "err");
    });
  });

  function renderCatalog(items) {
    var grid = document.getElementById("catalog-grid");
    var select = document.getElementById("order-item");
    grid.textContent = "";
    select.textContent = "";

    if (!items || !items.length) {
      grid.textContent = "No items listed yet.";
      var customOpt = document.createElement("option");
      customOpt.value = "custom";
      customOpt.textContent = "Custom Order";
      select.appendChild(customOpt);
      return;
    }

    items.forEach(function (item, idx) {
      var id = item.id || String(idx);
      var price = Number(item.price || 0);
      var card = document.createElement("div");
      card.className = "item";
      card.style.animationDelay = Math.min(idx * 60, 420) + "ms";

      var imgSrc = safeSrc(item.imageUrl);
      if (imgSrc) {
        var img = document.createElement("img");
        img.src = imgSrc;
        img.alt = item.name || "Item";
        img.loading = "lazy";
        card.appendChild(img);
      } else {
        var ph = document.createElement("div");
        ph.style.height = "150px";
        ph.style.background = "#eef2f7";
        ph.style.borderRadius = "8px";
        card.appendChild(ph);
      }

      var title = document.createElement("strong");
      title.textContent = item.name || "";
      card.appendChild(title);

      var priceEl = document.createElement("div");
      priceEl.textContent = price.toLocaleString();
      card.appendChild(priceEl);

      var descEl = document.createElement("div");
      descEl.style.fontSize = "13px";
      descEl.style.color = "#4b5563";
      descEl.style.flex = "1";
      descEl.textContent = item.description || "";
      card.appendChild(descEl);

      var actions = document.createElement("div");
      actions.className = "item-actions";

      var videoHref = safeVideoUrl(item.videoUrl || item.video || "");
      if (videoHref) {
        var videoLink = document.createElement("a");
        videoLink.className = "item-video";
        videoLink.href = videoHref;
        videoLink.target = "_blank";
        videoLink.rel = "noopener noreferrer";
        videoLink.textContent = "Watch Video";
        actions.appendChild(videoLink);
      }

      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Select Item";
      btn.onclick = function () {
        select.value = id;
        var qtyInput = document.getElementById("order-qty");
        if (qtyInput && (!qtyInput.value || Number(qtyInput.value) < 1)) {
          qtyInput.value = "1";
        }
        var orderSection = document.getElementById("order-section") || select;
        orderSection.scrollIntoView({ behavior: "smooth", block: "start" });
        var nameInput = document.getElementById("customer-name");
        if (nameInput) nameInput.focus();
      };
      actions.appendChild(btn);

      card.appendChild(actions);
      grid.appendChild(card);

      var opt = document.createElement("option");
      opt.value = id;
      opt.textContent = (item.name || "") + " - " + price.toLocaleString();
      select.appendChild(opt);
    });
  }

  function loadStore() {
    if (!clientId) {
      document.getElementById("biz-name").textContent = "Missing Storefront Client";
      setMsg("store-status", "Add ?client=YOUR_CLIENT_ID to the URL.", "err");
      applyFulfillmentMode("both");
      return;
    }
    setMsg("store-status", "Loading catalog...", "");
    GNT.apiGet("store_catalog", { client: clientId }).then(function (data) {
      if (!data || !data.ok) {
        document.getElementById("biz-name").textContent = "Store Unavailable";
        setMsg("store-status", (data && data.error) || "Could not load store.", "err");
        return;
      }
      businessInfo = data.business || {};
      document.getElementById("biz-name").textContent = businessInfo.name || clientId;
      document.getElementById("biz-tagline").textContent = businessInfo.tagline || "";
      document.title = (businessInfo.name || clientId) + " - Genesis Net Technologies";
      applyFulfillmentMode(businessInfo.fulfillment || businessInfo.fulfillmentMode || "both");
      catalogItems = data.items || [];
      renderCatalog(catalogItems);
      setMsg("store-status", catalogItems.length + " item(s) available.", "ok");
    }).catch(function (err) {
      setMsg("store-status", (err && err.message) || "Network error.", "err");
    });
  }

  document.getElementById("order-btn").onclick = function () {
    var itemId = document.getElementById("order-item").value;
    var qty = Math.max(1, Number(document.getElementById("order-qty").value || 1));
    var fulfillmentEl = document.getElementById("order-fulfillment");
    var fulfillment = fulfillmentEl ? fulfillmentEl.value : "delivery";
    var customerName = document.getElementById("customer-name").value.trim();
    var customerPhone = document.getElementById("customer-phone").value.trim();
    var notes = document.getElementById("order-notes").value.trim();

    if (!clientId || !customerName || !customerPhone) {
      setMsg("order-msg", "Enter your name and phone/WhatsApp.", "err");
      return;
    }

    var chosen = null;
    for (var i = 0; i < catalogItems.length; i++) {
      if ((catalogItems[i].id || String(i)) === itemId) {
        chosen = catalogItems[i];
        break;
      }
    }
    var itemName = chosen ? chosen.name : "Custom Order";
    var total = chosen ? Number(chosen.price || 0) * qty : 0;

    var btn = document.getElementById("order-btn");
    btn.disabled = true;
    setMsg("order-msg", "Submitting order...", "");

    GNT.apiPost({
      action: "store_createOrder",
      clientId: clientId,
      itemId: chosen ? (chosen.id || itemId) : "custom",
      itemName: itemName,
      qty: qty,
      total: total,
      fulfillment: fulfillment,
      customerName: customerName,
      customerPhone: customerPhone,
      notes: notes,
      orderPhoto: orderPhotoData,
      orderPhotoName: orderPhotoName
    }).then(function (res) {
      if (!res || !res.ok) {
        setMsg("order-msg", (res && res.error) || "Order failed.", "err");
        return;
      }
      setMsg("order-msg", "Order received (" + (res.orderId || "confirmed") + ").", "ok");

      var digits = String((businessInfo && businessInfo.phone) || "").replace(/\D/g, "");
      var waLink = document.getElementById("wa-link");
      if (digits) {
        var summary =
          "Order " + (res.orderId || "") + " for " + (businessInfo.name || clientId) +
          ": " + itemName + " x" + qty +
          " (" + fulfillment + ")" +
          " | Customer: " + customerName + " (" + customerPhone + ")" +
          (notes ? " | Notes: " + notes : "") +
          (orderPhotoName ? " | Photo: " + orderPhotoName : "");
        waLink.href = "https://wa.me/" + digits + "?text=" + encodeURIComponent(summary);
        waLink.style.display = "inline";
      }

      document.getElementById("customer-name").value = "";
      document.getElementById("customer-phone").value = "";
      document.getElementById("order-notes").value = "";
      document.getElementById("order-photo").value = "";
      document.getElementById("order-photo-preview").style.display = "none";
      orderPhotoData = "";
      orderPhotoName = "";
    }).catch(function (err) {
      setMsg("order-msg", (err && err.message) || "Network error.", "err");
    }).finally(function () {
      btn.disabled = false;
    });
  };

  loadStore();
})();
