(function (global) {
  "use strict";

  var API_URL_STORAGE_KEY = "gnt_api_url";
  var DEFAULT_API_URL =
    "https://script.google.com/macros/s/AKfycbzzmCYAdPNygM99zAOabtkYBUdY7xM-amw_xQoSY_3pDGYrzbe0BWpatmlju1BuhyS-/exec";

  var existing = global && global.GNT && typeof global.GNT === "object" ? global.GNT : {};

  function getApiUrl() {
    if (existing.apiUrl) {
      return String(existing.apiUrl).trim();
    }
    if (typeof document !== "undefined") {
      var meta = document.querySelector('meta[name="gnt-api-url"]');
      if (meta && meta.content) {
        return String(meta.content).trim();
      }
    }
    try {
      var saved = String(global.localStorage.getItem(API_URL_STORAGE_KEY) || "").trim();
      if (saved && /^https?:\/\//i.test(saved)) {
        return saved;
      }
    } catch (e) {}
    return DEFAULT_API_URL;
  }

  function setApiUrl(url) {
    var clean = String(url || "").trim();
    existing.apiUrl = clean;
    try {
      if (clean) {
        global.localStorage.setItem(API_URL_STORAGE_KEY, clean);
      } else {
        global.localStorage.removeItem(API_URL_STORAGE_KEY);
      }
    } catch (e) {}
    if (global.GNT) {
      global.GNT.apiUrl = clean;
    }
    return clean;
  }

  function buildUrlWithParams(baseUrl, params) {
    var url = String(baseUrl || "").trim();
    if (!params || typeof params !== "object") {
      return url;
    }
    var parts = [];
    Object.keys(params).forEach(function (key) {
      var val = params[key];
      if (val !== undefined && val !== null && val !== "") {
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(val)));
      }
    });
    if (!parts.length) {
      return url;
    }
    return url + (url.indexOf("?") === -1 ? "?" : "&") + parts.join("&");
  }

  function parseJsonResponse(text) {
    var raw = String(text || "").trim();
    if (!raw) {
      throw new Error("Empty response from GNT API.");
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      throw new Error("GNT API returned non-JSON response: " + raw.slice(0, 180));
    }
  }

  function apiGet(params) {
    var apiUrl = getApiUrl();
    if (!apiUrl) {
      return Promise.reject(new Error("No GNT API URL configured and google.script.run is unavailable."));
    }
    var targetUrl = buildUrlWithParams(apiUrl, params);
    return fetch(targetUrl, {
      method: "GET",
      redirect: "follow"
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = parseJsonResponse(text);
        if (!res.ok) {
          throw new Error(data.error || data.message || ("HTTP " + res.status));
        }
        return data;
      });
    });
  }

  function apiPost(payload) {
    var apiUrl = getApiUrl();
    if (!apiUrl) {
      return Promise.reject(new Error("No GNT API URL configured and google.script.run is unavailable."));
    }
    // Text/plain avoids unnecessary CORS preflight on Apps Script web apps.
    return fetch(apiUrl, {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = parseJsonResponse(text);
        if (!res.ok) {
          throw new Error(data.error || data.message || ("HTTP " + res.status));
        }
        return data;
      });
    });
  }

  function compressImageFile(file, options) {
    var opts = options || {};
    var maxWidth = opts.maxWidth || 1200;
    var maxHeight = opts.maxHeight || 1200;
    var quality = typeof opts.quality === "number" ? opts.quality : 0.82;

    return new Promise(function (resolve, reject) {
      if (!file || typeof FileReader === "undefined") {
        reject(new Error("Image compression is unavailable in this environment."));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Failed to read image file."));
      };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () {
          reject(new Error("Invalid image file."));
        };
        img.onload = function () {
          var width = img.width;
          var height = img.height;
          if (width > maxWidth || height > maxHeight) {
            var ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          var canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          var ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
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
