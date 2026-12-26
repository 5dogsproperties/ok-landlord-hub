(function () {
  var q = document.getElementById("dir-q");
  var sections = [].slice.call(document.querySelectorAll("details.usecase"));
  if (!sections.length) return;
  var buttons = [].slice.call(document.querySelectorAll(".dir-filter"));
  var empty = document.getElementById("dir-empty");
  var reset = document.getElementById("dir-reset");
  var count = document.getElementById("dir-count");
  var audience = "all";
  var total = sections.length;

  function matchesQuery(section, value) {
    if (!value) return true;
    var summary = section.querySelector("summary");
    var title = summary ? summary.textContent.toLowerCase() : "";
    if (title.indexOf(value) > -1) return true;
    return section.textContent.toLowerCase().indexOf(value) > -1;
  }

  function apply() {
    var value = q ? q.value.trim().toLowerCase() : "";
    var shown = 0;
    sections.forEach(function (section) {
      var tags = (section.getAttribute("data-aud") || "").split(/\s+/);
      var okAud = audience === "all" || tags.indexOf(audience) > -1;
      var okQ = matchesQuery(section, value);
      var hit = okAud && okQ;
      section.hidden = !hit;
      if (hit) {
        shown += 1;
        if (value.length > 2) section.open = true;
      }
    });
    if (count) {
      count.textContent = "Showing " + shown + " of " + total + " topic guides";
    }
    if (empty) empty.hidden = shown !== 0;
  }

  function setAudience(next) {
    audience = next;
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-aud") === audience ? "true" : "false");
    });
    apply();
  }

  function resetAll() {
    if (q) q.value = "";
    setAudience("all");
    if (q) q.focus();
  }

  buttons.forEach(function (btn, index) {
    btn.addEventListener("click", function () {
      setAudience(btn.getAttribute("data-aud") || "all");
    });
    btn.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      var next = index;
      if (e.key === "ArrowRight") next = (index + 1) % buttons.length;
      if (e.key === "ArrowLeft") next = (index - 1 + buttons.length) % buttons.length;
      if (e.key === "Home") next = 0;
      if (e.key === "End") next = buttons.length - 1;
      buttons[next].focus();
      setAudience(buttons[next].getAttribute("data-aud") || "all");
    });
  });

  if (q) q.addEventListener("input", apply);
  if (reset) reset.addEventListener("click", resetAll);
  try {
    var uq = new URLSearchParams(location.search).get("q");
    if (uq && q) q.value = uq;
  } catch (e) {}
  if (location.hash === "#dir-q" && q) q.focus();
  apply();

  var chips = document.querySelector(".topic-chips");
  function syncChipFade() {
    if (!chips) return;
    var max = chips.scrollWidth - chips.clientWidth;
    var overflow = max > 2;
    var atStart = !overflow || chips.scrollLeft <= 2;
    var atEnd = !overflow || chips.scrollLeft >= max - 2;
    chips.classList.toggle("is-fade-end", overflow && !atEnd);
    chips.classList.toggle("is-fade-start", overflow && !atStart);
  }
  if (chips) {
    chips.addEventListener("scroll", syncChipFade, { passive: true });
    window.addEventListener("resize", syncChipFade);
    window.addEventListener("load", syncChipFade);
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(syncChipFade).observe(chips);
    }
    syncChipFade();
  }
})();
