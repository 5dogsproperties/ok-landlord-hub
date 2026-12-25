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

  function outsideEvent(e) {
    if (!menu.open) return false;
    if (menu.contains(e.target)) return false;
    e.preventDefault();
    e.stopPropagation();
    suppressClick = true;
    closeMenu(true);
    return true;
  }

  document.addEventListener("pointerdown", outsideEvent, true);
  backdrop.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    e.stopPropagation();
    suppressClick = true;
    closeMenu(true);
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
