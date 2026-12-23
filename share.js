(function () {
  var lastAnnounce = "";
  var timers = typeof WeakMap === "function" ? new WeakMap() : null;
  var SHARE_ICON = '<svg class="share-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/></svg>';
  var CHECK_ICON = '<svg class="share-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>';

  function pageUrl(btn) {
    var custom = btn.getAttribute("data-share-url");
    if (custom) return custom;
    var canon = document.querySelector('link[rel="canonical"]');
    if (canon && canon.href) return canon.href;
    return location.href;
  }

  function pageTitle(btn) {
    return btn.getAttribute("data-share-title") || document.title;
  }

  function pageText(btn, title) {
    return btn.getAttribute("data-share-text") || title;
  }

  function labelEl(btn) {
    return btn.querySelector(".share-label");
  }

  function liveEl(btn) {
    var wrap = btn.closest(".share-wrap") || btn.parentNode;
    return wrap ? wrap.querySelector(".share-live") : null;
  }

  function announce(btn, message) {
    var live = liveEl(btn);
    if (!live) return;
    var spoken = message;
    if (spoken === lastAnnounce) spoken += "\u00A0";
    lastAnnounce = message;
    live.textContent = "";
    requestAnimationFrame(function () {
      live.textContent = spoken;
    });
  }

  function setTimer(btn, id) {
    if (timers) timers.set(btn, id);
    else btn._shareTimer = id;
  }

  function getTimer(btn) {
    return timers ? timers.get(btn) : btn._shareTimer;
  }

  function restore(btn) {
    var original = btn.getAttribute("data-share-label") || "Share / Copy Link";
    var label = labelEl(btn);
    btn.classList.remove("is-copied", "is-failed");
    if (label) label.textContent = original;
    var icon = btn.querySelector(".share-icon");
    if (icon) icon.outerHTML = SHARE_ICON;
    var live = liveEl(btn);
    if (live) live.textContent = "";
  }

  function feedback(btn, ok) {
    var label = labelEl(btn);
    var original = btn.getAttribute("data-share-label") || "Share / Copy Link";
    if (!btn.getAttribute("data-share-label")) btn.setAttribute("data-share-label", original);
    clearTimeout(getTimer(btn));
    btn.classList.toggle("is-copied", !!ok);
    btn.classList.toggle("is-failed", !ok);
    if (label) label.textContent = ok ? "Copied" : "Copy failed";
    var icon = btn.querySelector(".share-icon");
    if (icon && ok) icon.outerHTML = CHECK_ICON;
    announce(btn, ok ? "Copied" : "Copy failed");
    setTimer(btn, setTimeout(function () { restore(btn); }, 2500));
  }

  function legacyCopy(text) {
    var previous = document.activeElement;
    var field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(field);
    field.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(field);
    if (previous && previous.focus) {
      try { previous.focus({ preventScroll: true }); } catch (e) {}
    }
    return ok;
  }

  function copyUrl(url) {
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(url).catch(function () {
        if (!legacyCopy(url)) throw new Error("copy failed");
      });
    }
    return legacyCopy(url) ? Promise.resolve() : Promise.reject(new Error("copy failed"));
  }

  function shareOrCopy(btn) {
    var url = pageUrl(btn);
    var title = pageTitle(btn);
    var text = pageText(btn, title);
    var payload = { title: title, text: text, url: url };

    function fallbackCopy() {
      return copyUrl(url).then(function () { feedback(btn, true); }, function () { feedback(btn, false); });
    }

    if (typeof navigator.share === "function") {
      var allowed = true;
      try {
        if (typeof navigator.canShare === "function") allowed = navigator.canShare(payload);
      } catch (e) {
        allowed = true;
      }
      if (allowed) {
        return navigator.share(payload).catch(function (err) {
          if (err && err.name === "AbortError") return;
          return fallbackCopy();
        });
      }
    }
    return fallbackCopy();
  }

  function bind(btn) {
    if (!btn || btn.getAttribute("data-share-bound") === "1") return;
    btn.setAttribute("data-share-bound", "1");
    var label = labelEl(btn);
    if (!btn.getAttribute("data-share-label")) {
      btn.setAttribute("data-share-label", label ? label.textContent.trim() : "Share / Copy Link");
    }
    btn.addEventListener("click", function () { shareOrCopy(btn); });
  }

  function init(root) {
    (root || document).querySelectorAll("[data-share]").forEach(bind);
  }

  window.OKHShare = { init: init, bind: bind, shareOrCopy: shareOrCopy };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { init(); });
  else init();
})();
