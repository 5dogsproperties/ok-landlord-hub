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

  function sync() {
    var open = menu.open;
    backdrop.hidden = !open;
    document.documentElement.classList.toggle("menu-open", open);
    document.body.classList.toggle("menu-open", open);
    if (summary) summary.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function closeMenu(restoreFocus) {
    if (!menu.open) return;
    menu.open = false;
    sync();
    if (restoreFocus && summary) summary.focus();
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
      closeMenu(false);
    });
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 980) closeMenu(false);
  });
})();
