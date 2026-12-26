(function () {
  var DEFAULT_API_URL =
    "https://script.google.com/macros/s/AKfycbxOyfumQ_yCnr-n3lSoTTMzTWFdYpXUsfJowshrCH93gNksG9X7VkfGWZMUShvecNUV/exec";

  var baseCfg = {
    API_URL: DEFAULT_API_URL,
    ADMIN_KEY: "",
    ROUTES: {
      admin: "./admin.html",
      owner: "./owner.html",
      customer: "./store.html"
    }
  };

  var CFG = Object.assign({}, baseCfg, window.CONFIG || {}, window.GNT_CONFIG || {});
  CFG.ROUTES = Object.assign(
    {},
    baseCfg.ROUTES,
    (window.CONFIG && window.CONFIG.ROUTES) || {},
    (window.GNT_CONFIG && window.GNT_CONFIG.ROUTES) || {}
  );

  function portalUrl(page, params) {
    var p = params || {};
    var base = CFG.ROUTES[page] || ("./" + page + ".html");
    var url = new URL(base, window.location.href);
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    });
    return url.toString();
  }

  function parseResponse(resp) {
    return resp.text().then(function (text) {
      try {
        return JSON.parse(text);
      } catch (_) {
        throw new Error(text || ("HTTP " + resp.status));
      }
    });
  }

  function apiGet(action, params) {
    var p = params || {};
    if (!CFG.API_URL) {
      return Promise.reject(new Error("API_URL is not set in portal.js"));
    }
    var url = new URL(CFG.API_URL);
    url.searchParams.set("action", action);
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    });
    return fetch(url.toString(), { method: "GET", redirect: "follow" }).then(parseResponse);
  }

  function apiPost(payload) {
    if (!CFG.API_URL) {
      return Promise.reject(new Error("API_URL is not set in portal.js"));
    }
    return fetch(CFG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload || {}),
      redirect: "follow"
    }).then(parseResponse);
  }

  function compressImageFile(file, maxSize, quality) {
    var limit = maxSize || 900;
    var q = quality || 0.82;
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var longest = Math.max(img.width || 1, img.height || 1);
          var scale = Math.min(1, limit / longest);
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", q));
        };
        img.onerror = function () { reject(new Error("Invalid image file.")); };
        img.src = String(reader.result || "");
      };
      reader.onerror = function () { reject(new Error("Could not read image file.")); };
      reader.readAsDataURL(file);
    });
  }

  function resolvePhoto(opts) {
    var o = opts || {};
    var file = o.fileInput && o.fileInput.files && o.fileInput.files[0];
    if (file) {
      if (o.onStatus) o.onStatus("Compressing photo...");
      return compressImageFile(file, o.maxSize || 900, o.quality || 0.82);
    }
    var direct = o.urlInput ? o.urlInput.value.trim() : "";
    if (direct) {
      if (!/^https:\/\//i.test(direct)) {
        return Promise.reject(new Error("Photo URL must start with https://"));
      }
      return Promise.resolve(direct);
    }
    return Promise.resolve("");
  }

  window.GNT = {
    CFG: CFG,
    portalUrl: portalUrl,
    apiGet: apiGet,
    apiPost: apiPost,
    compressImageFile: compressImageFile,
    resolvePhoto: resolvePhoto
  };
})();
