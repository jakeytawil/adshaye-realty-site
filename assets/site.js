(function () {
  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".menu-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = header.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  var links = Array.prototype.slice.call(document.querySelectorAll(".thumbs a"));
  var main = document.querySelector(".gallery-main");
  if (!links.length && main) links = [main];
  if (!links.length) return;
  var urls = links.map(function (a) { return a.getAttribute("href"); });
  var box, img, count, index = 0;

  function show(i) {
    index = (i + urls.length) % urls.length;
    img.src = urls[index];
    count.textContent = index + 1 + " / " + urls.length;
  }

  function close() {
    box.remove();
    document.removeEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") show(index + 1);
    if (e.key === "ArrowLeft") show(index - 1);
  }

  function open(i) {
    box = document.createElement("div");
    box.className = "lightbox";
    box.innerHTML = '<img alt=""><button class="lb-close" aria-label="Close">×</button>' +
      (urls.length > 1 ? '<button class="lb-prev" aria-label="Previous">‹</button><button class="lb-next" aria-label="Next">›</button>' : "") +
      '<div class="lb-count"></div>';
    img = box.querySelector("img");
    count = box.querySelector(".lb-count");
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.classList.contains("lb-close")) close();
      else if (e.target.classList.contains("lb-prev")) show(index - 1);
      else if (e.target.classList.contains("lb-next")) show(index + 1);
    });
    document.body.appendChild(box);
    document.addEventListener("keydown", onKey);
    show(i);
  }

  links.concat(main ? [main] : []).forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      open(Number(a.getAttribute("data-index")) || 0);
    });
  });
})();
