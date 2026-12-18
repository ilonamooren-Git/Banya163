/*
 * Maakt de Smoobu-beschikbaarheidskalender klikbaar.
 * Klik 1 = aankomst, klik 2 = vertrek. Daarna laadt het Smoobu-boekformulier
 * eronder met die datums (arrivalDate/departureDate, formaat DD/MM/JJJJ),
 * zodat de gast meteen de prijs ziet en kan doorboeken.
 *
 * Smoobu-klassen per dag: geen klasse = vrij, "normal" = bezet,
 * "arrival" = er komt die dag iemand aan (nacht bezet),
 * "departure" = er vertrekt die dag iemand (nacht vrij).
 */
(function () {
  var MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli",
    "augustus", "september", "oktober", "november", "december"];
  var BOOKING_URL = "https://booking.smoobu.com/9A1880556";

  var box = document.querySelector(".smoobu-calendar");
  if (!box) return;
  var status = document.getElementById("kalender-keuze");
  var nights = {}; // "2027-01-08" -> true als die nacht bezet is
  var arrival = null;
  var departure = null;

  function key(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function today() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function nice(d) {
    return d.toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "long" });
  }

  // Datum van een kalendercel bepalen uit maandnaam (h2) en jaar in de kop.
  function cellDate(td) {
    var day = parseInt(td.textContent, 10);
    if (!day) return null;
    var cal = td.closest(".singleCalendarWidget");
    if (!cal) return null;
    var h2 = cal.querySelector(".header h2");
    var yearEl = cal.querySelector("#firstPartHeader, .header [id^=firstPart]");
    if (!h2 || !yearEl) return null;
    var name = h2.textContent.trim().toLowerCase();
    var month = MAANDEN.indexOf(name);
    if (month < 0) month = MAANDEN.findIndex(function (m) { return m.slice(0, 3) === name.slice(0, 3); });
    var year = parseInt(yearEl.textContent, 10);
    if (month < 0 || !year) return null;
    return new Date(year, month, day);
  }

  function cells() {
    return Array.prototype.slice.call(box.querySelectorAll(".singleCalendarWidget tbody td"));
  }

  function canArrive(d) { return d >= today() && !nights[key(d)]; }

  // Alle nachten tussen aankomst en vertrek moeten vrij zijn (voor zover zichtbaar geweest).
  function rangeFree(a, b) {
    for (var d = a; d < b; d = addDays(d, 1)) if (nights[key(d)]) return false;
    return true;
  }

  function decorate() {
    cells().forEach(function (td) {
      var d = cellDate(td);
      if (!d) return;
      nights[key(d)] = td.classList.contains("normal") || td.classList.contains("arrival");
    });
    cells().forEach(function (td) {
      var d = cellDate(td);
      td.classList.remove("kk-pick", "kk-start", "kk-end", "kk-range", "kk-past");
      if (!d) return;
      if (d < today()) td.classList.add("kk-past");
      var pickable = arrival && !departure
        ? (d > arrival && rangeFree(arrival, d)) || canArrive(d)
        : canArrive(d);
      if (pickable) {
        td.classList.add("kk-pick");
        td.setAttribute("tabindex", "0");
        td.setAttribute("role", "button");
        td.setAttribute("aria-label", nice(d));
      } else {
        td.removeAttribute("tabindex");
        td.removeAttribute("role");
      }
      if (arrival && +d === +arrival) td.classList.add("kk-start");
      if (departure && +d === +departure) td.classList.add("kk-end");
      if (arrival && departure && d > arrival && d < departure) td.classList.add("kk-range");
    });
  }

  function say(html) { if (status) { status.innerHTML = html; status.hidden = false; } }

  function smoobuDate(d) { return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); }

  function openBooking() {
    var url = BOOKING_URL + "?arrivalDate=" + encodeURIComponent(smoobuDate(arrival)) +
      "&departureDate=" + encodeURIComponent(smoobuDate(departure));
    var frame = document.querySelector("#apartmentIframeAll iframe");
    var link = document.querySelector(".smoobu-book-link a");
    if (link) link.href = url;
    if (frame) {
      frame.src = url;
      var target = document.getElementById("direct-boeken") || frame;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.open(url, "_blank", "noopener");
    }
  }

  function pick(td) {
    var d = cellDate(td);
    if (!d || !td.classList.contains("kk-pick")) return;
    if (arrival && !departure && d > arrival && rangeFree(arrival, d)) {
      departure = d;
      var n = Math.round((departure - arrival) / 864e5);
      say("<b>" + nice(arrival) + " – " + nice(departure) + "</b> (" + n + (n === 1 ? " nacht" : " nachten") +
        ") staat klaar in het boekformulier hieronder. <button type=\"button\" class=\"kk-reset\">Andere datums kiezen</button>");
      decorate();
      openBooking();
    } else {
      arrival = d;
      departure = null;
      say("Aankomst: <b>" + nice(arrival) + "</b>. Klik nu op je vertrekdag. <button type=\"button\" class=\"kk-reset\">Opnieuw</button>");
      decorate();
    }
  }

  box.addEventListener("click", function (e) {
    var td = e.target.closest("tbody td");
    if (td && box.contains(td)) pick(td);
  });
  box.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var td = e.target.closest("tbody td");
    if (td && box.contains(td)) { e.preventDefault(); pick(td); }
  });
  if (status) status.addEventListener("click", function (e) {
    if (!e.target.closest(".kk-reset")) return;
    arrival = departure = null;
    say("Klik in de kalender op je aankomstdag.");
    decorate();
  });

  // Smoobu laadt de maanden later in en vervangt ze bij bladeren: opnieuw markeren.
  var busy = false;
  new MutationObserver(function () {
    if (busy) return;
    busy = true;
    requestAnimationFrame(function () { decorate(); busy = false; });
  }).observe(box, { childList: true, subtree: true });
  decorate();
})();
