(function (global) {
  var existing = global.GNT || {};
  var API_URL_STORAGE_KEY = 'https://script.google.com/macros/s/AKfycbxOyfumQ_yCnr-n3lSoTTMzTWFdYpXUsfJowshrCH93gNksG9X7VkfGWZMUShvecNUV/exec';

  function getApiUrl() {
    if (existing.apiUrl) return String(existing.apiUrl).trim();
    if (typeof document !== "undefined") {
      var meta = document.querySelector('meta[name="gnt-api-url"]');
      if (meta && meta.content) return String(meta.content).trim();
    }
    try {
      return String(localStorage.getItem(API_URL_STORAGE_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function setApiUrl(url) {
    var clean = String(url || "").trim();
    existing.apiUrl = clean;
    try {
      if (clean) {
        localStorage.setItem(API_URL_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(API_URL_STORAGE_KEY);
      }
    } catch (e) {}
  }

  function parseJsonResponse(res) {
    return res.text().then(function (raw) {
      var trimmed = String(raw || "").trim();
      if (!trimmed) {
        throw new Error("Empty response from server (HTTP " + res.status + ").");
      }
      try {
        return JSON.parse(trimmed);
      } catch (e) {
        throw new Error(
          "Non-JSON response from backend (HTTP " + res.status + "). Check deployment access and /exec URL."
        );
      }
    });
  }

  function apiGet(action, params) {
    var baseUrl = getApiUrl();
    if (!baseUrl) {
      return Promise.reject(
        new Error("Missing GNT API URL. Set gnt_api_url in localStorage or <meta name=\"gnt-api-url\">.")
      );
    }

    var merged = Object.assign({}, params || {});
    if (action) merged.action = action;

    var query = new URLSearchParams();
    Object.keys(merged).forEach(function (k) {
      if (merged[k] !== undefined && merged[k] !== null && merged[k] !== "") {
        query.append(k, String(merged[k]));
      }
    });

    var sep = baseUrl.indexOf("?") === -1 ? "?" : "&";
    return fetch(baseUrl + sep + query.toString(), {
      method: "GET",
      credentials: "omit"
    }).then(parseJsonResponse);
  }

  function apiPost(payload) {
    var body = Object.assign({}, payload || {});
    var action = String(body.action || "").trim();
    var baseUrl = getApiUrl();

    if (baseUrl) {
      return fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body)
      }).then(parseJsonResponse);
    }

    return new Promise(function (resolve, reject) {
      if (
        typeof google === "undefined" ||
        !google.script ||
        !google.script.run ||
        typeof google.script.run[action] !== "function"
      ) {
        reject(new Error("No GNT API URL configured and google.script.run is unavailable."));
        return;
      }

      var args = Array.isArray(body.args) ? body.args : [];
      google.script.run
        .withSuccessHandler(resolve)
        .withFailureHandler(reject)[action].apply(google.script.run, args);
    });
  }

  function compressImageFile(file, maxSize, quality) {
    var limit = maxSize || 800;
    var q = typeof quality === "number" ? quality : 0.8;

    return new Promise(function (resolve, reject) {
      if (!file) {
        resolve("");
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Failed to read image file."));
      };
      reader.onload = function (ev) {
        var img = new Image();
        img.onerror = function () {
          reject(new Error("Invalid image data."));
        };
        img.onload = function () {
          var w = img.width || limit;
          var h = img.height || limit;
          if (w > limit || h > limit) {
            if (w >= h) {
              h = Math.round((h * limit) / w);
              w = limit;
            } else {
              w = Math.round((w * limit) / h);
              h = limit;
            }
          }
          var canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", q));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  global.GNT = Object.assign({}, existing, {
    apiUrl: getApiUrl(),
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl,
    apiGet: apiGet,
    apiPost: apiPost,
    compressImageFile: compressImageFile,
    call: function (action, payload) {
      return apiPost(Object.assign({ action: action }, payload || {}));
    }
  });
})(window);
