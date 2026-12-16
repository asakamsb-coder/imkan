/* Imkon — приложение на чистом JavaScript.
   Маршруты по адресу после #: #home, #news, #news/<id>, #health, #learn, #learn/<id>,
   #community, #credits, #leisure, #info, #apply, #add-place. */
(function () {
  "use strict";

  var CFG = window.IMKON_CONFIG || {};
  var app = document.getElementById("app");
  var cache = {};

  /* ---------- Утилиты ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Math.round(n).toLocaleString("ru-RU"); }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    return /^(https?:|tel:|#)/i.test(u) ? u : "";
  }
  function imgUrl(u) {
    u = String(u || "").trim();
    return /^(https?:\/\/|assets\/|\/)/i.test(u) && !/^\/\//.test(u) ? u : "";
  }
  function tel(num) { return "tel:" + String(num).replace(/[^\d+]/g, ""); }
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem("imkon:" + key) || "null");
      localStorage.setItem("imkon:" + key, JSON.stringify(val));
    } catch (e) { return null; }
  }

  var I = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7"/>',
    health: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>',
    healthPlus: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/><path d="M12 10v5M9.5 12.5h5"/>',
    ben: '<path d="M3 12h4l3 3h4a2 2 0 0 0 0-4h-3M7 12V9a5 5 0 0 1 10 0v2M3 20h18"/>',
    learn: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>',
    card: '<path d="M3 6h18v12H3zM3 10h18M7 15h4"/>',
    food: '<path d="M5 3v8a2 2 0 0 0 2 2v8M9 3v8a2 2 0 0 1-2 2M7 3v6M17 21V3c-2 1-3 4-3 8h3"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M8 18h2M12 18h4"/>',
    shop: '<path d="M4 8h16l-1 12H5zM9 8V6a3 3 0 0 1 6 0v2"/>',
    park: '<path d="M12 21v-6M12 15c-4 0-6-2.5-6-5.5S8.5 3 12 3s6 3.5 6 6.5-2 5.5-6 5.5zM8 21h8"/>',
    museum: '<path d="M3 10l9-6 9 6M5 10v9M9 10v9M15 10v9M19 10v9M3 21h18"/>',
    sport: '<circle cx="12" cy="12" r="9"/><path d="M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18M3 12h18"/>',
    kids: '<circle cx="12" cy="7" r="3"/><path d="M6 21v-3a6 6 0 0 1 12 0v3"/>',
    travel: '<path d="M3 18l6-9 4 6 3-4 5 7z"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
    group: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .6 3.3 2.5 3.5 5.5"/>',
    hospital: '<path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M12 8v4M10 10h4"/>'
  };
  function svg(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (I[name] || "") + "</svg>";
  }
  function ico(name, color) { return '<span class="ico c-' + (color || "primary") + '">' + svg(name) + "</span>"; }
  function chev() { return '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true">' + I.chev + "</svg>"; }
  function pageHead(title, extra) {
    return '<div class="page-head"><a class="icon-btn" href="#home" aria-label="На главную">' + svg("back") + "</a><h1>" + esc(title) + "</h1>" + (extra || "") + "</div>";
  }

  /* ---------- Данные: Google Таблица через Apps Script или файлы /data ---------- */
  var SHEETS = { news: 1, offers: 1, questions: 1, clinics: 1, places: 1, events: 1, slides: 1 };
  function load(name) {
    if (cache[name]) return Promise.resolve(cache[name]);
    var fromFile = function () {
      return fetch("data/" + name + ".json").then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    };
    var p = CFG.API_URL && SHEETS[name]
      ? fetch(CFG.API_URL + "?sheet=" + encodeURIComponent(name))
          .then(function (r) { return r.json(); })
          .then(function (d) { if (!Array.isArray(d) || !d.length) throw new Error("empty"); return d; }) // пустой лист — берём примеры из /data
          .catch(fromFile)
      : fromFile();
    return p.then(function (d) { cache[name] = d; return d; });
  }

  function send(type, data) {
    var payload = Object.assign({ type: type, sent_at: new Date().toISOString() }, data);
    if (!CFG.API_URL) {
      var list = store("outbox") || []; list.push(payload); store("outbox", list);
      console.info("Imkon: API_URL не задан, данные сохранены только в браузере", payload);
      return Promise.resolve();
    }
    // text/plain — чтобы браузер не делал предварительный CORS-запрос к Apps Script
    return fetch(CFG.API_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
  }

  /* ---------- Главная ---------- */
  function viewHome() {
    return Promise.all([load("news"), load("questions"), load("slides").catch(function () { return []; })]).then(function (r) {
      var news = r[0].slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 3);
      var q = r[1][0];
      var today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tashkent" });
      var lang = (function () { try { return localStorage.getItem("imkon:lang") || "ru"; } catch (e) { return "ru"; } })();
      var slides = r[2].filter(function (s) {
        return (!s.start || String(s.start).slice(0, 10) <= today) && (!s.end || String(s.end).slice(0, 10) >= today);
      }).sort(function (a, b) { return (Number(a.order) || 99) - (Number(b.order) || 99); }).slice(0, 5).map(function (s) {
        if (lang === "ru") return s;
        return Object.assign({}, s, { title: s["title_" + lang] || s.title, text: s["text_" + lang] || s.text });
      });
      var tiles = [
        ["#news", "news", "primary", "Новости"], ["#health", "healthPlus", "red", "Здоровье"],
        ["#health/benefits", "ben", "ochre", "Льготы"], ["#learn", "learn", "terra", "Обучение"],
        ["#credits", "card", "primary", "Кредиты"], ["#leisure", "food", "ochre", "Отдых"],
        ["#leisure/events", "cal", "terra", "Афиша"], ["#info", "info", "primary", "Полезное"]
      ];
      return (
        '<div class="hero-wrap">' +
          sliderHtml(slides) +
          '<aside class="side-widgets">' +
            '<section class="widget weather" id="wWeather" aria-live="polite"><div class="w-head"><b>Погода в Нукусе</b><span>сегодня</span></div><div class="w-body muted small">Загрузка…</div></section>' +
            '<section class="widget rates" id="wRates" aria-live="polite"><div class="w-head"><b>Курс валют ЦБ</b><span>сум</span></div><div class="w-body muted small">Загрузка…</div>' +
              '<a class="small" href="#credits" style="font-weight:700;margin-top:auto">Кредитный калькулятор →</a></section>' +
          "</aside>" +
        "</div>" +
        '<form class="search search-bar" role="search" data-search>' + svg("search") +
          '<label class="sr-only" for="q">Поиск по сайту</label><input id="q" name="q" placeholder="Поиск: кредит, поликлиника, курс, новости…" autocomplete="off" /></form>' +
        '<div id="searchResults" class="search-results"></div>' +
        '<section class="section"><div class="section-head"><h2>Быстрый доступ</h2></div><div class="tiles">' +
          tiles.map(function (t) { return '<a class="tile" href="' + t[0] + '">' + ico(t[1], t[2]) + "<b>" + t[3] + "</b></a>"; }).join("") +
        "</div></section>" +
        '<section class="section"><div class="section-head"><h2>Новости региона</h2><a href="#news">Все новости</a></div><div class="grid grid-3">' +
          news.map(newsCard).join("") +
        "</div></section>" +
        '<section class="section grid grid-2">' +
          '<a class="card item" href="#credits">' + ico("calc", "ochre") + '<span class="txt"><b>Кредитный калькулятор</b><span>Платёж и переплата — до похода в банк</span></span>' + chev() + "</a>" +
          '<a class="card item" href="#health/free">' + ico("healthPlus", "terra") + '<span class="txt"><b>Бесплатное лечение</b><span>Как получить помощь из госпакета</span></span>' + chev() + "</a>" +
        "</section>" +
        (q ? '<section class="section card stack"><div class="item">' + ico("chat", "terra") + '<span class="txt"><b>Вопрос сообщества</b><span>' + esc(q.topic) + "</span></span></div>" +
          '<h3 style="margin:0">' + esc(q.question) + "</h3>" +
          '<div><a class="btn btn-soft" href="#community">Все вопросы и ответы</a></div></section>' : "")
      );
    });
  }

  /* ---------- Новости: рубрики, недели, дайджест ---------- */
  var NEWS_CATS = {
    "Здоровье": ["red", "healthPlus"], "Экономика": ["ochre", "card"], "Махалля": ["primary", "group"],
    "Обучение": ["terra", "learn"], "Льготы": ["ochre", "ben"], "Работа": ["primary", "shop"],
    "Коммунальные": ["terra", "home"], "Безопасность": ["red", "shield"], "Транспорт": ["primary", "map"],
    "Культура": ["ochre", "museum"], "Платформа": ["primary", "news"]
  };
  var CAT_ORDER = ["Здоровье", "Экономика", "Махалля", "Обучение", "Льготы", "Работа", "Коммунальные", "Безопасность", "Транспорт", "Культура"];
  var ALL_REGION = "Весь регион";
  var WIDE = ["Весь регион", "Весь Узбекистан", "Каракалпакстан", ""];  // новости, видные в любом районе
  function placeLabel(d) { return !d || d === "Весь Узбекистан" ? "Узбекистан" : d; }
  function yes(v) { return v === true || /^(да|yes|true|1|ha)$/i.test(String(v || "").trim()); }
  function catInfo(c) { return NEWS_CATS[c] || ["primary", "news"]; }
  function dayOf(iso) { var d = new Date(String(iso).slice(0, 10) + "T00:00:00"); return isNaN(d) ? null : d; }
  function weekStart(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function isoDay(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function weekLabel(ws) {
    var we = addDays(ws, 6);
    var m1 = ws.toLocaleDateString("ru-RU", { month: "long" }), m2 = we.toLocaleDateString("ru-RU", { month: "long" });
    return ws.getDate() + (m1 === m2 ? "" : " " + ws.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }).replace(/^\d+\s/, "")) + "–" + we.getDate() + " " + we.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }).replace(/^\d+\s/, "");
  }
  function sortNews(list) { return list.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); }
  function tagHtml(cat) { return '<span class="tag ' + (catInfo(cat)[0] === "primary" ? "" : catInfo(cat)[0]) + '">' + esc(cat) + "</span>"; }

  /* ---------- Слайдер на главной ---------- */
  var SLIDE_FALLBACK = { "Здоровье": "health", "Льготы": "benefits", "Экономика": "economy", "Важно": "safety", "Безопасность": "safety", "Обучение": "learn" };
  function sliderHtml(slides) {
    if (!slides.length) {
      return '<section class="hero"><div class="ornament" aria-hidden="true"></div><span class="pill">Социальная платформа Каракалпакстана</span>' +
        "<h1>Знания, новости и честные финансы — в одном месте</h1></section>";
    }
    return '<section class="slider" id="slider" aria-roledescription="карусель" aria-label="Главные темы">' +
      '<div class="slides">' + slides.map(function (s, i) {
        var link = safeUrl(s.link) || "#news";
        var ext = /^https?:/i.test(link);
        var img = imgUrl(s.image) || "assets/slides/" + (SLIDE_FALLBACK[s.tag] || "region") + ".svg";
        return '<a class="slide" href="' + esc(link) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") +
          ' role="group" aria-roledescription="слайд" aria-label="' + (i + 1) + " из " + slides.length + '"' + (i ? ' tabindex="-1" aria-hidden="true"' : "") + ">" +
          "<picture>" + (imgUrl(s.image_mobile) ? '<source media="(max-width: 700px)" srcset="' + esc(imgUrl(s.image_mobile)) + '" />' : "") +
          '<img src="' + esc(img) + '" alt="" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + " /></picture>" +
          '<span class="slide-txt"><span class="pill">' + esc(s.tag || "Imkon") + "</span>" +
          '<span class="slide-title">' + esc(s.title) + "</span>" +
          (s.text ? '<span class="slide-text">' + esc(s.text) + "</span>" : "") +
          '<span class="btn btn-sand slide-btn">' + esc(s.button || "Подробнее") + " →</span></span></a>";
      }).join("") + "</div>" +
      (slides.length > 1 ?
        '<button class="slider-arrow prev" data-slide="-1" aria-label="Предыдущий слайд"><svg viewBox="0 0 24 24" aria-hidden="true">' + I.back + "</svg></button>" +
        '<button class="slider-arrow next" data-slide="1" aria-label="Следующий слайд"><svg viewBox="0 0 24 24" aria-hidden="true">' + I.chev + "</svg></button>" +
        '<div class="dots">' + slides.map(function (s, i) {
          return '<button class="dot' + (i ? "" : " active") + '" data-dot="' + i + '" aria-label="Слайд ' + (i + 1) + '"></button>';
        }).join("") + "</div>" : "") +
    "</section>";
  }
  var slider = { i: 0, n: 0, timer: null };
  function goSlide(i) {
    var el = document.getElementById("slider");
    if (!el) return;
    var items = el.querySelectorAll(".slide");
    slider.n = items.length;
    slider.i = (i + slider.n) % slider.n;
    el.querySelector(".slides").style.transform = "translateX(" + (-100 * slider.i) + "%)";
    items.forEach(function (s, k) {
      var on = k === slider.i;
      s.setAttribute("aria-hidden", on ? "false" : "true");
      s.tabIndex = on ? 0 : -1;
    });
    el.querySelectorAll(".dot").forEach(function (d, k) { d.classList.toggle("active", k === slider.i); });
  }
  function startSlider() {
    clearInterval(slider.timer);
    var el = document.getElementById("slider");
    if (!el || el.querySelectorAll(".slide").length < 2) return;
    slider.i = 0;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var tick = function () { slider.timer = reduce ? null : setInterval(function () { goSlide(slider.i + 1); }, 6000); };
    tick();
    el.addEventListener("mouseenter", function () { clearInterval(slider.timer); });
    el.addEventListener("mouseleave", function () { clearInterval(slider.timer); tick(); });
    el.addEventListener("focusin", function () { clearInterval(slider.timer); });
    var x0 = null, moved = false;
    el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; moved = false; clearInterval(slider.timer); }, { passive: true });
    el.addEventListener("touchmove", function (e) { if (x0 !== null && Math.abs(e.touches[0].clientX - x0) > 10) moved = true; }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) goSlide(slider.i + (dx < 0 ? 1 : -1));
      tick();
    });
    el.addEventListener("click", function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
  }

  /* ---------- Погода (Open-Meteo) и курсы ЦБ ---------- */
  var WMO = { 0: "Ясно", 1: "Малооблачно", 2: "Переменная облачность", 3: "Пасмурно", 45: "Туман", 48: "Туман с изморозью",
    51: "Морось", 53: "Морось", 55: "Сильная морось", 56: "Ледяная морось", 57: "Ледяная морось", 61: "Небольшой дождь", 63: "Дождь", 65: "Сильный дождь",
    66: "Ледяной дождь", 67: "Ледяной дождь", 71: "Небольшой снег", 73: "Снег", 75: "Сильный снег", 77: "Снежная крупа",
    80: "Ливень", 81: "Ливень", 82: "Сильный ливень", 85: "Снегопад", 86: "Сильный снегопад", 95: "Гроза", 96: "Гроза с градом", 99: "Гроза с градом" };
  function deg(t) { t = Math.round(t); return (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t) + "°"; }
  function loadWidgets() {
    var w = document.getElementById("wWeather");
    if (w) {
      var url = "https://api.open-meteo.com/v1/forecast?latitude=42.46&longitude=59.61&current=temperature_2m,weather_code" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia%2FTashkent&forecast_days=4";
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        var c = d.current, dl = d.daily;
        var days = dl.time.slice(1, 4).map(function (t, k) {
          var wd = new Date(t + "T12:00:00").toLocaleDateString("ru-RU", { weekday: "short" });
          return '<span class="w-day"><span>' + esc(wd) + "</span><b>" + deg(dl.temperature_2m_max[k + 1]) + "/" + deg(dl.temperature_2m_min[k + 1]) + "</b></span>";
        }).join("");
        w.querySelector(".w-body").outerHTML =
          '<div class="w-now"><b>' + deg(c.temperature_2m) + '</b><span><span class="small">' + esc(WMO[c.weather_code] || "") + "</span>" +
          '<span class="small muted">днём ' + deg(dl.temperature_2m_max[0]) + ", ночью " + deg(dl.temperature_2m_min[0]) + "</span></span></div>" +
          '<div class="w-days">' + days + "</div>";
      }).catch(function () { w.hidden = true; });
    }
    var rt = document.getElementById("wRates");
    if (rt) {
      var src = CFG.API_URL ? CFG.API_URL + "?sheet=rates" : "https://cbu.uz/ru/arkhiv-kursov-valyut/json/";
      var names = { USD: "Доллар", EUR: "Евро", RUB: "Рубль", CNY: "Юань", KZT: "Тенге" };
      fetch(src).then(function (r) { return r.json(); }).then(function (list) {
        if (!Array.isArray(list) || !list.length) throw new Error("no rates");
        var rows = ["USD", "EUR", "RUB", "CNY"].map(function (code) {
          var x = list.find(function (v) { return v.Ccy === code; });
          if (!x) return "";
          var diff = Number(x.Diff) || 0;
          return '<div class="rate"><b class="rc">' + code + '</b><span class="rn">' + names[code] + '</span><b class="rv">' +
            Number(x.Rate).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "</b>" +
            '<span class="rd ' + (diff >= 0 ? "up" : "down") + '">' + (diff >= 0 ? "▲" : "▼") + " " + Math.abs(diff).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + "</span></div>";
        }).join("");
        rt.querySelector(".w-head span").textContent = "на " + esc(list[0].Date || "") + ", сум";
        rt.querySelector(".w-body").outerHTML = '<div class="rates-list">' + rows + "</div>";
      }).catch(function () { rt.querySelector(".w-body").textContent = "Курсы временно недоступны. Смотрите на cbu.uz"; });
    }
  }

  function newsCard(n) {
    var ci = catInfo(n.category);
    var cover = safeUrl(n.image)
      ? '<div class="cover"><img src="' + esc(n.image) + '" alt="" loading="lazy" /></div>'
      : '<div class="cover c-' + ci[0] + '">' + svg(ci[1]) + "</div>";
    return '<a class="card news-card" href="#news/' + encodeURIComponent(n.id) + '">' + cover +
      '<span class="news-meta" style="color:var(--' + ci[0] + ')">' + esc(n.category) + " · " + fmtDate(n.date) + "</span>" +
      "<h3 style='margin:0'>" + esc(n.title) + '</h3><span class="muted small">' + esc(n.summary) + "</span></a>";
  }
  function newsRow(n) {
    return '<a class="card news-row" href="#news/' + encodeURIComponent(n.id) + '">' +
      '<div class="news-row-meta">' + tagHtml(n.category) + '<span class="small muted">' + esc(placeLabel(n.district)) + " · " + fmtDate(n.date) + "</span></div>" +
      "<b>" + esc(n.title) + "</b>" + (n.summary ? '<span class="small muted">' + esc(n.summary) + "</span>" : "") +
      (n.source ? '<span class="src">Источник: ' + esc(n.source) + "</span>" : "") + "</a>";
  }

  /* ---------- Поиск ---------- */
  function runSearch(term) {
    term = term.trim().toLowerCase();
    var box = document.getElementById("searchResults");
    if (!box) return;
    if (term.length < 2) { box.innerHTML = ""; return; }
    Promise.all([load("news"), load("courses"), load("clinics"), load("places"), load("offers")]).then(function (r) {
      var hits = [];
      function m() { return Array.prototype.some.call(arguments, function (s) { return String(s || "").toLowerCase().indexOf(term) >= 0; }); }
      r[0].forEach(function (n) { if (m(n.title, n.summary, n.category, n.district)) hits.push(["#news/" + n.id, "Новости", n.title]); });
      r[1].forEach(function (c) { if (m(c.title, c.summary)) hits.push(["#learn/" + c.id, "Курс", c.title]); });
      r[2].forEach(function (c) { if (m(c.name, c.district, c.type)) hits.push(["#health/clinics", "Здоровье", c.name]); });
      r[3].forEach(function (p) { if (m(p.name, p.kind)) hits.push(["#leisure", "Отдых", p.name]); });
      r[4].forEach(function (o) { if (m(o.bank, o.type)) hits.push(["#credits", "Кредиты", o.bank + " — " + o.type]); });
      box.innerHTML = hits.length
        ? '<div class="card stack">' + hits.slice(0, 8).map(function (h) {
            return '<a class="item" href="' + esc(h[0]) + '"><span class="tag">' + esc(h[1]) + '</span><span class="txt"><b>' + esc(h[2]) + "</b></span>" + chev() + "</a>";
          }).join("") + "</div>"
        : '<div class="card muted">Ничего не найдено. Попробуйте другое слово.</div>';
    });
  }

  /* ---------- Новости ---------- */
  function viewNews(id, sub) {
    return load("news").then(function (raw) {
      var list = sortNews(raw);
      if (id === "week" && sub) return newsWeekView(list, sub);
      if (id) {
        var n = list.find(function (x) { return String(x.id) === id; });
        if (!n) return '<div class="empty">Новость не найдена. <a href="#news">Все новости</a></div>';
        return '<article class="article">' +
          '<div class="page-head"><a class="icon-btn" href="#news" aria-label="Ко всем новостям">' + svg("back") + "</a>" +
          tagHtml(n.category) + "<span class='muted small'>" + esc(placeLabel(n.district)) + " · " + fmtDate(n.date) + "</span></div>" +
          "<h1>" + esc(n.title) + "</h1>" +
          (safeUrl(n.image) ? '<img src="' + esc(n.image) + '" alt="" style="border-radius:16px;margin:12px 0" />' : "") +
          '<div class="body">' + String(n.body || n.summary || "").split("\n").map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>" +
          '<div class="notice teal">Источник: <b>' + esc(n.source || "Imkon") + "</b>" +
            (safeUrl(n.link) ? ' · <a href="' + esc(n.link) + '" target="_blank" rel="noopener">читать полностью на сайте источника</a>' : "") + "</div>" +
        "</article>";
      }

      var latest = list.length ? dayOf(list[0].date) : new Date();
      var curWeek = weekStart(latest || new Date());
      var nextIssue = addDays(curWeek, 7);
      var cat = viewNews.cat || "Все";
      var district = viewNews.district || "";
      var districts = list.map(function (n) { return n.district; }).filter(function (d, i, a) { return d && WIDE.indexOf(d) < 0 && a.indexOf(d) === i; }).sort();
      function inWeek(n, ws) { var d = dayOf(n.date); return d && d >= ws && d < addDays(ws, 7); }
      function fits(n) {
        return (cat === "Все" || n.category === cat) &&
          (!district ||
            (district === "uz" ? n.district === "Весь Узбекистан" :
             district === "kk" ? n.district !== "Весь Узбекистан" :
             n.district === district || WIDE.indexOf(n.district || "") >= 0));
      }

      var pinned = list.filter(function (n) { return yes(n.pinned) && fits(n); }).slice(0, 2);
      var thisWeek = list.filter(function (n) { return inWeek(n, curWeek); });
      var digest = thisWeek.filter(function (n) { return yes(n.digest); });
      if (digest.length < 3) digest = digest.concat(thisWeek.filter(function (n) { return digest.indexOf(n) < 0 && !yes(n.pinned); })).slice(0, 3);
      var shownWeek = thisWeek.filter(function (n) { return fits(n) && !yes(n.pinned); });
      var earlier = list.filter(function (n) { return !inWeek(n, curWeek) && fits(n) && !yes(n.pinned); }).slice(0, 12);

      var weeks = {};
      list.forEach(function (n) { var d = dayOf(n.date); if (!d) return; var k = isoDay(weekStart(d)); if (k !== isoDay(curWeek)) weeks[k] = (weeks[k] || 0) + 1; });
      var weekKeys = Object.keys(weeks).sort().reverse().slice(0, 8);
      var cats = ["Все"].concat(CAT_ORDER);

      return '<div class="page-head"><a class="icon-btn" href="#home" aria-label="На главную">' + svg("back") + "</a>" +
          '<div style="flex:1;min-width:0"><h1>Новости</h1><div class="small muted">Обновлено ' +
          (latest ? latest.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" }) : "—") +
          " · следующий выпуск " + nextIssue.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + "</div></div></div>" +

        (digest.length ? '<section class="hero digest">' +
          '<div class="ornament" aria-hidden="true"></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;position:relative;z-index:1"><span class="pill">Дайджест недели</span><span class="small" style="opacity:.9">' + weekLabel(curWeek) + "</span></div>" +
          '<h2 style="margin:0;color:#fff;position:relative;z-index:1">Главное за неделю: Узбекистан и Каракалпакстан</h2>' +
          '<ol class="digest-list">' + digest.map(function (n) {
            return '<li><a href="#news/' + encodeURIComponent(n.id) + '"><span class="dg-cat">' + esc(n.category) + "</span> " + esc(n.title) + "</a></li>";
          }).join("") + "</ol>" +
          '<div style="position:relative;z-index:1"><a class="btn btn-sand" href="#news/week/' + isoDay(curWeek) + '">Читать дайджест</a></div>' +
        "</section>" : "") +

        '<div class="chips section" style="margin-top:16px">' + cats.map(function (c) {
          return '<button class="chip' + (c === cat ? " active" : "") + '" data-newscat="' + esc(c) + '">' + esc(c) + "</button>";
        }).join("") + "</div>" +
        '<div class="field" style="max-width:420px"><label for="news-district">География</label><select id="news-district" data-newsdistrict>' +
          '<option value="">Все новости</option>' +
          '<option value="uz"' + (district === "uz" ? " selected" : "") + ">Узбекистан: общие новости</option>" +
          '<option value="kk"' + (district === "kk" ? " selected" : "") + ">Только Каракалпакстан</option>" +
          (districts.length ? '<optgroup label="Город и районы">' + districts.map(function (d) { return "<option" + (d === district ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") + "</optgroup>" : "") +
        "</select></div>" +

        pinned.map(function (n) {
          return '<a class="card pinned" href="#news/' + encodeURIComponent(n.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3zM12 10v4M12 17v.5"/></svg>' +
            '<span class="stack" style="gap:3px"><span class="small" style="color:var(--red);font-weight:800">Важно · ' + esc(n.category) + "</span><b>" + esc(n.title) + "</b>" +
            (n.source ? '<span class="small muted">Источник: ' + esc(n.source) + "</span>" : "") + "</span></a>";
        }).join("") +

        '<section class="section"><div class="section-head"><h2>' + (cat === "Все" ? "Новости недели" : esc(cat) + ": новости недели") + "</h2></div>" +
          (shownWeek.length ? '<div class="grid grid-2">' + shownWeek.map(newsRow).join("") + "</div>"
            : '<div class="card muted">На этой неделе новостей по выбранной теме нет. Следующий выпуск — ' + nextIssue.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + ".</div>") +
        "</section>" +
        (earlier.length ? '<section class="section"><div class="section-head"><h2>Ранее</h2></div><div class="grid grid-2">' + earlier.map(newsRow).join("") + "</div></section>" : "") +

        '<section class="section grid grid-2" style="align-items:start">' +
          (CFG.TELEGRAM_URL && safeUrl(CFG.TELEGRAM_URL) ? '<div class="card stack"><b style="font-size:1.05rem">Получать дайджест каждую неделю</b><span class="small muted">Главные новости по понедельникам — в Telegram-канале Imkon.</span><a class="btn btn-primary" href="' + esc(CFG.TELEGRAM_URL) + '" target="_blank" rel="noopener">Подписаться в Telegram</a></div>' : "") +
          (weekKeys.length ? '<div class="card stack"><b style="font-size:1.05rem">Архив дайджестов</b>' + weekKeys.map(function (k) {
            return '<a class="item" href="#news/week/' + k + '"><span class="txt"><b>' + weekLabel(dayOf(k)) + "</b></span><span class='small muted'>" + weeks[k] + " " + plural(weeks[k], "новость", "новости", "новостей") + "</span>" + chev() + "</a>";
          }).join("") + "</div>" : "") +
        "</section>";
    });
  }
  function plural(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  }
  function newsWeekView(list, key) {
    var ws = dayOf(key);
    if (!ws) return '<div class="empty">Неделя не найдена. <a href="#news">Все новости</a></div>';
    ws = weekStart(ws);
    var items = list.filter(function (n) { var d = dayOf(n.date); return d && d >= ws && d < addDays(ws, 7); });
    var byCat = {};
    items.forEach(function (n) { (byCat[n.category] = byCat[n.category] || []).push(n); });
    var order = CAT_ORDER.concat(Object.keys(byCat).filter(function (c) { return CAT_ORDER.indexOf(c) < 0; }));
    return '<div class="page-head"><a class="icon-btn" href="#news" aria-label="Ко всем новостям">' + svg("back") + "</a>" +
        '<div style="flex:1"><h1>Дайджест: ' + weekLabel(ws) + '</h1><div class="small muted">' + items.length + " " + plural(items.length, "новость", "новости", "новостей") + "</div></div></div>" +
      (items.length ? order.filter(function (c) { return byCat[c]; }).map(function (c) {
        return '<section class="section"><div class="section-head"><h2>' + esc(c) + '</h2></div><div class="grid grid-2">' + byCat[c].map(newsRow).join("") + "</div></section>";
      }).join("") : '<div class="empty">За эту неделю новостей нет.</div>');
  }

  /* ---------- Здоровье и льготы ---------- */
  function viewHealth(anchor) {
    return Promise.all([load("health"), load("clinics")]).then(function (r) {
      var h = r[0], clinics = r[1];
      var districts = clinics.map(function (c) { return c.district; }).filter(function (d, i, a) { return d && a.indexOf(d) === i; });
      var cur = viewHealth.district || districts[0] || "";
      var list = clinics.filter(function (c) { return !cur || c.district === cur; });
      var html = pageHead("Здоровье и льготы") +
        '<div class="sos">' + h.sos.map(function (s) {
          return '<a class="' + (s.main ? "main" : "") + '" href="' + tel(s.num) + '"><b>' + esc(s.num) + '</b><span class="small" style="font-weight:600">' + esc(s.label) + "</span></a>";
        }).join("") + "</div>" +
        '<div class="chips" style="margin-top:14px">' +
          [["clinics", "Поликлиники"], ["free", "Бесплатное лечение"], ["rights", "Права пациента"], ["benefits", "Льготы"], ["trust", "Телефон доверия"]]
            .map(function (c) { return '<a class="chip" href="#health/' + c[0] + '" style="display:inline-flex;align-items:center">' + c[1] + "</a>"; }).join("") +
        "</div>" +

        '<section id="clinics" class="section" style="margin-top:6px"><div class="section-head"><h2>Поликлиники и больницы</h2></div>' +
          '<div class="field"><label for="district">Ваш район</label><select id="district" data-district>' +
            districts.map(function (d) { return "<option" + (d === cur ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") +
          "</select></div>" +
          '<div class="grid grid-2">' + list.map(function (c) {
            return '<div class="card stack" style="gap:6px"><span class="tag terra" style="align-self:flex-start">' + esc(c.type) + "</span>" +
              "<h3 style='margin:0'>" + esc(c.name) + '</h3><span class="muted small">' + esc(c.address) + '</span><span class="muted small">' + esc(c.hours) + (c.phone ? " · " + esc(c.phone) : "") + "</span>" +
              '<div class="btn-row" style="margin-top:6px">' +
                (c.phone ? '<a class="btn btn-primary" href="' + tel(c.phone) + '">Позвонить</a>' : "") +
                (safeUrl(c.map) ? '<a class="btn btn-soft" href="' + esc(c.map) + '" target="_blank" rel="noopener">Маршрут</a>' : "") +
              "</div></div>";
          }).join("") + "</div>" +
        "</section>" +

        '<section id="free" class="section card stack">' +
          '<div class="item">' + ico("healthPlus", "terra") + '<h2 style="margin:0">Бесплатное лечение</h2></div>' +
          '<p style="margin:0">' + esc(h.free_note) + "</p>" +
          h.free_steps.map(function (s, i) { return '<div class="step"><b>' + (i + 1) + "</b><span>" + esc(s) + "</span></div>"; }).join("") +
        "</section>" +

        '<section id="rights" class="section card stack">' +
          '<div class="item">' + ico("shield") + '<h2 style="margin:0">Права пациента</h2></div>' +
          '<ul class="bullets">' + h.rights.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" +
          '<div class="notice teal">' + esc(h.rights_note) + (safeUrl(h.rights_link) ? ' <a href="' + esc(h.rights_link) + '" target="_blank" rel="noopener">Полный текст закона</a>' : "") + "</div>" +
        "</section>" +

        '<section id="benefits" class="section card stack">' +
          '<div class="item">' + ico("ben", "ochre") + '<h2 style="margin:0">Социальные льготы</h2></div>' +
          h.benefits.map(function (b) {
            var href = safeUrl(b.link);
            return '<a class="item card" style="box-shadow:none" ' + (href ? 'href="' + esc(href) + '" target="_blank" rel="noopener"' : 'href="#apply"') + '><span class="txt"><b>' + esc(b.title) + "</b><span>" + esc(b.text) + "</span></span>" + chev() + "</a>";
          }).join("") +
          '<div class="notice">' + esc(h.benefits_note) + "</div>" +
        "</section>" +

        '<section id="trust" class="section trust">' +
          '<h2 style="margin:0 0 6px;color:#fff">Телефон доверия</h2>' +
          '<p style="margin:0;opacity:.95">Если вам тяжело, тревожно или не с кем поговорить — позвоните. Вы не одни.</p>' +
          h.trust.filter(function (t) { return t.num; }).map(function (t) {
            return '<a href="' + tel(t.num) + '"><span class="small">' + esc(t.label) + "</span><b>" + esc(t.num) + "</b></a>";
          }).join("") +
        "</section>";
      return { html: html, anchor: anchor };
    });
  }

  /* ---------- Обучение ---------- */
  function progress() { return store("progress") || {}; }
  function viewLearn(id) {
    return load("courses").then(function (courses) {
      var pr = progress();
      if (id) {
        var c = courses.find(function (x) { return x.id === id; });
        if (!c) return '<div class="empty">Курс не найден. <a href="#learn">Все курсы</a></div>';
        var done = pr[c.id] || [];
        return '<div class="page-head"><a class="icon-btn" href="#learn" aria-label="Ко всем курсам">' + svg("back") + "</a><h1>" + esc(c.title) + "</h1></div>" +
          '<p class="muted">' + esc(c.summary) + " · " + esc(c.level) + "</p>" +
          '<div class="bar" style="max-width:420px"><i style="width:' + Math.round(done.length / c.lessons.length * 100) + '%"></i></div>' +
          '<p class="small muted">Пройдено ' + done.length + " из " + c.lessons.length + "</p>" +
          '<div style="max-width:760px">' + c.lessons.map(function (l, i) {
            var isDone = done.indexOf(i) >= 0;
            return '<details class="lesson' + (isDone ? " done" : "") + '"' + (i === 0 && !done.length ? " open" : "") + ">" +
              '<summary><span class="done-dot">' + (isDone ? "✓" : "") + "</span>" + (i + 1) + ". " + esc(l.title) + "</summary>" +
              '<div class="body">' + l.text.split("\n").map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
                (l.quiz ? '<div class="card" style="box-shadow:none;background:var(--bg)"><b>Проверьте себя: ' + esc(l.quiz.q) + "</b>" +
                  l.quiz.options.map(function (o, j) {
                    return '<button class="quiz-opt" data-course="' + esc(c.id) + '" data-lesson="' + i + '" data-opt="' + j + '" data-answer="' + l.quiz.answer + '">' + esc(o) + "</button>";
                  }).join("") + "</div>" : "") +
              "</div></details>";
          }).join("") + "</div>";
      }
      var total = 0, doneAll = 0;
      courses.forEach(function (c) { total += c.lessons.length; doneAll += (pr[c.id] || []).length; });
      var pct = total ? Math.round(doneAll / total * 100) : 0;
      var next = null;
      courses.some(function (c) {
        var d = pr[c.id] || [];
        for (var i = 0; i < c.lessons.length; i++) if (d.indexOf(i) < 0) { next = { c: c, l: c.lessons[i] }; return true; }
        return false;
      });
      return pageHead("Обучение") +
        '<div class="seg"><a class="active" href="#learn">Курсы</a><a href="#community">Сообщество</a></div>' +
        '<div class="progress-card"><div class="ring" style="background:conic-gradient(#fff ' + pct * 3.6 + 'deg, rgba(255,255,255,.25) 0)"><span style="background:var(--terra);width:48px;height:48px;border-radius:50%;display:grid;place-items:center">' + pct + "%</span></div>" +
          '<div><div class="small" style="opacity:.9">Ваш прогресс</div><b style="font-size:1.15rem">' + doneAll + " из " + total + " уроков</b>" +
          (next ? '<div class="small" style="opacity:.9">Следующий: «' + esc(next.l.title) + "»</div>" : '<div class="small">Все курсы пройдены!</div>') + "</div></div>" +
        '<section class="section"><div class="section-head"><h2>Курсы</h2></div><div class="grid grid-3">' +
          courses.map(function (c) {
            var d = (pr[c.id] || []).length;
            var colors = { t: "terra", p: "primary", a: "ochre" };
            var icons = { money: "calc", digital: "card", business: "park" };
            return '<a class="card" href="#learn/' + esc(c.id) + '" style="color:var(--ink)"><div class="item">' + ico(icons[c.id] || "learn", colors[c.color] || "terra") +
              '<span class="txt"><b>' + esc(c.title) + "</b><span>" + c.lessons.length + " уроков · " + esc(c.level) + "</span></span></div>" +
              '<div class="bar"><i style="width:' + Math.round(d / c.lessons.length * 100) + '%"></i></div><span class="small muted">' +
              (d ? "Пройдено " + d + " из " + c.lessons.length : "Ещё не начат") + "</span></a>";
          }).join("") +
        "</div></section>" +
        '<section class="section card item">' + ico("group") + '<span class="txt"><b>Социальное обучение</b><span>Учебные группы по районам, вопросы и ответы экспертов</span></span><a class="btn btn-soft" href="#community">Открыть</a></section>';
    });
  }

  function viewCommunity() {
    return load("questions").then(function (qs) {
      return pageHead("Сообщество") +
        '<div class="seg"><a href="#learn">Курсы</a><a class="active" href="#community">Сообщество</a></div>' +
        '<div class="grid grid-2" style="align-items:start">' +
          '<div class="stack">' +
            '<div class="card stack">' +
              '<div class="item">' + ico("group") + '<span class="txt"><b>Учебная группа</b><span>Финграмотность вместе</span></span></div>' +
              '<p class="muted" style="margin:0">Хотите учиться вместе с соседями? Оставьте заявку — мы соберём группу в вашем районе и пришлём время встречи.</p>' +
              '<a class="btn btn-primary" href="#apply?topic=Учебная группа">Записаться в группу</a>' +
            "</div>" +
            '<form class="card" data-form="question"><h2>Задать вопрос</h2>' +
              '<div class="field"><label for="qa-name">Ваше имя</label><input id="qa-name" name="name" required maxlength="60" /></div>' +
              '<div class="field"><label for="qa-topic">Тема</label><select id="qa-topic" name="topic"><option>Кредиты</option><option>Безопасность</option><option>Здоровье</option><option>Льготы</option><option>Бизнес</option><option>Другое</option></select></div>' +
              '<div class="field"><label for="qa-text">Вопрос</label><textarea id="qa-text" name="question" rows="3" required maxlength="1000" placeholder="Например: как проверить, что банк настоящий?"></textarea></div>' +
              '<button class="btn btn-primary btn-block">Отправить вопрос</button>' +
              '<p class="small muted" style="margin:8px 0 0">Ответ появится здесь после проверки модератором.</p></form>' +
          "</div>" +
          '<div class="card"><h2>Вопросы и ответы</h2>' +
            (qs.length ? qs.map(function (q) {
              return '<div class="qa"><span class="small muted">' + esc(q.author) + " · " + esc(q.topic) + "</span><div><b>" + esc(q.question) + "</b></div>" +
                (q.answer ? '<div class="a">' + esc(q.answer) + '<div class="small" style="color:var(--terra);font-weight:700;margin-top:4px">' + esc(q.answered_by || "Команда Imkon") + "</div></div>" : '<div class="small muted">Ждёт ответа</div>') + "</div>";
            }).join("") : '<p class="muted">Вопросов пока нет. Будьте первым!</p>') +
          "</div>" +
        "</div>";
    });
  }

  /* ---------- Кредиты ---------- */
  var calc = { amount: 20000000, term: 24, rate: 24, kind: "annuity" };
  function schedule() {
    var r = calc.rate / 100 / 12, n = calc.term, P = calc.amount, rows = [], bal = P, total = 0;
    for (var i = 1; i <= n; i++) {
      var interest = bal * r, principal, pay;
      if (calc.kind === "annuity") {
        pay = r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
        principal = pay - interest;
      } else {
        principal = P / n; pay = principal + interest;
      }
      bal = Math.max(0, bal - principal); total += pay;
      rows.push([i, pay, principal, interest, bal]);
    }
    return { rows: rows, total: total, first: rows[0] ? rows[0][1] : 0 };
  }
  function calcResultHtml() {
    var s = schedule();
    return '<div class="small" style="font-weight:600">' + (calc.kind === "annuity" ? "Платёж в месяц" : "Первый платёж") + "</div>" +
      '<div class="big">' + fmt(s.first) + " сум</div>" +
      '<div style="margin-top:10px"><div class="kv"><span>Переплата</span><b>' + fmt(s.total - calc.amount) + ' сум</b></div><div class="kv"><span>Всего выплатите</span><b>' + fmt(s.total) + " сум</b></div></div>" +
      '<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">График платежей</summary><div class="table-wrap"><table><thead><tr><th>Мес.</th><th>Платёж</th><th>Долг</th><th>Проценты</th><th>Остаток</th></tr></thead><tbody>' +
        s.rows.map(function (r) { return "<tr><td>" + r[0] + "</td><td>" + fmt(r[1]) + "</td><td>" + fmt(r[2]) + "</td><td>" + fmt(r[3]) + "</td><td>" + fmt(r[4]) + "</td></tr>"; }).join("") +
      "</tbody></table></div></details>";
  }
  function viewCredits() {
    return load("offers").then(function (offers) {
      var types = ["Все"].concat(offers.map(function (o) { return o.type; }).filter(function (t, i, a) { return a.indexOf(t) === i; }));
      var cur = viewCredits.type || "Все";
      var shown = offers.filter(function (o) { return cur === "Все" || o.type === cur; });
      var demo = offers.some(function (o) { return /пример/i.test(o.bank); });
      function sumShort(n) { n = Number(n); return n >= 1e9 ? fmt(n / 1e9) + " млрд" : n >= 1e6 ? fmt(n / 1e6) + " млн" : fmt(n); }
      return pageHead("Кредиты и банки") +
        '<section class="card calc">' +
          '<div><h2>Кредитный калькулятор</h2>' +
            '<div class="field"><label for="c-amount">Сумма <span class="range-val" id="v-amount">' + fmt(calc.amount) + ' сум</span></label><input type="range" id="c-amount" data-calc="amount" min="1000000" max="300000000" step="1000000" value="' + calc.amount + '" /></div>' +
            '<div class="field"><label for="c-term">Срок <span class="range-val" id="v-term">' + calc.term + ' мес.</span></label><input type="range" id="c-term" data-calc="term" min="3" max="240" step="1" value="' + calc.term + '" /></div>' +
            '<div class="field"><label for="c-rate">Ставка <span class="range-val" id="v-rate">' + calc.rate + '% годовых</span></label><input type="range" id="c-rate" data-calc="rate" min="1" max="60" step="0.5" value="' + calc.rate + '" /></div>' +
            '<div class="chips" style="margin:0"><button class="chip' + (calc.kind === "annuity" ? " active" : "") + '" data-kind="annuity">Аннуитетный</button><button class="chip' + (calc.kind === "diff" ? " active" : "") + '" data-kind="diff">Дифференцированный</button></div>' +
          "</div>" +
          '<div class="calc-result" id="calcResult">' + calcResultHtml() + "</div>" +
        "</section>" +
        '<section class="section"><div class="section-head"><h2>Предложения банков</h2><span class="muted small">' + shown.length + " шт.</span></div>" +
          '<div class="chips">' + types.map(function (t) { return '<button class="chip' + (t === cur ? " active" : "") + '" data-ctype="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>" +
          '<div class="grid grid-3">' + shown.map(function (o) {
            var link = safeUrl(o.link);
            return '<div class="card offer"><div class="item"><span class="bank-logo" style="background:' + esc(/^#[0-9a-f]{3,6}$/i.test(o.color) ? o.color : "#0d7480") + '">' + esc(String(o.bank).replace(/^Банк\s*/i, "").charAt(0) || "Б") + '</span><span class="txt"><b>' + esc(o.bank) + "</b><span>" + esc(o.type) + "</span></span></div>" +
              '<div class="stats"><div><b>от ' + esc(o.rate) + '%</b><span>ставка</span></div><div><b>' + esc(o.term_max) + ' мес.</b><span>срок до</span></div><div><b>' + sumShort(o.amount_max) + "</b><span>сумма до</span></div></div>" +
              '<span class="small muted">' + esc(o.features) + "</span>" +
              '<div class="btn-row"><button class="btn btn-soft" data-use-rate="' + esc(o.rate) + '" data-use-term="' + esc(o.term_max) + '">Посчитать</button>' +
              (link ? '<a class="btn btn-primary" href="' + esc(link) + '" target="_blank" rel="noopener">На сайт банка</a>' : '<a class="btn btn-primary" href="#apply?topic=' + encodeURIComponent(o.bank + " — " + o.type) + '">Консультация</a>') +
              "</div></div>";
          }).join("") + "</div>" +
        "</section>" +
        '<div class="notice section">' + (demo ? "Банки и цифры здесь — примеры. Реальные условия добавьте в Google Таблицу (лист offers). " : "") +
          "Расчёт справочный и не является финансовой рекомендацией. Перед подписанием договора уточняйте полную стоимость кредита в банке.</div>";
    });
  }

  /* ---------- Отдых ---------- */
  var PLACE_CATS = [
    ["all", "Все", "map", "primary"], ["food", "Кафе и рестораны", "food", "ochre"], ["shop", "Торговля и базары", "shop", "primary"],
    ["park", "Парки и отдых", "park", "terra"], ["culture", "Музеи и театр", "museum", "red"], ["sport", "Спорт", "sport", "terra"],
    ["kids", "Для детей", "kids", "ochre"], ["travel", "Туризм", "travel", "red"]
  ];
  function viewLeisure(anchor) {
    return Promise.all([load("places"), load("events")]).then(function (r) {
      var places = r[0], events = r[1].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var cur = viewLeisure.cat || "all";
      var featured = places.find(function (p) { return p.featured === true || p.featured === "TRUE" || p.featured === "да"; });
      var shown = places.filter(function (p) { return p !== featured && (cur === "all" || p.category === cur); });
      var catOf = {}; PLACE_CATS.forEach(function (c) { catOf[c[0]] = c; });
      var html = pageHead("Развлечения и отдых") +
        '<div class="tiles">' + PLACE_CATS.slice(1).map(function (c) {
          return '<button class="tile' + (cur === c[0] ? " active" : "") + '" data-pcat="' + c[0] + '" style="cursor:pointer;font:inherit' + (cur === c[0] ? ";outline:2px solid var(--primary)" : "") + '">' + ico(c[2], c[3]) + "<b>" + c[1] + "</b></button>";
        }).join("") + "</div>" +
        (featured ? '<section class="section feature">' +
          (safeUrl(featured.photo) ? '<div class="cover"><img src="' + esc(featured.photo) + '" alt="" /></div>' : '<div class="cover">' + svg("museum") + "</div>") +
          '<div class="in"><div class="small" style="opacity:.85;font-weight:700">Гордость Каракалпакстана</div><h2 style="margin:4px 0;color:#fff">' + esc(featured.name) + "</h2>" +
          '<div class="small" style="opacity:.92">' + [featured.address, featured.hours, featured.price].filter(Boolean).map(esc).join(" · ") + "</div></div></section>" : "") +
        '<section class="section"><div class="section-head"><h2>' + (cur === "all" ? "Места" : esc(catOf[cur][1])) + "</h2>" +
          (cur !== "all" ? '<button class="chip" data-pcat="all">Показать все</button>' : "") + "</div>" +
          (shown.length ? '<div class="grid grid-2">' + shown.map(function (p) {
            var c = catOf[p.category] || catOf.all;
            return '<div class="card place"><div class="ph c-' + c[3] + '">' + (safeUrl(p.photo) ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" />' : svg(c[2])) + "</div>" +
              '<div class="stack" style="gap:3px;min-width:0"><b>' + esc(p.name) + '</b><span class="small muted">' + esc(p.kind) + (p.price ? " · " + esc(p.price) : "") + "</span>" +
              '<span class="small muted">' + [p.address, p.hours].filter(Boolean).map(esc).join(" · ") + "</span>" +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">' + (p.tags ? String(p.tags).split(",").map(function (t) { return '<span class="tag">' + esc(t.trim()) + "</span>"; }).join("") : "") +
                (p.phone ? '<a class="tag ochre" href="' + tel(p.phone) + '">Позвонить</a>' : "") + (safeUrl(p.map) ? '<a class="tag terra" href="' + esc(p.map) + '" target="_blank" rel="noopener">Маршрут</a>' : "") + "</div></div></div>";
          }).join("") + "</div>" : '<div class="card muted">В этой категории пока пусто. Знаете хорошее место? <a href="#add-place">Добавьте его</a>.</div>') +
        "</section>" +
        '<section id="events" class="section"><div class="section-head"><h2>Афиша</h2></div><div class="grid grid-2">' +
          events.map(function (e) {
            var d = new Date(e.date);
            return '<div class="card item"><div class="event-date c-primary"><b>' + (isNaN(d) ? "—" : d.getDate()) + "</b><span>" + (isNaN(d) ? "" : d.toLocaleDateString("ru-RU", { month: "short" })) + "</span></div>" +
              '<span class="txt"><b>' + esc(e.title) + "</b><span>" + [e.place, e.time, e.price].filter(Boolean).map(esc).join(" · ") + "</span></span></div>";
          }).join("") + "</div></section>" +
        '<section class="section card stack" style="background:var(--ochre-soft)"><h2 style="margin:0;color:var(--ochre-ink)">У вас кафе, магазин или клуб?</h2>' +
          '<p style="margin:0;color:var(--ochre-ink)">Добавьте заведение в каталог Imkon — жители Каракалпакстана увидят адрес, часы работы и контакты.</p>' +
          '<div><a class="btn btn-ochre" href="#add-place">Добавить заведение</a></div></section>';
      return { html: html, anchor: anchor };
    });
  }

  /* ---------- Полезное ---------- */
  function viewInfo() {
    return load("info").then(function (info) {
      return pageHead("Полезное") +
        '<section><h2>Экстренные службы</h2><div class="phones">' + info.phones.map(function (p) {
          return '<a class="card phone" href="' + tel(p.num) + '"><b>' + esc(p.num) + '</b><span class="small muted">' + esc(p.label) + "</span></a>";
        }).join("") + "</div></section>" +
        info.groups.map(function (g) {
          return '<section class="section"><h2>' + esc(g.title) + '</h2><div class="grid grid-2">' + g.items.map(function (it) {
            var href = safeUrl(it.link);
            var ext = /^https?:/i.test(href);
            var colors = { p: "primary", t: "terra", a: "ochre", r: "red" };
            return "<" + (href ? 'a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") : "div") + ' class="card item">' +
              ico("info", colors[it.color] || "primary") + '<span class="txt"><b>' + esc(it.title) + "</b><span>" + esc(it.text) + "</span></span>" + (href ? chev() : "") + "</" + (href ? "a" : "div") + ">";
          }).join("") + "</div></section>";
        }).join("");
    });
  }

  /* ---------- Формы ---------- */
  function viewApply(params) {
    var topic = params.topic || "";
    return Promise.resolve(pageHead("Консультация") +
      '<form class="card" data-form="application" style="max-width:640px">' +
        '<p class="muted">Оставьте заявку — специалист перезвонит и бесплатно поможет разобраться: кредит, льготы, документы, учёба.</p>' +
        '<div class="row"><div class="field"><label for="a-name">Имя</label><input id="a-name" name="name" required maxlength="60" autocomplete="name" /></div>' +
        '<div class="field"><label for="a-phone">Телефон</label><input id="a-phone" name="phone" type="tel" required placeholder="+998 __ ___ __ __" autocomplete="tel" pattern="[+0-9 ()-]{9,20}" /></div></div>' +
        '<div class="row"><div class="field"><label for="a-district">Район</label><input id="a-district" name="district" placeholder="Например: Нукус" maxlength="60" /></div>' +
        '<div class="field"><label for="a-topic">Тема</label><input id="a-topic" name="topic" value="' + esc(topic) + '" placeholder="Кредит, льготы, учёба…" maxlength="120" /></div></div>' +
        '<div class="field"><label for="a-msg">Комментарий</label><textarea id="a-msg" name="message" rows="3" maxlength="1000"></textarea></div>' +
        '<label class="checkbox"><input type="checkbox" name="consent" required /> Согласен(на) на обработку моих данных для обратной связи</label>' +
        '<button class="btn btn-primary btn-block" style="margin-top:14px">Отправить заявку</button>' +
      "</form>");
  }
  function viewAddPlace() {
    return Promise.resolve(pageHead("Добавить заведение") +
      '<form class="card" data-form="place" style="max-width:640px">' +
        '<p class="muted">После проверки модератором заведение появится в каталоге «Отдых».</p>' +
        '<div class="field"><label for="p-name">Название</label><input id="p-name" name="name" required maxlength="100" /></div>' +
        '<div class="row"><div class="field"><label for="p-cat">Категория</label><select id="p-cat" name="category">' +
          PLACE_CATS.slice(1).map(function (c) { return '<option value="' + c[0] + '">' + c[1] + "</option>"; }).join("") + "</select></div>" +
        '<div class="field"><label for="p-kind">Тип</label><input id="p-kind" name="kind" placeholder="Кафе, магазин, клуб…" maxlength="60" /></div></div>' +
        '<div class="field"><label for="p-addr">Адрес</label><input id="p-addr" name="address" required maxlength="200" /></div>' +
        '<div class="row"><div class="field"><label for="p-hours">Часы работы</label><input id="p-hours" name="hours" maxlength="60" /></div>' +
        '<div class="field"><label for="p-phone">Телефон</label><input id="p-phone" name="phone" type="tel" maxlength="20" /></div></div>' +
        '<div class="field"><label for="p-contact">Ваше имя и телефон для связи</label><input id="p-contact" name="contact" required maxlength="100" /></div>' +
        '<button class="btn btn-ochre btn-block">Отправить на проверку</button>' +
      "</form>");
  }

  /* ---------- Маршрутизатор ---------- */
  function parse() {
    var h = decodeURIComponent(location.hash.replace(/^#/, "")) || "home";
    var q = {}, i = h.indexOf("?");
    if (i >= 0) { h.slice(i + 1).split("&").forEach(function (kv) { var p = kv.split("="); q[p[0]] = p.slice(1).join("="); }); h = h.slice(0, i); }
    var parts = h.split("/");
    return { name: parts[0], arg: parts[1], sub: parts[2], params: q };
  }
  var routes = {
    home: viewHome, news: viewNews, health: viewHealth, learn: viewLearn, community: viewCommunity,
    credits: viewCredits, leisure: viewLeisure, info: viewInfo, apply: viewApply, "add-place": viewAddPlace
  };
  var navGroup = { community: "learn", "add-place": "leisure", apply: "home" };

  /* ---------- Админ-панель (#admin): скрипт грузится только по этому адресу ---------- */
  function renderAdmin() {
    document.body.classList.add("admin-mode");
    clearInterval(slider.timer);
    var go = function () { window.ImkonAdmin.mount(app); window.scrollTo(0, 0); };
    if (window.ImkonAdmin) return go();
    app.innerHTML = '<div class="loader">Загрузка…</div>';
    var s = document.createElement("script");
    s.src = "admin.js?v=2"; s.onload = go;
    s.onerror = function () { app.innerHTML = '<div class="empty">Не удалось загрузить админ-панель.</div>'; };
    document.head.appendChild(s);
  }

  function render() {
    var r = parse();
    if (r.name === "admin") return renderAdmin();
    document.body.classList.remove("admin-mode");
    var fn = routes[r.name];
    if (!fn) { r = { name: "home" }; fn = viewHome; }
    var active = navGroup[r.name] || r.name;
    document.querySelectorAll("[data-route]").forEach(function (a) { a.classList.toggle("active", a.getAttribute("data-route") === active); });
    var arg = r.name === "apply" ? r.params : r.arg;
    Promise.resolve(fn(arg, r.sub)).then(function (out) {
      var html = typeof out === "string" ? out : out.html;
      var anchor = typeof out === "string" ? null : out.anchor;
      clearInterval(slider.timer);
      app.innerHTML = html;
      startSlider();
      loadWidgets();
      var el = anchor && document.getElementById(anchor);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo(0, 0);
    }).catch(function (e) {
      console.error(e);
      app.innerHTML = '<div class="empty">Не удалось загрузить данные. Проверьте интернет и обновите страницу.</div>';
    });
  }

  /* ---------- События ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button, a");
    if (!t) return;
    if (t.dataset.slide) { e.preventDefault(); clearInterval(slider.timer); goSlide(slider.i + Number(t.dataset.slide)); }
    else if (t.dataset.dot !== undefined) { e.preventDefault(); clearInterval(slider.timer); goSlide(Number(t.dataset.dot)); }
    else if (t.dataset.newscat) { viewNews.cat = t.dataset.newscat; render(); }
    else if (t.dataset.ctype) { viewCredits.type = t.dataset.ctype; render(); }
    else if (t.dataset.pcat) { viewLeisure.cat = t.dataset.pcat; render(); }
    else if (t.dataset.kind) {
      calc.kind = t.dataset.kind;
      document.querySelectorAll("[data-kind]").forEach(function (b) { b.classList.toggle("active", b === t); });
      document.getElementById("calcResult").innerHTML = calcResultHtml();
    }
    else if (t.dataset.useRate) {
      calc.rate = Number(t.dataset.useRate); calc.term = Math.min(Number(t.dataset.useTerm) || calc.term, 240);
      render(); toast("Ставка " + calc.rate + "% подставлена в калькулятор");
    }
    else if (t.classList.contains("quiz-opt")) {
      var ok = t.dataset.opt === t.dataset.answer;
      t.classList.add(ok ? "right" : "wrong");
      if (ok) {
        var pr = progress(), id = t.dataset.course, n = Number(t.dataset.lesson);
        pr[id] = pr[id] || [];
        if (pr[id].indexOf(n) < 0) pr[id].push(n);
        store("progress", pr);
        toast("Верно! Урок пройден");
        var det = t.closest(".lesson"); det.classList.add("done"); det.querySelector(".done-dot").textContent = "✓";
      } else toast("Не совсем. Перечитайте урок и попробуйте ещё раз");
    }
  });

  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.dataset.calc) {
      calc[t.dataset.calc] = Number(t.value);
      document.getElementById("v-amount").textContent = fmt(calc.amount) + " сум";
      document.getElementById("v-term").textContent = calc.term + " мес.";
      document.getElementById("v-rate").textContent = calc.rate + "% годовых";
      document.getElementById("calcResult").innerHTML = calcResultHtml();
    }
    if (t.id === "q") { clearTimeout(runSearch._t); var v = t.value; runSearch._t = setTimeout(function () { runSearch(v); }, 250); }
  });

  document.addEventListener("change", function (e) {
    if (e.target.dataset.district !== undefined) { viewHealth.district = e.target.value; render(); }
    if (e.target.dataset.newsdistrict !== undefined) { viewNews.district = e.target.value; render(); }
  });

  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f.dataset.search !== undefined) { e.preventDefault(); runSearch(f.q.value); return; }
    if (!f.dataset.form) return;
    e.preventDefault();
    var data = {};
    new FormData(f).forEach(function (v, k) { data[k] = String(v).slice(0, 1000); });
    var btn = f.querySelector("button"); btn.disabled = true;
    send(f.dataset.form, data).then(function () {
      f.reset();
      toast(f.dataset.form === "question" ? "Спасибо! Вопрос отправлен модератору" : f.dataset.form === "place" ? "Спасибо! Заведение отправлено на проверку" : "Спасибо! Мы свяжемся с вами");
    }).catch(function () { toast("Не удалось отправить. Попробуйте ещё раз"); })
      .then(function () { btn.disabled = false; });
  });

  window.addEventListener("hashchange", render);
  render();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
