(function () {
  var menu = document.querySelector("details.mob-menu");
  if (!menu) return;
  var summary = menu.querySelector("summary");
  var backdrop = document.createElement("div");
  backdrop.className = "menu-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-hidden", "true");
  document.body.appendChild(backdrop);

  var suppressClick = false;
  var savedY = 0;
  var locked = false;
  var skipRestore = false;
  var mast = document.querySelector("header.mast");
  var spacer = null;

  function lockScroll() {
    if (locked) return;
    savedY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("menu-open");
    document.body.classList.add("menu-open");
    document.body.style.position = "fixed";
    document.body.style.top = "-" + savedY + "px";
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    if (mast && !spacer) {
      spacer = document.createElement("div");
      spacer.className = "mast-spacer";
      spacer.setAttribute("aria-hidden", "true");
      spacer.style.height = mast.offsetHeight + "px";
      mast.after(spacer);
    }
    locked = true;
  }

  function unlockScroll() {
    if (!locked) return;
    document.documentElement.classList.remove("menu-open");
    document.body.classList.remove("menu-open");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    if (spacer) {
      spacer.remove();
      spacer = null;
    }
    locked = false;
    if (!skipRestore) {
      var root = document.documentElement;
      var previousBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(0, savedY);
      root.style.scrollBehavior = previousBehavior;
    }
  }

  function sync() {
    var open = menu.open;
    backdrop.hidden = !open;
    if (open) lockScroll();
    else unlockScroll();
    if (summary) summary.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function closeMenu(restoreFocus) {
    if (!menu.open) return;
    menu.open = false;
    sync();
    if (restoreFocus && summary) summary.focus({ preventScroll: true });
  }

  if (summary) {
    summary.setAttribute("aria-expanded", "false");
    summary.setAttribute("aria-controls", "mob-menu-panel");
  }
  var panel = menu.querySelector(".mob-menu-panel");
  if (panel && !panel.id) panel.id = "mob-menu-panel";

  menu.addEventListener("toggle", sync);

  function eventPoint(e) {
    if (typeof e.clientX === "number" && typeof e.clientY === "number") {
      return { x: e.clientX, y: e.clientY };
    }
    var touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    if (touch) return { x: touch.clientX, y: touch.clientY };
    return null;
  }

  function rectContains(rect, point) {
    return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
  }

  var drag = null;

  function isOutsideDismissPoint(point) {
    if (!point) return false;
    var panelEl = menu.querySelector(".mob-menu-panel");
    if (!panelEl) return false;
    var r = panelEl.getBoundingClientRect();
    var outsidePanel = point.x < r.left || point.x > r.right || point.y < r.top || point.y > r.bottom;
    if (!outsidePanel) return false;
    var buttonRect = summary ? summary.getBoundingClientRect() : null;
    var mastRect = mast ? mast.getBoundingClientRect() : null;
    if (buttonRect && rectContains(buttonRect, point)) return false;
    if (mastRect && rectContains(mastRect, point)) return false;
    return true;
  }

  function onPointerDown(e) {
    if (!menu.open) return;
    var point = eventPoint(e);
    if (!isOutsideDismissPoint(point)) {
      drag = null;
      return;
    }
    drag = { id: e.pointerId, x: point.x, y: point.y };
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var point = eventPoint(e);
    var startX = drag.x;
    var startY = drag.y;
    drag = null;
    if (!menu.open || !point) return;
    if (Math.hypot(point.x - startX, point.y - startY) > 8) return;
    if (!isOutsideDismissPoint(point)) return;
    e.preventDefault();
    e.stopPropagation();
    suppressClick = true;
    closeMenu(true);
  }

  function onPointerCancel(e) {
    if (!drag) return;
    if (e.pointerId == null || e.pointerId === drag.id) drag = null;
  }

  function onTouchMove(e) {
    if (!menu.open) return;
    var point = eventPoint(e);
    var panelEl = menu.querySelector(".mob-menu-panel");
    if (!point || !panelEl) return;
    if (rectContains(panelEl.getBoundingClientRect(), point)) return;
    e.preventDefault();
  }

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("pointercancel", onPointerCancel, true);
  document.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
  backdrop.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener("click", function (e) {
    if (!suppressClick) return;
    suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !menu.open) return;
    e.preventDefault();
    e.stopPropagation();
    closeMenu(true);
  });

  menu.querySelectorAll(".mob-menu-panel a").forEach(function (a) {
    a.addEventListener("click", function () {
      var href = a.getAttribute("href") || "";
      skipRestore = href.charAt(0) === "#";
      closeMenu(false);
      skipRestore = false;
    }, true);
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 980) closeMenu(false);
  });
})();
