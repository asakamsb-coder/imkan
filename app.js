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
    return dayMonth(d);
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
    t.textContent = trOr(msg); t.classList.add("show");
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


  /* ---------- Языки: ru / qq / uz ---------- */
  var LANGS = ["ru", "qq", "uz"];          // порядок столбцов в словарях
  var ACTIVE_LANGS = ["uz", "ru"];         // языки на сайте: узбекский — главный, русский — второй (каракалпакский отключён)
  // Язык по умолчанию — узбекский; если посетитель выбрал другой, запоминаем его выбор
  var DEFAULT_LANG = "uz";
  var LANG = (function () { try { var v = localStorage.getItem("imkon:lang"); return ACTIVE_LANGS.indexOf(v) >= 0 ? v : DEFAULT_LANG; } catch (e) { return DEFAULT_LANG; } })();
  var DICT = {
    home: ["Главная", "Bas bet", "Bosh sahifa"], news: ["Новости", "Jańalıqlar", "Yangiliklar"],
    health: ["Здоровье", "Densawlıq", "Sog‘liq"], learn: ["Обучение", "Oqıw", "Ta’lim"],
    credits: ["Кредиты", "Kreditler", "Kreditlar"], leisure: ["Отдых", "Dem alıw", "Dam olish"],
    info: ["Полезное", "Paydalı", "Foydali"], cta: ["Консультация", "Konsultaciya", "Maslahat"],
    region: ["Каракалпакстан", "Qaraqalpaqstan", "Qoraqalpog‘iston"],
    foot1: ["— некоммерческая информационная платформа для жителей Республики Каракалпакстан.",
      "— Qaraqalpaqstan Respublikası turǵınları ushın kommerciyalıq emes maǵlıwmat platforması.",
      "— Qoraqalpog‘iston Respublikasi aholisi uchun notijorat axborot platformasi."],
    foot2: ["Сведения о банковских продуктах справочные и не являются финансовой рекомендацией. Медицинская информация не заменяет консультацию врача. Точные условия уточняйте в организациях.",
      "Bank ónimleri haqqındaǵı maǵlıwmatlar tek maǵlıwmat ushın berilgen hám qarjılıq usınıs emes. Medicinalıq maǵlıwmat shıpaker keńesin almastırmaydı. Anıq shártlerdi shólkemlerden biliń.",
      "Bank mahsulotlari haqidagi ma’lumotlar ma’lumot uchun berilgan va moliyaviy tavsiya emas. Tibbiy ma’lumot shifokor maslahatini almashtirmaydi. Aniq shartlarni tashkilotlardan aniqlang."],
    loading: ["Загрузка…", "Júklenbekte…", "Yuklanmoqda…"],
    weather: ["Погода в Нукусе", "Nókiste hawa rayı", "Nukusda ob-havo"], today: ["сегодня", "búgin", "bugun"],
    rates: ["Курс валют ЦБ", "OB valyuta kursı", "MB valyuta kursi"], sum: ["сум", "swm", "so‘m"], on: ["на", "", ""],
    day: ["днём", "kúndiz", "kunduzi"], night: ["ночью", "túnde", "kechasi"],
    calcLink: ["Кредитный калькулятор →", "Kredit kalkulyatorı →", "Kredit kalkulyatori →"],
    search: ["Поиск по сайту", "Sayt boyınsha izlew", "Sayt bo‘yicha qidiruv"],
    searchPh: ["Поиск: кредит, поликлиника, курс, новости…", "Izlew: kredit, emlewxana, kurs, jańalıqlar…", "Qidiruv: kredit, poliklinika, kurs, yangiliklar…"],
    quick: ["Быстрый доступ", "Tez kiriw", "Tezkor kirish"], benefits: ["Льготы", "Jeńillikler", "Imtiyozlar"], events: ["Афиша", "Afisha", "Afisha"],
    regionNews: ["Новости", "Jańalıqlar", "Yangiliklar"], allNews: ["Все новости", "Barlıq jańalıqlar", "Barcha yangiliklar"],
    calcT: ["Кредитный калькулятор", "Kredit kalkulyatorı", "Kredit kalkulyatori"],
    calcS: ["Платёж и переплата — до похода в банк", "Tólem hám artıqsha tólem — bankke barmastan aldın", "To‘lov va ortiqcha to‘lov — bankka borishdan oldin"],
    freeT: ["Бесплатное лечение", "Biypul emlew", "Bepul davolanish"],
    freeS: ["Как получить помощь из госпакета", "Mámleket paketinen járdem alıw", "Davlat paketidan yordam olish"],
    commT: ["Вопрос сообщества", "Jámiyet sorawı", "Jamoa savoli"], commAll: ["Все вопросы и ответы", "Barlıq sorawlar hám juwaplar", "Barcha savol va javoblar"],
    ratesErr: ["Курсы временно недоступны. Смотрите на cbu.uz", "Kurslar waqtınsha joq. cbu.uz saytın qarań", "Kurslar vaqtincha mavjud emas. cbu.uz saytiga qarang"],
    langLabel: ["Язык", "Til", "Til"], city: ["Нукус", "Nókis", "Nukus"], now: ["Сейчас", "Házir", "Hozir"],
    todayCap: ["Сегодня", "Búgin", "Bugun"], maxS: ["Макс.:", "Maks.:", "Maks.:"], minS: ["Мин.:", "Min.:", "Min.:"],
    days5: ["Прогноз на 5 дней", "5 kúnlik boljaw", "5 kunlik prognoz"], per7: ["7 дней", "7 kún", "7 kun"], perM: ["Месяц", "Ay", "Oy"], perY: ["Год", "Jıl", "Yil"]
  };
  function T(k) { var v = DICT[k]; return v ? (v[LANGS.indexOf(LANG)] || v[0]) : k; }
  var CUR_NAMES = { USD: ["Доллар", "Dollar", "Dollar"], EUR: ["Евро", "Evro", "Yevro"], RUB: ["Рубль", "Rubl", "Rubl"], CNY: ["Юань", "Yuan", "Yuan"] };
  var WMO_T = { qq: { 0: "Ashıq", 1: "Az bultlı", 2: "Bultlı", 3: "Bultlı", 45: "Duman", 48: "Duman", 61: "Jawın", 63: "Jawın", 65: "Kúshli jawın", 71: "Qar", 73: "Qar", 75: "Kúshli qar", 80: "Nóser", 81: "Nóser", 85: "Qar", 86: "Kúshli qar", 95: "Gúldirmama" },
    uz: { 0: "Ochiq", 1: "Kam bulutli", 2: "Qisman bulutli", 3: "Bulutli", 45: "Tuman", 48: "Tuman", 51: "Shivalama", 53: "Shivalama", 61: "Yengil yomg‘ir", 63: "Yomg‘ir", 65: "Kuchli yomg‘ir", 71: "Yengil qor", 73: "Qor", 75: "Kuchli qor", 80: "Jala", 81: "Jala", 85: "Qor", 86: "Kuchli qor", 95: "Momaqaldiroq" } };
  // Язык новости: колонка lang в таблице, иначе определяем по тексту
  function detectLang(t) {
    t = String(t || "");
    if (/[áǵńóúıÁǴŃÓÚ]|[әөүңӘӨҮҢ]/.test(t)) return "qq";
    var cyr = (t.match(/[а-яё]/gi) || []).length, lat = (t.match(/[a-z]/gi) || []).length;
    if (cyr >= lat) return /[ўқғҳЎҚҒҲ]/.test(t) ? "uz" : "ru";
    return "uz";
  }
  function newsLang(n) { var l = String(n.lang || "").trim().toLowerCase(); return LANGS.indexOf(l) >= 0 ? l : detectLang(n.title + " " + (n.summary || "")); }
  // Строго: на каждой версии сайта — только новости на её языке
  function byLang(list) { return list.filter(function (n) { return newsLang(n) === LANG; }); }
  function applyLang() {
    document.documentElement.lang = LANG === "qq" ? "kaa" : LANG;
    if (!applyLang.title) applyLang.title = document.title;
    document.title = trOr(applyLang.title);
    document.querySelectorAll("[data-t]").forEach(function (el) { el.textContent = T(el.getAttribute("data-t")); });
    document.querySelectorAll("[data-lang]").forEach(function (b) {
      var on = b.getAttribute("data-lang") === LANG;
      b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function setLang(l) {
    if (ACTIVE_LANGS.indexOf(l) < 0 || l === LANG) return;
    LANG = l;
    try { localStorage.setItem("imkon:lang", l); } catch (e) {}
    applyLang(); render();
  }

  /* ---------- Переводчик: словарь i18n.js + шаблоны для текстов с числами и датами ---------- */
  var TR = window.IMKON_TR || {};
  var LI = { qq: 0, uz: 1 };
  var CYR = /[А-Яа-яЁё]/;
  var MONTHS = {
    ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
    qq: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"],
    uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"]
  };
  var MONTHS_SHORT = { ru: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"], qq: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"], uz: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"] };
  var WD = { ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"], qq: ["Ek", "Dú", "Si", "Sá", "Pi", "Ju", "Sh"], uz: ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"] };
  function dayMonth(d) { return LANG === "ru" ? d.getDate() + " " + MONTHS.ru[d.getMonth()] : d.getDate() + "-" + MONTHS[LANG][d.getMonth()]; }
  function pick(qq, uz) { return LANG === "qq" ? qq : uz; }
  // шаблоны: [регулярка, функция(m) → [каракалпакский, узбекский]]
  var PATTERNS = [
    [/^(\d+) из (\d+)$/, function (m) { return [m[2] + " ishinen " + m[1], m[2] + " tadan " + m[1]]; }],
    [/^Слайд (\d+)$/, function (m) { return ["Slayd " + m[1], "Slayd " + m[1]]; }],
    [/^Пройдено (\d+) из (\d+)$/, function (m) { return [m[2] + " sabaqtan " + m[1] + " ótildi", m[2] + " ta darsdan " + m[1] + " tasi o‘tildi"]; }],
    [/^(\d+) из (\d+) уроков$/, function (m) { return [m[2] + " sabaqtan " + m[1], m[2] + " ta darsdan " + m[1] + " ta"]; }],
    [/^(\d+) уроков$/, function (m) { return [m[1] + " sabaq", m[1] + " ta dars"]; }],
    [/^Следующий: «(.+)»$/, function (m) { var t = tr(m[1]); return t && ["Keyingisi: «" + t + "»", "Keyingisi: «" + t + "»"]; }],
    [/^(\d+)\. (.+)$/, function (m) { var t = tr(m[2]); return t && [m[1] + ". " + t, m[1] + ". " + t]; }],
    [/^Проверьте себя: (.+)$/, function (m) { var t = tr(m[1]); return t && ["Ózińizdi tekseriń: " + t, "O‘zingizni tekshiring: " + t]; }],
    [/^Источник: (.+)$/, function (m) { var t = CYR.test(m[1]) ? tr(m[1]) : m[1]; return t && ["Derek: " + t, "Manba: " + t]; }],
    [/^(\d+) (новость|новости|новостей)$/, function (m) { return [m[1] + " jańalıq", m[1] + " ta yangilik"]; }],
    [/^Дайджест: (.+)$/, function (m) { return ["Dayjest: " + m[1], "Dayjest: " + m[1]]; }],
    [/^(.+): новости недели$/, function (m) { var t = tr(m[1]); return t && [t + ": hápte jańalıqları", t + ": hafta yangiliklari"]; }],
    [/^Обновлено (.+)$/, function (m) { return ["Jańalandı: " + m[1], "Yangilandi: " + m[1]]; }],
    [/^следующий выпуск (.+)$/, function (m) { return ["keyingi shıǵarılım: " + m[1], "keyingi son: " + m[1]]; }],
    [/^На этой неделе новостей по выбранной теме нет\. Следующий выпуск — (.+)\.$/, function (m) { return ["Bul háptede tańlanǵan tema boyınsha jańalıqlar joq. Keyingi shıǵarılım — " + m[1] + ".", "Bu haftada tanlangan mavzu bo‘yicha yangiliklar yo‘q. Keyingi son — " + m[1] + "."]; }],
    [/^([\d\s ]+) сум$/, function (m) { return [m[1] + " swm", m[1] + " so‘m"]; }],
    [/^(\d+) мес\.$/, function (m) { return [m[1] + " ay", m[1] + " oy"]; }],
    [/^([\d.,]+)% годовых$/, function (m) { return ["jıllıq " + m[1] + "%", "yillik " + m[1] + "%"]; }],
    [/^от ([\d.,]+)%$/, function (m) { return [m[1] + "% ten", m[1] + "% dan"]; }],
    [/^([\d\s ,]+) млрд$/, function (m) { return [m[1] + " mlrd", m[1] + " mlrd"]; }],
    [/^([\d\s ,]+) млн$/, function (m) { return [m[1] + " mln", m[1] + " mln"]; }],
    [/^(\d+) учреждений$/, function (m) { return [m[1] + " mákeme", m[1] + " ta muassasa"]; }],
    [/^(\d+) шт\.$/, function (m) { return [m[1] + " dana", m[1] + " ta"]; }],
    [/^Ставка ([\d.,]+)% подставлена в калькулятор$/, function (m) { return [m[1] + "% stavka kalkulyatorǵa qoyıldı", m[1] + "% stavka kalkulyatorga qo‘yildi"]; }]
  ];
  // Перевод одной строки; null — если перевода нет
  function tr(s) {
    if (LANG === "ru" || s == null) return s;
    var key = String(s).replace(/\s+/g, " ").trim();
    if (!key || !CYR.test(key)) return key;
    var hit = TR[key];
    if (hit) return hit[LI[LANG]];
    for (var i = 0; i < PATTERNS.length; i++) {
      var m = key.match(PATTERNS[i][0]);
      if (m) { var r = PATTERNS[i][1](m); if (r) return r[LI[LANG]]; }
    }
    var seps = [" · ", " — "];   // «Льготы · 10 декабря», «Айгүл · Кредиты», «Банк А — Ипотека»
    for (var k = 0; k < seps.length; k++) if (key.indexOf(seps[k]) > 0) {
      var parts = key.split(seps[k]).map(tr);
      if (parts.every(function (p) { return p != null; })) return parts.join(seps[k]);
    }
    return null;
  }
  function trOr(s) { var t = tr(s); return t == null ? s : t; }
  // Переводит готовый HTML на странице: текст и подписи (placeholder, aria-label, title, alt)
  var ATTRS = ["placeholder", "aria-label", "title", "alt", "label"];
  function translateDom(root) {
    if (LANG === "ru" || !root || document.body.classList.contains("admin-mode")) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, list = [];
    while ((n = w.nextNode())) if (CYR.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest("script,style,textarea,[data-notr]"))) list.push(n);
    list.forEach(function (node) {
      var v = node.nodeValue, t = tr(v);
      if (t != null && t !== v.trim()) node.nodeValue = v.match(/^\s*/)[0] + t + v.match(/\s*$/)[0];
      else if (t == null && window.console) console.warn("Imkon: нет перевода [" + LANG + "]:", v.trim());
    });
    var els = root.querySelectorAll ? root.querySelectorAll("[placeholder],[aria-label],[title],[alt],optgroup[label]") : [];
    Array.prototype.forEach.call(els, function (el) {
      ATTRS.forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && CYR.test(v)) { var t = tr(v); if (t != null) el.setAttribute(a, t); }
      });
    });
  }
  var observer = window.MutationObserver ? new MutationObserver(function (muts) {
    if (LANG === "ru") return;
    muts.forEach(function (m) {
      if (m.type === "characterData") translateDom(m.target.parentNode);
      else Array.prototype.forEach.call(m.addedNodes, function (x) { translateDom(x.nodeType === 3 ? x.parentNode : x); });
    });
  }) : null;

  /* ---------- Данные: Google Таблица через Apps Script или файлы /data ---------- */
  var SHEETS = { news: 1, offers: 1, loans: 1, ads: 1, questions: 1, clinics: 1, places: 1, events: 1, slides: 1 };
  function load(name) {
    // новости всегда фильтруются по текущему языку — и при первой загрузке, и из памяти
    var byLangIfNews = function (d) { return name === "news" ? byLang(d) : d; };
    if (cache[name]) return Promise.resolve(cache[name]).then(byLangIfNews);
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
    return p.then(function (d) { cache[name] = d; return d; }).then(byLangIfNews);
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
      var lang = LANG;
      var slides = r[2].filter(function (s) {
        return (!s.start || String(s.start).slice(0, 10) <= today) && (!s.end || String(s.end).slice(0, 10) >= today);
      }).sort(function (a, b) { return (Number(a.order) || 99) - (Number(b.order) || 99); }).slice(0, 5).map(function (s) {
        if (lang === "ru") return s;
        var title = s["title_" + lang] || tr(s.title), text = s["text_" + lang] || (s.text ? tr(s.text) : "");
        return title && text != null ? Object.assign({}, s, { title: title, text: text, tag: tr(s.tag) || "", button: s.button ? tr(s.button) || "" : "" }) : null;
      }).filter(Boolean).map(function (s) {   // слайд без перевода на этой версии не показываем
        // ссылка на новость, которой нет на этом языке, ведёт в раздел новостей
        var m = String(s.link || "").match(/^#news\/(.+)$/);
        if (lang !== "ru" && m && m[1].indexOf("week/") !== 0 && !r[0].some(function (n) { return String(n.id) === decodeURIComponent(m[1]); })) s = Object.assign({}, s, { link: "#news" });
        return s;
      });
      var tiles = [
        ["#news", "news", "primary", T("news")], ["#health", "healthPlus", "red", T("health")],
        ["#health/benefits", "ben", "ochre", T("benefits")], ["#learn", "learn", "terra", T("learn")],
        ["#credits", "card", "primary", T("credits")], ["#leisure", "food", "ochre", T("leisure")],
        ["#leisure/events", "cal", "terra", T("events")], ["#info", "info", "primary", T("info")]
      ];
      return (
        '<div class="hero-wrap">' +
          sliderHtml(slides) +
          '<aside class="side-widgets">' +
            '<section class="widget weather sky sky-cloudy" id="wWeather" aria-label="' + T("weather") + '"><div class="w-body small">' + T("loading") + '</div></section>' +
            '<section class="widget rates" id="wRates" aria-label="' + T("rates") + '"><div class="w-head"><b>' + T("rates") + '</b></div><div class="w-body muted small">' + T("loading") + '</div></section>' +
          "</aside>" +
        "</div>" +
        '<form class="search search-bar" role="search" data-search>' + svg("search") +
          '<label class="sr-only" for="q">' + T("search") + '</label><input id="q" name="q" placeholder="' + T("searchPh") + '" autocomplete="off" /></form>' +
        '<div id="searchResults" class="search-results"></div>' +
        '<section class="section"><div class="section-head"><h2>' + T("quick") + '</h2></div><div class="tiles">' +
          tiles.map(function (t) { return '<a class="tile" href="' + t[0] + '">' + ico(t[1], t[2]) + "<b>" + t[3] + "</b></a>"; }).join("") +
        "</div></section>" +
        '<section class="section"><div class="section-head"><h2>' + T("regionNews") + '</h2><a href="#news">' + T("allNews") + '</a></div><div class="grid grid-3">' +
          (news.length ? news.map(newsCard).join("") : '<div class="card muted">' + esc(tr("Пока нет новостей на этом языке. Они появятся после ближайшего сбора.") || "Пока нет новостей на этом языке. Они появятся после ближайшего сбора.") + "</div>") +
        "</div></section>" +
        '<section class="section grid grid-2">' +
          '<a class="card item" href="#credits">' + ico("calc", "ochre") + '<span class="txt"><b>' + T("calcT") + '</b><span>' + T("calcS") + '</span></span>' + chev() + "</a>" +
          '<a class="card item" href="#health/free">' + ico("healthPlus", "terra") + '<span class="txt"><b>' + T("freeT") + '</b><span>' + T("freeS") + '</span></span>' + chev() + "</a>" +
        "</section>" +
        (q ? '<section class="section card stack"><div class="item">' + ico("chat", "terra") + '<span class="txt"><b>' + T("commT") + '</b><span>' + esc(q.topic) + "</span></span></div>" +
          '<h3 style="margin:0">' + esc(q.question) + "</h3>" +
          '<div><a class="btn btn-soft" href="#community">' + T("commAll") + '</a></div></section>' : "")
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
    if (ws.getMonth() === we.getMonth()) return LANG === "ru" ? ws.getDate() + "–" + dayMonth(we) : ws.getDate() + "–" + dayMonth(we);
    return dayMonth(ws) + " – " + dayMonth(we);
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
  /* ---------- Обложки новостей: рисуются автоматически по теме ---------- */
  var SCENE = {
    steth: '<path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="12" r="2"/>',
    coins: '<ellipse cx="9" cy="7" rx="6" ry="2.5"/><path d="M3 7v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7M3 11v4c0 1.4 2.7 2.5 6 2.5"/><ellipse cx="16" cy="15" rx="5" ry="2"/><path d="M11 15v3c0 1.1 2.2 2 5 2s5-.9 5-2v-3"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
    wheat: '<path d="M12 21V8M12 12c-2-1-3-3-3-5 2 1 3 3 3 5zM12 12c2-1 3-3 3-5-2 1-3 3-3 5zM12 17c-2-1-3-3-3-5 2 1 3 3 3 5zM12 17c2-1 3-3 3-5-2 1-3 3-3 5zM12 8c-1-1-1-3 0-5 1 2 1 4 0 5z"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
    brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20M10 9l-2 2 2 2M14 9l2 2-2 2"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
    gov: '<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6z"/>'
  };
  var SCENE_RULES = [
    ["snow", /погод|снег|мороз|жара|ob-havo|qor |sovuq/i],
    ["steth", /врач|больниц|поликлин|здоров|медиц|лечен|вакцин|аптек|пациент|shifokor|kasalxona|sog.liq|tibbiy|dori|bemor/i],
    ["learn", /школ|университ|вуз|студент|образован|учител|абитуриент|maktab|universitet|talaba|ta.lim|o.qituvchi|abituriyent/i],
    ["coins", /банк|кредит|доллар|курс валют|ипотек|налог|бюджет|инвест|пенси|bank|kredit|dollar|soliq|investitsiya|pensiya/i],
    ["bus", /транспорт|дорог|автобус|поезд|авиа|рейс|аэропорт|метро|avtobus|yo.l|poyezd|reys|aeroport/i],
    ["wheat", /хлоп|пшениц|урож|сельск|фермер|paxta|bug.doy|hosil|fermer|qishloq xo/i],
    ["drop", /арал|водо|воды|эколог|климат|орол|suv |ekolog|iqlim/i],
    ["brief", /работ|ваканс|занятост|зарплат|ish o.rni|vakansiya|maosh|bandlik/i],
    ["laptop", /цифров|\bit\b|интернет|приложени|онлайн|портал|raqamli|internet|ilova|onlayn/i],
    ["bolt", /газ|электр|свет|коммунал|тариф|gaz|elektr|kommunal|tarif/i],
    ["trophy", /спорт|футбол|чемпион|олимп|турнир|sport|futbol|chempion|olimpiada/i],
    ["museum", /культур|музей|театр|фестивал|концерт|madaniyat|muzey|teatr|festival|konsert/i],
    ["shield", /пожар|мчс|дтп|полиц|безопас|мошенн|yong.in|ichki ishlar|xavfsiz|firibgar/i],
    ["globe", /президент|мирзи|саммит|визит|переговор|посол|prezident|sammit|tashrif|muzokara|elchi/i],
    ["gov", /закон|постановлен|указ|министерств|хокимият|qonun|qaror|farmon|vazirlik|hokimiyat/i]
  ];
  var COVER_COL = { red: ["#c2385c", "#6e1430"], terra: ["#c46a3e", "#6e2e12"], ochre: ["#b9933f", "#5e4416"], primary: ["#1597a4", "#0a4a52"] };
  function hashStr(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function autoCover(n) {
    var ci = catInfo(n.category), col = COVER_COL[ci[0]] || COVER_COL.primary;
    var icon = null;
    [n.title, n.summary || ""].forEach(function (text) {  // сначала ищем тему в заголовке, потом в описании
      for (var k = 0; k < SCENE_RULES.length && !icon; k++) if (SCENE_RULES[k][1].test(text)) icon = SCENE_RULES[k][0];
    });
    icon = icon || ci[1];
    var paths = SCENE[icon] || I[icon] || I.news;
    var h = hashStr(n.id || n.title), gid = "g" + h, a = h % 3, b = (h >> 3) % 3;
    var horn = "";
    for (var x = -10; x < 420; x += 40) horn += '<path d="M' + x + ' 214c0-10 8-16 16-12s4 14-4 12M' + (x + 40) + ' 214c0-10-8-16-16-12s-4 14 4 12"/>';
    return '<svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + col[0] + '"/><stop offset="1" stop-color="' + col[1] + '"/></linearGradient></defs>' +
      '<rect width="400" height="225" fill="url(#' + gid + ')"/>' +
      '<circle cx="' + [330, 70, 300][a] + '" cy="' + [30, 40, 190][a] + '" r="' + (90 + b * 20) + '" fill="#fff" opacity=".07"/>' +
      '<circle cx="' + [60, 340, 90][b] + '" cy="' + [190, 180, 20][b] + '" r="70" fill="#fff" opacity=".06"/>' +
      '<g fill="none" stroke="#f2dcae" stroke-width="2" opacity=".35">' + horn + '</g>' +
      '<rect x="0" y="200" width="400" height="1.5" fill="#f2dcae" opacity=".35"/>' +
      '<circle cx="200" cy="100" r="58" fill="#fff" opacity=".14"/><circle cx="200" cy="100" r="44" fill="#fff" opacity=".1"/>' +
      '<g transform="translate(164 64) scale(3)" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + paths + '</g>' +
      '</svg>';
  }

  /* ---------- Живая погода (Open-Meteo) ---------- */
  function wKind(code) {
    if (code === 0 || code === 1) return "clear";
    if (code >= 95) return "storm";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
    return "cloudy";
  }
  function wIcon(kind, night) {
    var cloud = '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6.5 6.5 0 0 1 18.5 8.5a4.7 4.7 0 0 1-.3 9.5z" fill="#fff"/>';
    var small = '<path d="M7 14a4 4 0 0 1-.5-8A6 6 0 0 1 18 6a4 4 0 0 1 0 8z" fill="#fff"/>';
    var inner = {
      clear: night ? '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="#f4efd8"/>'
        : '<circle cx="12" cy="12" r="5" fill="#ffd166"/><g stroke="#ffd166" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></g>',
      cloudy: cloud,
      rain: small + '<g stroke="#8fd8ff" stroke-width="2" stroke-linecap="round"><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></g>',
      snow: small + '<g fill="#fff"><circle cx="8" cy="18" r="1.4"/><circle cx="12" cy="20.5" r="1.4"/><circle cx="16" cy="18" r="1.4"/></g>',
      storm: small + '<path d="M13 14l-3 5h3l-2 4" fill="none" stroke="#ffd166" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    }[kind];
    return '<svg class="wi" viewBox="0 0 24 24" aria-hidden="true">' + inner + "</svg>";
  }
  function skyLayers(kind, night) {
    var out = "", i, r = function (n, k) { return ((n * 9301 + k * 49297) % 233280) / 233280; };
    if (kind === "clear" && !night) out += '<span class="sky-sun"></span>';
    if (night) { for (i = 0; i < 16; i++) out += '<span class="sky-star" style="left:' + Math.round(r(i, 8) * 100) + "%;top:" + Math.round(r(i, 9) * 55) + "%;animation-delay:-" + (r(i, 10) * 3).toFixed(1) + 's"></span>'; }
    if (kind === "clear" && night) out += '<span class="sky-moon"></span>';
    if (kind !== "clear") out += '<span class="sky-cloud c1"></span><span class="sky-cloud c2"></span>';
    if (kind === "rain" || kind === "storm") for (i = 0; i < 34; i++) out += '<span class="sky-drop" style="left:' + Math.round(r(i, 1) * 100) + "%;animation-duration:" + (0.7 + r(i, 2) * 0.5).toFixed(2) + "s;animation-delay:-" + (r(i, 3) * 1.5).toFixed(2) + 's"></span>';
    if (kind === "snow") for (i = 0; i < 40; i++) { var z = r(i, 5), sz = 2 + Math.round(z * 5); out += '<span class="sky-flake" style="left:' + Math.round(r(i, 4) * 100) + "%;width:" + sz + "px;height:" + sz + "px;opacity:" + (0.45 + z * 0.5).toFixed(2) + ";animation-duration:" + (12 - z * 6).toFixed(1) + "s;animation-delay:-" + (r(i, 7) * 12).toFixed(1) + 's"></span>'; }
    if (kind === "storm") out += '<span class="sky-flash"></span>';
    return '<div class="sky-fx" aria-hidden="true">' + out + "</div>";
  }
  function tempColor(t) { return t <= -10 ? "#3f8cf2" : t <= 0 ? "#5fb8f5" : t <= 10 ? "#8fd3a8" : t <= 20 ? "#ffd166" : t <= 30 ? "#ff9f43" : "#f25c3b"; }
  function renderWeather(w, d) {
    var c = d.current, hr = d.hourly, dl = d.daily, night = c.is_day === 0, kind = wKind(c.weather_code);
    var idx = Math.max(0, hr.time.indexOf(String(c.time).slice(0, 13) + ":00"));
    var hours = "";
    for (var i = idx; i < idx + 6 && i < hr.time.length; i++) {
      var hk = wKind(hr.weather_code[i]), p = hr.precipitation_probability ? hr.precipitation_probability[i] : 0;
      hours += '<span class="wh"><span>' + (i === idx ? T("now") : hr.time[i].slice(11, 13)) + "</span>" + wIcon(hk, hr.is_day[i] === 0) +
        '<span class="wp">' + ((hk === "rain" || hk === "snow" || hk === "storm") && p >= 10 ? p + "%" : "") + "</span><b>" + deg(hr.temperature_2m[i]) + "</b></span>";
    }
    var lo = Math.min.apply(null, dl.temperature_2m_min), hi = Math.max.apply(null, dl.temperature_2m_max), span = hi - lo || 1;
    var days = dl.time.map(function (t, k) {
      var a = dl.temperature_2m_min[k], b = dl.temperature_2m_max[k], dk = wKind(dl.weather_code[k]);
      var p = dl.precipitation_probability_max ? dl.precipitation_probability_max[k] : 0;
      var name = k === 0 ? T("todayCap") : WD[LANG][new Date(t + "T12:00:00").getDay()];
      var bar = '<span class="wbar"><span style="left:' + Math.round((a - lo) / span * 100) + "%;width:" + Math.max(6, Math.round((b - a) / span * 100)) + "%;background:linear-gradient(90deg," + tempColor(a) + "," + tempColor(b) + ')"></span>' +
        (k === 0 ? '<i style="left:calc(' + Math.round((Math.min(Math.max(c.temperature_2m, a), b) - lo) / span * 100) + '% - 4px)"></i>' : "") + "</span>";
      return '<div class="wd"><span class="wdn">' + esc(name) + '</span><span class="wdi">' + wIcon(dk, false) + '<span class="wp">' + ((dk === "rain" || dk === "snow" || dk === "storm") && p >= 10 ? p + "%" : "") + "</span></span>" +
        '<span class="wlo">' + deg(a) + "</span>" + bar + "<span>" + deg(b) + "</span></div>";
    }).join("");
    var cond = (WMO_T[LANG] && WMO_T[LANG][c.weather_code]) || WMO[c.weather_code] || "";
    w.className = "widget weather sky sky-" + kind + (night ? " night" : "");
    w.innerHTML = skyLayers(kind, night) +
      '<div class="w-top"><div><span class="w-city">' + T("city") + ' <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3L3 10.5l7.5 3 3 7.5z" fill="currentColor"/></svg></span><b class="w-temp">' + deg(c.temperature_2m) + "</b></div>" +
        '<div class="w-cond">' + wIcon(kind, night) + "<span>" + esc(cond) + "</span><span>" + T("maxS") + " " + deg(dl.temperature_2m_max[0]) + "  " + T("minS") + " " + deg(dl.temperature_2m_min[0]) + "</span></div></div>" +
      '<div class="w-glass w-hours">' + hours + "</div>" +
      '<details class="w-glass w-week"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>' + T("days5") + "</summary>" + days + "</details>";
  }
  function loadWeather() {
    var w = document.getElementById("wWeather");
    if (!w) return;
    var url = "https://api.open-meteo.com/v1/forecast?latitude=42.46&longitude=59.61&current=temperature_2m,weather_code,is_day" +
      "&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
      "&timezone=Asia%2FTashkent&forecast_days=5";
    fetch(url).then(function (r) { return r.json(); }).then(function (d) { if (d && d.current) renderWeather(w, d); else throw 0; })
      .catch(function () { if (!w.querySelector(".w-top")) w.hidden = true; });
  }

  /* ---------- Живые курсы ЦБ ---------- */
  var ratesState = { period: "week", list: null, hist: {}, amount: 100 };
  function spark(arr, up) {
    if (!arr || arr.length < 2) return "";
    var mn = Math.min.apply(null, arr), mx = Math.max.apply(null, arr), sp = mx - mn || 1;
    var pts = arr.map(function (v, i) { return Math.round(i * 80 / (arr.length - 1)) + "," + (28 - Math.round((v - mn) / sp * 24)); }).join(" ");
    var base = 28 - Math.round((arr[0] - mn) / sp * 24);
    return '<svg class="spark" viewBox="0 0 80 30" aria-hidden="true"><line x1="0" y1="' + base + '" x2="80" y2="' + base + '" stroke="#c9cfcf" stroke-dasharray="2 3"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="' + (up ? "#2ea05a" : "#e0453b") + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function money(v, d) { return Number(v).toLocaleString("ru-RU", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function drawRates() {
    var rt = document.getElementById("wRates"), list = ratesState.list;
    if (!rt || !list) return;
    var hist = ratesState.hist[ratesState.period];
    var rows = ["USD", "EUR", "RUB", "CNY"].map(function (code, n) {
      var x = list.find(function (v) { return v.Ccy === code; });
      if (!x) return "";
      var h = hist && hist[code], rate = Number(x.Rate);
      var chg = h && h.length > 1 ? rate - h[0] : Number(x.Diff) || 0, up = chg >= 0;
      return '<div class="rate" style="animation-delay:' + (n * 0.08).toFixed(2) + 's"><span class="rcode"><b>' + code + "</b><span>" + CUR_NAMES[code][LANGS.indexOf(LANG)] + "</span></span>" +
        spark(h ? h.concat([rate]) : null, up) +
        '<span class="rval"><b>' + money(rate, 2) + '</b><span class="pill ' + (up ? "up" : "down") + '">' + (up ? "+" : "−") + money(Math.abs(chg), 2) + "</span></span></div>";
    }).join("");
    var usd = list.find(function (v) { return v.Ccy === "USD"; });
    var per = [["week", T("per7")], ["month", T("perM")], ["year", T("perY")]].map(function (p) {
      return '<button type="button" data-rperiod="' + p[0] + '"' + (p[0] === ratesState.period ? ' class="on"' : "") + ">" + p[1] + "</button>";
    }).join("");
    rt.innerHTML = '<div class="w-head"><b>' + T("rates") + '</b><span class="live"><i></i>' + esc(list[0].Date || "") + "</span></div>" +
      '<div class="seg">' + per + "</div>" + '<div class="rates-list">' + rows + "</div>" +
      (usd ? '<label class="conv"><input type="number" min="0" inputmode="decimal" data-conv value="' + ratesState.amount + '" aria-label="USD" /><span>$ =</span><b id="convOut">' + money(ratesState.amount * Number(usd.Rate), 0) + " " + T("sum") + "</b></label>" : "") +
      '<a class="small w-link" href="#credits">' + T("calcLink") + "</a>";
  }
  function loadRateHist(period) {
    if (!CFG.API_URL || ratesState.hist[period]) return;
    fetch(CFG.API_URL + "?sheet=rateshist&period=" + period).then(function (r) { return r.json(); }).then(function (h) {
      if (h && h.USD && h.USD.length) { ratesState.hist[period] = h; drawRates(); }
    }).catch(function () {});
  }
  function loadRates() {
    var rt = document.getElementById("wRates");
    if (!rt) return;
    if (ratesState.list) drawRates();
    var src = CFG.API_URL ? CFG.API_URL + "?sheet=rates" : "https://cbu.uz/ru/arkhiv-kursov-valyut/json/";
    fetch(src).then(function (r) { return r.json(); }).then(function (list) {
      if (!Array.isArray(list) || !list.length) throw new Error("no rates");
      ratesState.list = list; drawRates(); loadRateHist(ratesState.period);
    }).catch(function () { if (!ratesState.list) rt.querySelector(".w-body").textContent = T("ratesErr"); });
  }
  function loadWidgets() {
    loadWeather(); loadRates();
    clearInterval(loadWidgets.t);
    if (document.getElementById("wWeather")) loadWidgets.t = setInterval(function () { loadWeather(); loadRates(); }, 15 * 60 * 1000);
  }

  function newsCard(n) {
    var ci = catInfo(n.category);
    var cover = safeUrl(n.image)
      ? '<div class="cover"><img src="' + esc(n.image) + '" alt="" loading="lazy" /></div>'
      : '<div class="cover auto">' + autoCover(n) + "</div>";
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
    Promise.all([load("news"), load("courses"), load("clinics"), load("places"), load("loans")]).then(function (r) {
      var hits = [];
      function m() { return Array.prototype.some.call(arguments, function (s) { return String(s || "").toLowerCase().indexOf(term) >= 0 || String(trOr(s) || "").toLowerCase().indexOf(term) >= 0; }); }
      r[0].forEach(function (n) { if (m(n.title, n.summary, n.category, n.district)) hits.push(["#news/" + n.id, "Новости", n.title]); });
      r[1].forEach(function (c) { if (m(c.title, c.summary)) hits.push(["#learn/" + c.id, "Курс", c.title]); });
      r[2].forEach(function (c) { if (m(c.name, c.district, c.type)) hits.push(["#health/clinics", "Здоровье", c.name]); });
      r[3].forEach(function (p) { if (m(p.name, p.kind)) hits.push(["#leisure", "Отдых", p.name]); });
      r[4].forEach(function (o) { var b = BANK[o.bank]; if (b && m(o.name, o.kind, b[2])) hits.push(["#credits", "Кредиты", b[2] + " — " + (o.name || o.kind)]); });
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
          (safeUrl(n.image) ? '<img src="' + esc(n.image) + '" alt="" style="border-radius:16px;margin:12px 0 4px" />' +
            (n.image_credit ? '<div class="small muted" style="margin-bottom:12px">Фото: <a href="https://www.pexels.com" target="_blank" rel="noopener">' + esc(n.image_credit) + "</a></div>" : "")
            : '<div class="cover auto article-cover">' + autoCover(n) + "</div>") +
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
          (latest ? WD[LANG][latest.getDay()] + ", " + dayMonth(latest) : "—") +
          " · следующий выпуск " + dayMonth(nextIssue) + "</div></div></div>" +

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
            : '<div class="card muted">На этой неделе новостей по выбранной теме нет. Следующий выпуск — ' + dayMonth(nextIssue) + ".</div>") +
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
  var HKINDS = [["all", "Все"], ["family", "Семейные поликлиники"], ["rep", "Республиканские центры"], ["child", "Детские"], ["district", "Районные медобъединения"]];
  var HKIND_TAG = { family: ["Семейная поликлиника", "teal"], rep: ["Республиканский центр", "red"], child: ["Детская медицина", "ochre"], district: ["Медобъединение района", "terra"] };
  var HICON = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3"/>',
    home: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
    access: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6h5l2 6M12 13l-3 7M7 10h10"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    family: '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c.7-4 3-6 6-6s5.3 2 6 6M14 20c.5-2.6 1.8-4 3-4s2.5 1.4 3 4"/>',
    pill: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M9 9l6 6"/>',
    pin: '<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    route: '<path d="M3 11l18-8-8 18-2-8z"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'
  };
  function hico(name, cls) { return '<svg class="hi' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (HICON[name] || HICON.info) + "</svg>"; }
  function telHref(n) { return "tel:" + String(n || "").replace(/[^\d+]/g, "").replace(/^(\d{9})$/, "+998$1"); }
  function routeHref(c) {
    if (c.lat && c.lng) return "https://yandex.uz/maps/?pt=" + c.lng + "," + c.lat + "&z=16&l=map";
    var q = [c.name, c.address, c.district === "г. Нукус" ? "Нукус" : c.district, "Каракалпакстан"].filter(Boolean).join(", ");
    return "https://yandex.uz/maps/?text=" + encodeURIComponent(q);
  }
  function clinicKind(c) { return c.kind || (/семейн/i.test(c.type || "") ? "family" : /детск/i.test(c.name + (c.type || "")) ? "child" : "rep"); }
  function clinicCard(c) {
    var k = HKIND_TAG[clinicKind(c)] || HKIND_TAG.rep;
    return '<div class="hclinic" data-cid="' + esc(c.id) + '"><span class="tag ' + k[1] + '">' + esc(k[0]) + "</span><b>" + esc(c.name) + "</b>" +
      (c.address || c.district ? '<span class="hrow">' + hico("pin") + "<span>" + esc(c.district || "") + "</span>" + (c.address ? "<i>·</i><span>" + esc(c.address) + "</span>" : "") + "</span>" : "") +
      (c.phone ? '<span class="hrow">' + hico("phone") + esc(c.phone) + "</span>" : "") +
      (c.hours ? '<span class="hrow">' + esc(c.hours) + "</span>" : "") +
      '<div class="btn-row">' + (c.phone ? '<a class="btn btn-primary btn-sm" href="' + telHref(c.phone) + '">' + hico("phone") + "Позвонить</a>" : "") +
      '<a class="btn btn-soft btn-sm" href="' + esc(routeHref(c)) + '" target="_blank" rel="noopener">' + hico("route") + "Маршрут</a></div></div>";
  }
  var healthState = { clinics: [], districts: [] };
  function filteredClinics() {
    var d = viewHealth.district || "", k = viewHealth.kind || "all";
    return healthState.clinics.filter(function (c) { return (!d || c.district === d) && (k === "all" || clinicKind(c) === k); });
  }
  function drawClinicList() {
    var box = document.getElementById("hlist");
    if (!box) return;
    var list = filteredClinics();
    box.innerHTML = list.length ? list.map(clinicCard).join("") : '<div class="card muted">В этом районе по выбранному типу ничего нет. Выберите «Все районы».</div>';
    var cnt = document.getElementById("hcount");
    if (cnt) cnt.textContent = list.length + " " + "учреждений";
    drawMapMarkers();
  }
  // Карта: Leaflet + OpenStreetMap, загружается только на странице здоровья
  var leafletP = null;
  function ensureLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise(function (ok, fail) {
      var css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
      document.head.appendChild(css);
      var s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
      s.onload = function () { ok(window.L); }; s.onerror = function () { leafletP = null; fail(new Error("leaflet")); };
      document.head.appendChild(s);
    });
    return leafletP;
  }
  var hmap = null, hlayer = null;
  function initHealthMap() {
    var el = document.getElementById("hmap");
    if (!el) return;
    ensureLeaflet().then(function (L) {
      if (!document.body.contains(el)) return;
      if (hmap) { try { hmap.remove(); } catch (e) {} }
      hmap = L.map(el, { scrollWheelZoom: false, attributionControl: true }).setView([42.6, 59.9], 7);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(hmap);
      hlayer = L.layerGroup().addTo(hmap);
      drawMapMarkers(true);
    }).catch(function () { el.classList.add("hmap-off"); el.innerHTML = '<div class="small muted" style="padding:16px">' + esc(trOr("Показано на карте по райцентрам. Точный путь — кнопка «Маршрут».")) + "</div>"; });
  }
  function drawMapMarkers(fit) {
    if (!hmap || !hlayer || !window.L) return;
    var L = window.L, k = viewHealth.kind || "all", sel = viewHealth.district || "";
    hlayer.clearLayers();
    var bounds = [];
    healthState.districts.forEach(function (d) {
      var n = healthState.clinics.filter(function (c) { return c.district === d.name && (k === "all" || clinicKind(c) === k) && !(c.lat && c.lng); }).length;
      if (!n) return;
      var on = sel === d.name;
      var sz = n > 9 ? 42 : n > 2 ? 34 : 30;   // крупнее там, где учреждений больше (Нукус)
      var icon = L.divIcon({ className: "hpin" + (on ? " on" : "") + (n > 9 ? " big" : ""), html: "<span>" + n + "</span>", iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] });
      var m = L.marker([d.lat, d.lng], { icon: icon, title: trOr(d.name), keyboard: true, zIndexOffset: n * 100 + (on ? 5000 : 0) }).addTo(hlayer);
      m.bindTooltip(esc(trOr(d.name)) + " · " + n, { direction: "top", offset: [0, -14] });
      m.on("click", function () { setHealthDistrict(on ? "" : d.name); });
      bounds.push([d.lat, d.lng]);
    });
    healthState.clinics.forEach(function (c) {   // точные метки, если координаты заданы в таблице
      if (!(c.lat && c.lng) || (sel && c.district !== sel) || (k !== "all" && clinicKind(c) !== k)) return;
      L.marker([+c.lat, +c.lng], { icon: L.divIcon({ className: "hpin exact", html: "", iconSize: [16, 16] }) }).addTo(hlayer).bindPopup("<b>" + esc(trOr(c.name)) + "</b><br>" + esc(trOr(c.address || "")));
      bounds.push([+c.lat, +c.lng]);
    });
    var focus = sel && healthState.districts.find(function (d) { return d.name === sel; });
    if (focus) hmap.setView([focus.lat, focus.lng], sel === "г. Нукус" ? 12 : 10);
    else if (fit && bounds.length) hmap.fitBounds(bounds, { padding: [24, 24] });
  }
  function setHealthDistrict(d) {
    viewHealth.district = d;
    var s = document.querySelector("[data-hdistrict]");
    if (s) s.value = d;
    drawClinicList();
    if (!d && hmap) drawMapMarkers(true);
  }
  // Поиск внутри раздела: вопросы, льготы, шаги и учреждения
  function healthSearch(term) {
    var box = document.getElementById("hresults"), h = healthState.h;
    if (!box || !h) return;
    term = term.trim().toLowerCase();
    if (term.length < 2) { box.innerHTML = ""; return; }
    var hits = [];
    function has() { return Array.prototype.some.call(arguments, function (s) { s = String(s || ""); return s.toLowerCase().indexOf(term) >= 0 || String(trOr(s)).toLowerCase().indexOf(term) >= 0; }); }
    h.faq.forEach(function (f, i) { if (has(f[0], f[1])) hits.push(["faq", "faq-" + i, f[0], "Вопросы и ответы"]); });
    h.benefits.forEach(function (g, gi) { g.items.forEach(function (b) { if (has(b[0], b[1], g.cat)) hits.push(["benefits", "ben-" + gi, b[0], g.cat]); }); });
    h.steps.forEach(function (s) { if (has(s[0], s[1])) hits.push(["free", "", s[0], "Лечение бесплатно"]); });
    healthState.clinics.forEach(function (c) { if (has(c.name, c.address, c.district)) hits.push(["clinics", "c-" + c.id, c.name, "Найти поликлинику"]); });
    box.innerHTML = hits.length ? '<div class="hres">' + hits.slice(0, 8).map(function (x) {
      return '<a href="#health/' + x[0] + '" data-hjump="' + esc(x[1]) + '"><span class="tag">' + esc(x[3]) + "</span><b>" + esc(x[2]) + "</b>" + chev() + "</a>";
    }).join("") + "</div>" : '<div class="hres empty">Ничего не найдено. Позвоните 1003 — вам подскажут.</div>';
  }
  function benefitsHtml(h, bt) {
    return ((h.benefits || [])[bt] || { items: [] }).items.map(function (b) {
      return '<div class="hben"><span class="hbi">' + hico(b[2]) + "</span><div><b>" + esc(b[0]) + "</b><span>" + esc(b[1]) + "</span></div></div>";
    }).join("");
  }
  function drawBenefits() {
    var g = document.getElementById("hbens"), bt = viewHealth.ben || 0;
    if (!g || !healthState.h) return;
    g.innerHTML = benefitsHtml(healthState.h, bt);
    document.querySelectorAll("[data-bentab]").forEach(function (b) { var on = +b.dataset.bentab === bt; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
  }
  function viewHealth(anchor) {
    return Promise.all([load("health"), load("clinics"), fetch("data/districts.json").then(function (r) { return r.json(); }).catch(function () { return []; })]).then(function (r) {
      var h = r[0], clinics = r[1], dists = r[2];
      if (!h.faq) { h = {}; }
      healthState.h = h; healthState.clinics = clinics; healthState.districts = dists;
      var names = dists.map(function (d) { return d.name; });
      clinics.forEach(function (c) { if (c.district && names.indexOf(c.district) < 0) names.push(c.district); });
      if (viewHealth.district && names.indexOf(viewHealth.district) < 0) viewHealth.district = "";
      var kind = viewHealth.kind || "all";
      var bt = viewHealth.ben || 0;
      var cnt = function (k) { return clinics.filter(function (c) { return clinicKind(c) === k; }).length; };
      var html =
        '<section class="hhero"><div class="ornament" aria-hidden="true"></div>' +
          '<span class="hkicker">Здоровье и льготы · Каракалпакстан</span>' +
          "<h1>Где лечиться, что положено бесплатно и какие льготы вам полагаются</h1>" +
          '<label class="sr-only" for="hq">Поиск по разделу здоровья</label>' +
          '<div class="hsearch">' + hico("search") + '<input id="hq" type="search" autocomplete="off" placeholder="Например: бесплатные лекарства, санаторий, инвалидность, поликлиника №4" /></div>' +
          '<div id="hresults"></div>' +
          '<div class="hquick">' + (h.quick || []).map(function (q) { return '<a href="#health/' + esc(q[1]) + '">' + esc(q[0]) + "</a>"; }).join("") + "</div>" +
        "</section>" +
        '<div class="hsos">' + (h.sos || []).map(function (s) {
          return '<a class="' + (s.main ? "main" : "") + '" href="' + telHref(s.tel) + '"><b>' + esc(s.num) + "</b><span>" + esc(s.label) + "</span></a>";
        }).join("") + "</div>" +
        '<nav class="hnav chips">' + [["clinics", "Найти поликлинику"], ["free", "Лечение бесплатно"], ["benefits", "Льготы и соцзащита"], ["rights", "Права пациента"], ["faq", "Вопросы и ответы"]].map(function (c) {
          return '<a class="chip" href="#health/' + c[0] + '">' + c[1] + "</a>";
        }).join("") + "</nav>" +

        '<section id="clinics" class="card hsec"><div class="hsec-head"><div><h2>Найти поликлинику или больницу</h2><p class="muted">Карта, адреса и телефоны государственных медучреждений Каракалпакстана</p></div>' +
          '<div class="hstats"><span class="tag red">' + cnt("rep") + " · Республиканские центры</span><span class=\"tag teal\">" + cnt("family") + " · Семейные поликлиники</span><span class=\"tag ochre\">" + cnt("district") + " · Районные медобъединения</span></div></div>" +
          '<div class="hfilters"><div class="field"><label for="hdistrict" class="sr-only">Ваш район</label><select id="hdistrict" data-hdistrict><option value="">Все районы</option>' +
            names.map(function (d) { return '<option value="' + esc(d) + '"' + (d === viewHealth.district ? " selected" : "") + ">" + esc(d) + "</option>"; }).join("") + "</select></div>" +
            '<div class="chips">' + HKINDS.map(function (k) { return '<button type="button" class="chip' + (k[0] === kind ? " active" : "") + '" data-hkind="' + k[0] + '">' + k[1] + "</button>"; }).join("") + "</div>" +
            '<span class="small muted" id="hcount"></span></div>' +
          '<div class="hmapgrid"><div class="hmapwrap"><div id="hmap" role="region" aria-label="Карта, адреса и телефоны государственных медучреждений Каракалпакстана"></div>' +
            '<div class="small muted hmapnote">Показано на карте по райцентрам. Точный путь — кнопка «Маршрут».</div></div>' +
            '<div id="hlist" class="hlist"></div></div>' +
          '<div class="grid grid-2 htips"><div class="htip teal">' + hico("user") + '<div><b>Как прикрепиться к поликлинике или сменить врача</b><span>my.gov.uz → «Здравоохранение» → «Постановка на учёт в семейные поликлиники». Или в приложении DMED. Старое прикрепление отменится само.</span></div></div>' +
            '<div class="htip ochre">' + hico("info") + '<div><b>Выбирайте поликлинику, которая обслуживает ваш адрес</b><span>Иначе врач не сможет прийти к вам домой, когда вы болеете.</span></div></div></div>' +
          '<p class="small muted hsrc">' + hico("doc") + "Адреса и телефоны — по данным Минздрава Каракалпакстана и справочников. Перед визитом лучше позвонить.</p>" +
        "</section>" +

        '<section id="free" class="card hsec"><h2>Лечение бесплатно и льготно</h2><p class="muted">Что положено всем, кому положены льготы и как получить направление — по шагам</p>' +
          '<div class="grid grid-3 hfree">' +
            '<div class="hbox teal">' + hico("heart") + "<b>Бесплатно для всех</b><ul>" + (h.free_all || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" +
            '<div class="hbox ochre">' + hico("pill") + "<b>Бесплатные лекарства по электронному рецепту</b><span>" + esc(h.drugs || "") + '</span><span class="hnote">' + esc(h.drugs2027 || "") + "</span></div>" +
            '<div class="hbox red">' + hico("shield") + "<b>Республиканские центры — льготникам</b><ul class=\"hchecks\">" + (h.lgota || []).map(function (x) { return "<li>" + hico("check") + "<span>" + esc(x) + "</span></li>"; }).join("") + "</ul></div>" +
          "</div>" +
          "<h3>Как получить лечение за счёт государства</h3>" +
          '<ol class="hsteps">' + (h.steps || []).map(function (s, i) { return '<li><span class="hn">' + (i + 1) + "</span><b>" + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></li>"; }).join("") + "</ol>" +
          '<div class="hfree2"><div class="hbox line"><b>' + hico("doc") + "Что взять к семейному врачу</b><ul class=\"hlistck\">" + (h.checklist || []).map(function (x) { return "<li><i></i><span>" + esc(x) + "</span></li>"; }).join("") + "</ul></div>" +
            '<div class="hbox alarm"><b>По направлению — ни сума за лекарства</b><span>Клиника не вправе требовать оплату лекарств, расходных материалов и изделий. Копии медицинских документов выдаются бесплатно.</span><a href="tel:1003">Требуют деньги? Звоните 1003</a></div></div>' +
        "</section>" +

        '<section id="benefits" class="card hsec"><div class="hsec-head"><div><h2>Льготы и социальная защита</h2><p class="muted">Выплаты и льготы по категориям — суммы действуют с 1 июля 2026 года</p></div>' +
          '<div class="chips" role="tablist">' + (h.benefits || []).map(function (g, i) { return '<button type="button" role="tab" aria-selected="' + (i === bt) + '" class="chip' + (i === bt ? " active" : "") + '" data-bentab="' + i + '" id="ben-' + i + '">' + esc(g.cat) + "</button>"; }).join("") + "</div></div>" +
          '<div class="grid grid-3 hbens" id="hbens">' + benefitsHtml(h, bt) + "</div>" +
          "<h3>Куда обращаться</h3>" +
          '<div class="grid grid-3">' + (h.apply || []).map(function (a) { return '<div class="htip teal"><div><b>' + esc(a[0]) + "</b><span>" + esc(a[1]) + "</span></div></div>"; }).join("") + "</div>" +
        "</section>" +

        '<div class="hbottom"><section id="faq" class="card hsec"><h2>Вопросы и ответы</h2>' +
            (h.faq || []).map(function (f, i) { return '<details class="hfaq" id="faq-' + i + '"' + (i === 0 ? " open" : "") + "><summary>" + esc(f[0]) + "</summary><p>" + esc(f[1]) + "</p></details>"; }).join("") +
          "</section>" +
          '<section id="rights" class="hrights"><h2>Права пациента</h2><span class="small">Закон «Об охране здоровья граждан», статья 24</span>' +
            "<ul>" + (h.rights || []).map(function (x) { return "<li>" + hico("check") + "<span>" + esc(x) + "</span></li>"; }).join("") + "</ul>" +
            "<p>" + esc(h.rights_note || "") + "</p>" +
            (safeUrl(h.law_link) ? '<a class="btn btn-sand" href="' + esc(h.law_link) + '" target="_blank" rel="noopener">Полный текст закона на lex.uz</a>' : "") +
          "</section></div>" +

        '<section class="hsources"><b>Источники и проверка</b><ul>' + (h.sources || []).map(function (s) {
            return "<li>" + (safeUrl(s[1]) ? '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + "</a>" : esc(s[0])) + "</li>";
          }).join("") + "</ul><span>Сведения проверены 17 декабря 2026 года. Информация справочная — уточняйте у семейного врача или по номеру 1003.</span></section>";
      return { html: html, anchor: anchor, after: function () { drawClinicList(); initHealthMap(); } };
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
  /* ---------- Кредиты 9 госбанков ---------- */
  // [код, сокращение, название, цвет, контакт-центр, сайт]
  var BANKS = [
    ["nbu", "NBU", "Узнацбанк", "#1f4e9c", "", "nbu.uz"],
    ["agro", "AGR", "Агробанк", "#1d8a4c", "1216", "agrobank.uz"],
    ["sqb", "SQB", "Узпромстройбанк", "#0b3d91", "1180", "sqb.uz"],
    ["asaka", "ASK", "Асакабанк", "#b5121b", "1152", "asakabank.uz"],
    ["xalq", "XB", "Халк банки", "#0f7c6e", "", "xb.uz"],
    ["brb", "BRB", "Банк развития бизнеса", "#5b2a86", "1254", "brb.uz"],
    ["mkb", "MKB", "Микрокредитбанк", "#c4610f", "", "mkbank.uz"],
    ["aloqa", "ALQ", "Алокабанк", "#0079b0", "+998 71 230-77-77", "aloqabank.uz"],
    ["turon", "TUR", "Туронбанк", "#9c7a1e", "1220", "turonbank.uz"]
  ];
  var BANK = {}; BANKS.forEach(function (b) { BANK[b[0]] = b; });
  var LTABS = [
    ["lgota", "Льготные", "Ниже рыночной ставки: ипотека 17%, учёба 14%, женщинам 0%"],
    ["gov", "Госпрограммы", "Махалля, молодёжь, женщины, семейный бизнес"],
    ["person", "Для населения", "Микрозаймы, авто, ипотека, потребительские"],
    ["business", "Для бизнеса и юрлиц", "Оборотные, инвестиции, техника, экспорт"]
  ];
  var LGOALS = [["all", "Все цели"], ["mortgage", "Ипотека"], ["auto", "Авто"], ["micro", "Микрозайм"], ["edu", "Образование"], ["biz", "Свой бизнес"], ["agro", "Сельское хозяйство"], ["green", "Зелёная энергия"]];
  var loanState = { tab: "lgota", goal: "all", bank: "", hide: true, all: false, q: "", list: [], sel: null };
  function num(v) { if (v === "" || v == null) return null; var n = Number(String(v).replace(",", ".").replace(/\s/g, "")); return isFinite(n) ? n : null; }
  function L3(ru, qq, uz) { return LANG === "qq" ? qq : LANG === "uz" ? uz : ru; }
  function nfmt(n) { return String(Math.round(n * 100) / 100).replace(".", ","); }
  function loanRate(o) {
    var a = num(o.rate), b = num(o.rate_to);
    if (a != null && b != null) return nfmt(a) + "–" + nfmt(b) + "%";
    if (a != null) return nfmt(a) + "%";
    return o.rate_text ? trOr(o.rate_text) : "—";
  }
  function loanAmount(o) {
    var a = num(o.amount);
    if (a == null) return o.amount_text ? trOr(o.amount_text) : "—";
    var v = a >= 1e9 ? nfmt(a / 1e9) + " " + L3("млрд", "mlrd", "mlrd") : nfmt(a / 1e6) + " " + L3("млн", "mln", "mln");
    return L3("до " + v, v + " ge shekem", v + " gacha");
  }
  function loanTerm(o) {
    var m = num(o.term);
    if (m == null) return "—";
    var y = m >= 24 && m % 12 === 0, v = y ? m / 12 : m;
    if (LANG === "qq") return v + (y ? " jılǵa" : " ayǵa") + " shekem";
    if (LANG === "uz") return v + (y ? " yilgacha" : " oygacha");
    return "до " + v + (y ? (v % 10 === 1 && v % 100 !== 11 ? " года" : " лет") : " мес.");
  }
  function bankName(code) { return trOr((BANK[code] || [])[2] || ""); }
  function loanTitle(o) { return o.name ? o.name : o.kind; }
  function loanTags(o) { return String(o.tags || "").split(",").map(function (t) { return t.trim(); }).filter(Boolean); }
  function bankLogo(code, cls) {
    var b = BANK[code] || ["", "?", "", "#0d7480"];
    return '<span class="lb-logo' + (cls ? " " + cls : "") + '" style="background:' + b[3] + '">' + esc(b[1]) + "</span>";
  }
  function loanIn(o, tab) {
    if (tab === "lgota") return o.cat === "lgota";
    if (tab === "gov") return o.cat === "gov";
    if (tab === "person") return o.cat === "comm" && o.seg === "person";
    return o.cat === "comm" && o.seg === "business";
  }
  function loanSort(a, b) {
    var x = num(a.rate), y = num(b.rate);
    if ((a.status === "paused") !== (b.status === "paused")) return a.status === "paused" ? 1 : -1;
    if (x == null && y == null) return 0;
    if (x == null) return 1; if (y == null) return -1;
    return x - y;
  }
  function loanMatch(o, q) {
    var b = BANK[o.bank] || [];
    var hay = [o.name, o.kind, o.tags, b[1], b[2], b[5], trOr(o.kind), trOr(b[2])].concat(loanTags(o).map(trOr)).join(" ").toLowerCase();
    return q.split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) >= 0 || (/^\d/.test(w) && String(o.rate).indexOf(w.replace("%", "")) === 0); });
  }
  function loanCard(o) {
    var b = BANK[o.bank] || ["", "?", "", "#0d7480", "", ""];
    var paused = o.status === "paused", r = num(o.rate);
    var badge = o.kk ? '<span class="tag terra">Для Каракалпакстана</span>' : "";
    var catTag = o.cat === "lgota" ? '<span class="tag">Льготный</span>' : o.cat === "gov" ? '<span class="tag ochre">Госпрограмма</span>' : (o.seg === "business" ? '<span class="tag teal">Для бизнеса</span>' : "");
    var tags = loanTags(o).filter(function (t) { return t !== "Для Каракалпакстана"; }).slice(0, 3).map(function (t) { return '<span class="tag soft">' + esc(t) + "</span>"; }).join("");
    return '<article class="lcard' + (paused ? " paused" : "") + (o.kk ? " kk" : "") + '" data-lid="' + esc(o.id) + '">' +
      '<div class="lc-head">' + bankLogo(o.bank) + '<div class="lc-t"><span class="small muted">' + esc(b[2]) + "</span><b>" + (o.name ? esc(o.name) : esc(o.kind)) + "</b>" + (o.name ? '<span class="small">' + esc(o.kind) + "</span>" : "") + "</div></div>" +
      '<div class="lc-tags">' + catTag + badge + tags + "</div>" +
      '<dl class="lc-kv"><div><dt>Ставка</dt><dd class="lc-rate">' + esc(loanRate(o)) + "</dd></div><div><dt>Сумма</dt><dd>" + esc(loanAmount(o)) + "</dd></div><div><dt>Срок</dt><dd>" + esc(loanTerm(o)) + "</dd></div></dl>" +
      '<div class="lc-foot"><span class="lstatus ' + (paused ? "off" : "on") + '">' + (paused ? "Временно приостановлен" : "Выдаётся") + "</span>" +
        '<span class="lc-btns">' + (r != null && !paused ? '<button class="btn btn-soft btn-sm" data-loan="' + esc(o.id) + '">Рассчитать</button>' : "") +
        (safeUrl(o.link) ? '<a class="btn btn-primary btn-sm" href="' + esc(o.link) + '" target="_blank" rel="noopener">Сайт банка</a>' : "") + "</span></div>" +
    "</article>";
  }
  function loansFiltered() {
    var s = loanState;
    return s.list.filter(function (o) {
      if (s.hide && o.status === "paused") return false;
      if (s.bank && o.bank !== s.bank) return false;
      if (s.goal !== "all" && o.goal !== s.goal) return false;
      return true;
    });
  }
  function drawLoans() {
    var s = loanState, box = document.getElementById("loanList");
    if (!box) return;
    var base = loansFiltered(), q = s.q.trim().toLowerCase(), list, head;
    if (q.length >= 2) {
      list = s.list.filter(function (o) { return (!s.hide || o.status !== "paused") && loanMatch(o, q); }).sort(loanSort);
      head = "<h2>Результаты поиска</h2>";
    } else {
      list = base.filter(function (o) { return loanIn(o, s.tab); }).sort(loanSort);
      var t = LTABS.filter(function (x) { return x[0] === s.tab; })[0];
      head = "<h2>" + esc(t[1]) + '</h2><span class="muted small">Сначала — самая низкая ставка</span>';
    }
    document.querySelectorAll("[data-ltab]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.ltab === s.tab && q.length < 2);
      var c = b.querySelector(".lt-n"); if (c) c.textContent = base.filter(function (o) { return loanIn(o, b.dataset.ltab); }).length;
    });
    document.querySelectorAll("[data-lgoal]").forEach(function (b) { b.classList.toggle("active", b.dataset.lgoal === s.goal); });
    document.querySelectorAll("[data-lbank]").forEach(function (b) { b.classList.toggle("active", b.dataset.lbank === s.bank); });
    var hb = document.querySelector("[data-lhide]"); if (hb) hb.classList.toggle("active", s.hide);
    var shown = s.all ? list : list.slice(0, 9);
    box.innerHTML = '<div class="section-head">' + head + "</div>" +
      (list.length ? '<div class="lgrid">' + shown.map(loanCard).join("") + "</div>" +
        (list.length > shown.length ? '<div class="lmore"><button class="btn btn-soft" data-lall>' + L3("Показать все", "Barlıǵın kórsetiw", "Hammasini ko‘rsatish") + " (" + list.length + ")</button></div>" : "")
        : '<div class="card muted">По этим условиям кредитов нет. Снимите часть фильтров.</div>');
    var kk = document.getElementById("loanKK");
    if (kk) kk.innerHTML = s.list.filter(function (o) { return o.kk && (!s.bank || o.bank === s.bank); }).map(loanCard).join("");
  }
  function loanCalcHtml() {
    var o = loanState.sel, b = o && BANK[o.bank];
    return '<section class="card calc" id="loanCalc">' +
      '<div><h2>Посчитайте до похода в банк</h2>' +
        (o ? '<div class="lsel">' + bankLogo(o.bank, "sm") + '<span><span class="small muted">Выбранный кредит:</span> <b>' + esc(loanTitle(o)) + "</b> · " + esc(bankName(o.bank)) + " · " + esc(loanRate(o)) + "</span></div>" : '<p class="small muted">Нажмите «Рассчитать» на любом кредите — ставка и срок подставятся сами.</p>') +
        '<div class="field"><label for="c-amount">Сумма <span class="range-val" id="v-amount">' + fmt(calc.amount) + ' сум</span></label><input type="range" id="c-amount" data-calc="amount" min="1000000" max="1000000000" step="1000000" value="' + calc.amount + '" /></div>' +
        '<div class="field"><label for="c-term">Срок <span class="range-val" id="v-term">' + calc.term + ' мес.</span></label><input type="range" id="c-term" data-calc="term" min="3" max="240" step="1" value="' + calc.term + '" /></div>' +
        '<div class="field"><label for="c-rate">Ставка <span class="range-val" id="v-rate">' + calc.rate + '% годовых</span></label><input type="range" id="c-rate" data-calc="rate" min="0" max="40" step="0.5" value="' + calc.rate + '" /></div>' +
        '<div class="chips" style="margin:0"><button class="chip' + (calc.kind === "annuity" ? " active" : "") + '" data-kind="annuity">Аннуитетный</button><button class="chip' + (calc.kind === "diff" ? " active" : "") + '" data-kind="diff">Дифференцированный</button></div>' +
      "</div>" +
      '<div><div class="calc-result" id="calcResult">' + calcResultHtml() + '</div><p class="small muted" style="margin:10px 2px 0">Расчёт примерный. Точные условия — в банке.</p></div>' +
    "</section>";
  }
  function pickLoan(id) {
    var o = loanState.list.filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    loanState.sel = o;
    calc.rate = num(o.rate) || 0;
    var t = num(o.term); if (t) calc.term = Math.min(Math.max(t, 3), 240);
    var a = num(o.amount); if (a && calc.amount > a) calc.amount = Math.max(1e6, Math.round(a / 1e6) * 1e6);
    var box = document.getElementById("loanCalc");
    if (box) { box.outerHTML = loanCalcHtml(); box = document.getElementById("loanCalc"); box.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }
  function lowestRates(list) {
    var rows = [["mortgage", "Ипотека"], ["edu", "Образовательный кредит"], ["biz", "Свой бизнес"], ["agro", "Сельское хозяйство"], ["micro", "Микрозайм"], ["green", "Зелёная энергия"]];
    return rows.map(function (g) {
      var c = list.filter(function (o) { return o.goal === g[0] && o.status !== "paused" && num(o.rate) != null && !(o.goal === "edu" && /Для женщин/.test(o.tags)); }).sort(loanSort);
      if (!c.length) return "";
      var min = num(c[0].rate), same = c.filter(function (o) { return num(o.rate) === min; });
      var banks = same.map(function (o) { return o.bank; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
      return '<button class="lrate" data-lgoto="' + esc(c[0].id) + '"><span><b>' + esc(g[1]) + '</b><span class="small muted">' +
        (same.length === 1 ? esc(loanTitle(c[0])) + " · " : "") + banks.map(function (k) { return esc(bankName(k)); }).join(", ") + '</span></span><span class="lrate-v">' + esc(loanRate(c[0])) + "</span></button>";
    }).join("");
  }
  function viewCredits() {
    return load("loans").then(function (raw) {
      var list = (Array.isArray(raw) ? raw : []).filter(function (o) { return o && BANK[o.bank]; });
      loanState.list = list;
      var s = loanState;
      var kkCount = list.filter(function (o) { return o.kk; }).length;
      var html =
        '<section class="hhero lhero"><div class="ornament" aria-hidden="true"></div>' +
          '<span class="hkicker">Кредиты · 9 государственных банков</span>' +
          "<h1>Все кредиты госбанков в одном месте — сравните и выберите выгодный</h1>" +
          '<label class="sr-only" for="lq">Поиск кредита</label>' +
          '<div class="hsearch">' + hico("search") + '<input id="lq" type="search" autocomplete="off" placeholder="Например: ипотека 17%, кредит для женщин, трактор" value="' + esc(s.q) + '" /></div>' +
          '<div class="lstats"><div><b>9</b><span>госбанков</span></div><div><b>' + list.length + "</b><span>кредитов</span></div><div><b>" + kkCount + "</b><span>для Каракалпакстана</span></div></div>" +
        "</section>" +
        '<div class="lbanks">' + BANKS.map(function (b) {
          return '<button class="lbank' + (s.bank === b[0] ? " active" : "") + '" data-lbank="' + b[0] + '">' + bankLogo(b[0]) + "<span>" + esc(b[2]) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="ltabs" role="tablist">' + LTABS.map(function (t) {
          return '<button class="ltab" role="tab" data-ltab="' + t[0] + '"><b>' + esc(t[1]) + ' <span class="lt-n"></span></b><span>' + esc(t[2]) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="lfilters"><div class="chips">' + LGOALS.map(function (g) { return '<button class="chip" data-lgoal="' + g[0] + '">' + esc(g[1]) + "</button>"; }).join("") + "</div>" +
          '<button class="ltoggle" data-lhide><span class="sw"></span>Скрыть приостановленные</button></div>' +
        (kkCount ? '<section class="section lkk"><div class="section-head"><div><h2>Специально для Каракалпакстана</h2><p class="muted small" style="margin:4px 0 0">Программы банков только для предпринимателей и застройщиков республики</p></div></div><div class="lgrid" id="loanKK"></div></section>' : "") +
        '<section class="section" id="loanList"></section>' +
        '<div class="section">' + loanCalcHtml() + "</div>" +
        '<section class="section"><div class="section-head"><h2>Самые низкие ставки сейчас</h2></div><div class="lrates">' + lowestRates(list) + "</div></section>" +
        '<section class="section"><div class="section-head"><h2>9 государственных банков</h2></div>' +
          '<p class="muted small" style="margin-top:-6px">Контакт-центры и официальные сайты. Список госбанков — по данным стратегии «Узбекистан-2030».</p>' +
          '<div class="ldir">' + BANKS.map(function (b) {
            return '<div class="ldir-i">' + bankLogo(b[0]) + '<span class="txt"><b>' + esc(b[2]) + '</b><span class="small"><a href="https://' + b[5] + '" target="_blank" rel="noopener">' + b[5] + "</a>" +
              (b[4] ? ' · <a href="' + tel(b[4]) + '">' + esc(b[4]) + "</a>" : "") + "</span></span></div>";
          }).join("") + "</div></section>" +
        '<div class="notice section"><b>Источники и проверка.</b> <span>Условия взяты с официальных сайтов 9 банков 18 декабря 2026 года. Банки часто меняют ставки и временно приостанавливают выдачу — перед визитом уточните в контакт-центре банка. Информация справочная и не является финансовой рекомендацией.</span></div>';
      return { html: pageHead("Кредиты и банки") + html, after: drawLoans };
    });
  }

  /* ---------- Реклама по блокам (лист ads, до 4 слайдов на блок) ---------- */
  var AD_BLOCKS = { home: 1, news: 1, health: 1, learn: 1, credits: 1, leisure: 1, info: 1 };
  var adState = { i: 0, n: 0, timer: null };
  function tashToday() { try { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tashkent" }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function adOn(a) {
    var t = tashToday(), s = String(a.start || "").slice(0, 10), e = String(a.end || "").slice(0, 10);
    return (!s || s <= t) && (!e || e >= t);
  }
  function adText(a, k) {
    var uz = a[k], ru = a[k + "_ru"];
    return String((LANG === "ru" ? (ru || uz) : (uz || ru)) || "").trim();
  }
  function adColor(c) { return /^#[0-9a-f]{6}$/i.test(String(c || "").trim()) ? String(c).trim() : "#0d7480"; }
  function adHtml(list) {
    var slides = list.map(function (a, i) {
      var link = String(a.link || "").trim(), inner = /^#[\w\-\/]*$/.test(link), ext = !inner && safeUrl(link);
      var href = inner ? link : ext ? link : "";
      var img = safeUrl(a.image) ? a.image : "", imgM = safeUrl(a.image_mobile) ? a.image_mobile : "";
      var c = adColor(a.color), title = adText(a, "title"), text = adText(a, "text"), btn = adText(a, "button") || L3("Подробнее", "Tolığıraq", "Batafsil");
      var tag = href ? "a" : "div";
      return "<" + tag + ' class="ad' + (img ? " has-img" : "") + '"' + (href ? ' href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener sponsored"' : "") : "") +
        ' style="--adc:' + c + '" aria-roledescription="slide" aria-label="' + (i + 1) + " / " + list.length + '"' + (i ? ' aria-hidden="true" tabindex="-1"' : "") + ">" +
        (img ? '<picture class="ad-img">' + (imgM ? '<source media="(max-width: 640px)" srcset="' + esc(imgM) + '" />' : "") + '<img src="' + esc(img) + '" alt="" loading="' + (i ? "lazy" : "eager") + '" /></picture>' : '<span class="ad-deco" aria-hidden="true"></span>') +
        '<span class="ad-top">' + (a.advertiser ? '<span class="ad-adv">' + esc(a.advertiser) + "</span>" : "<span></span>") + '<span class="ad-label">' + L3("Реклама", "Reklama", "Reklama") + "</span></span>" +
        '<span class="ad-body">' + (title ? "<b>" + esc(title) + "</b>" : "") + (text ? "<span>" + esc(text) + "</span>" : "") + (href ? '<span class="ad-btn">' + esc(btn) + " →</span>" : "") + "</span>" +
      "</" + tag + ">";
    }).join("");
    var many = list.length > 1;
    return '<section class="adslider" data-notr aria-roledescription="carousel" aria-label="' + L3("Реклама", "Reklama", "Reklama") + '">' +
      '<div class="ad-track">' + slides + "</div>" +
      (many ? '<button class="ad-arrow prev" data-ad="-1" aria-label="' + L3("Назад", "Artqa", "Orqaga") + '">‹</button><button class="ad-arrow next" data-ad="1" aria-label="' + L3("Вперёд", "Aldıǵa", "Oldinga") + '">›</button>' +
        '<div class="ad-dots">' + list.map(function (_, i) { return '<button data-addot="' + i + '" aria-label="' + (i + 1) + '"' + (i ? "" : ' class="on"') + "></button>"; }).join("") + "</div>" : "") +
    "</section>";
  }
  function adGo(i) {
    var box = document.querySelector(".adslider");
    if (!box || !adState.n) return;
    adState.i = (i + adState.n) % adState.n;
    box.querySelector(".ad-track").style.transform = "translateX(" + (-100 * adState.i) + "%)";
    box.querySelectorAll(".ad").forEach(function (el, k) { var on = k === adState.i; el.setAttribute("aria-hidden", on ? "false" : "true"); el.tabIndex = on ? 0 : -1; });
    box.querySelectorAll("[data-addot]").forEach(function (d, k) { d.classList.toggle("on", k === adState.i); });
  }
  function adAuto() {
    clearInterval(adState.timer);
    if (adState.n > 1) adState.timer = setInterval(function () { if (!document.hidden && !adState.hold) adGo(adState.i + 1); }, 6000);
  }
  function placeAds(name, arg) {
    clearInterval(adState.timer); adState.n = 0;
    if (!AD_BLOCKS[name] || (arg && name !== "health")) return;
    var hash = location.hash;
    load("ads").then(function (all) {
      if (location.hash !== hash || document.querySelector(".adslider")) return;
      var list = (Array.isArray(all) ? all : []).filter(function (a) { return a && String(a.block || "").trim() === name && adOn(a) && (adText(a, "title") || safeUrl(a.image)); })
        .sort(function (a, b) { return (Number(a.order) || 99) - (Number(b.order) || 99); }).slice(0, 4);
      if (!list.length) return;
      var head = app.querySelector(".page-head"), wrap = document.createElement("div");
      wrap.innerHTML = adHtml(list);
      var el = wrap.firstChild;
      if (head) head.parentNode.insertBefore(el, head.nextSibling); else app.insertBefore(el, app.firstChild);
      adState.i = 0; adState.n = list.length; adAuto();
      el.addEventListener("mouseenter", function () { adState.hold = true; });
      el.addEventListener("mouseleave", function () { adState.hold = false; });
      var x0 = null;
      el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; adState.hold = true; }, { passive: true });
      el.addEventListener("touchend", function (e) {
        adState.hold = false;
        if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) { adGo(adState.i + (dx < 0 ? 1 : -1)); adAuto(); }
      });
    }).catch(function () {});
  }

  /* ---------- Снежинки зимой (1 декабря — конец февраля) ---------- */
  function startSnow() {
    if (CFG.SNOW === false || document.getElementById("snow")) return;
    var m = new Date().getMonth();
    if (m !== 11 && m !== 0 && m !== 1) return;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var box = document.createElement("div"), n = window.innerWidth < 640 ? 16 : 30, h = "";
    box.id = "snow"; box.setAttribute("aria-hidden", "true");
    for (var i = 0; i < n; i++) {
      var dur = 9 + Math.random() * 14, size = 9 + Math.random() * 11;
      h += '<i style="left:' + (Math.random() * 100).toFixed(1) + "%;font-size:" + size.toFixed(0) + "px;opacity:" + (0.45 + Math.random() * 0.5).toFixed(2) +
        ";animation-duration:" + dur.toFixed(1) + "s;animation-delay:-" + (Math.random() * dur).toFixed(1) + 's"><b style="animation-duration:' + (2.5 + Math.random() * 3).toFixed(1) + 's">❄</b></i>';
    }
    box.innerHTML = h;
    document.body.appendChild(box);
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
            return '<div class="card item"><div class="event-date c-primary"><b>' + (isNaN(d) ? "—" : d.getDate()) + "</b><span>" + (isNaN(d) ? "" : MONTHS_SHORT[LANG][d.getMonth()]) + "</span></div>" +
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
    app.innerHTML = '<div class="loader">' + T("loading") + '</div>';
    var s = document.createElement("script");
    s.src = "admin.js?v=6"; s.onload = go;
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
      translateDom(app);
      startSlider();
      loadWidgets();
      if (out && out.after) out.after();
      placeAds(r.name, arg);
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
    if (t.dataset.lang) { e.preventDefault(); setLang(t.dataset.lang); return; }
    if (t.dataset.ad) { e.preventDefault(); adGo(adState.i + Number(t.dataset.ad)); adAuto(); return; }
    if (t.dataset.addot) { e.preventDefault(); adGo(Number(t.dataset.addot)); adAuto(); return; }
    if (t.dataset.hkind) {
      viewHealth.kind = t.dataset.hkind;
      document.querySelectorAll("[data-hkind]").forEach(function (b) { b.classList.toggle("active", b === t); });
      drawClinicList(); return;
    }
    if (t.dataset.bentab !== undefined) { viewHealth.ben = +t.dataset.bentab; drawBenefits(); return; }
    if (t.dataset.hjump !== undefined) {
      var j = t.dataset.hjump, sec = (t.getAttribute("href") || "").split("/")[1];
      if (location.hash.indexOf("#health") === 0) {
        e.preventDefault();
        if (j.indexOf("faq-") === 0) { var d = document.getElementById(j); if (d) d.open = true; }
        if (j.indexOf("ben-") === 0) { viewHealth.ben = +j.slice(4); drawBenefits(); }
        if (j.indexOf("c-") === 0) { viewHealth.kind = "all"; document.querySelectorAll("[data-hkind]").forEach(function (b) { b.classList.toggle("active", b.dataset.hkind === "all"); }); setHealthDistrict(""); }
        var target = document.querySelector('[data-cid="' + j.slice(2) + '"]') && j.indexOf("c-") === 0 ? document.querySelector('[data-cid="' + j.slice(2) + '"]') : document.getElementById(j.indexOf("faq-") === 0 ? j : sec);
        if (target) { target.scrollIntoView({ behavior: "smooth", block: "center" }); target.classList.add("hflash"); setTimeout(function () { target.classList.remove("hflash"); }, 1600); }
        var hr = document.getElementById("hresults"); if (hr) hr.innerHTML = "";
      }
      return;
    }
    if (t.dataset.rperiod) { ratesState.period = t.dataset.rperiod; drawRates(); loadRateHist(ratesState.period); return; }
    if (t.dataset.slide) { e.preventDefault(); clearInterval(slider.timer); goSlide(slider.i + Number(t.dataset.slide)); }
    else if (t.dataset.dot !== undefined) { e.preventDefault(); clearInterval(slider.timer); goSlide(Number(t.dataset.dot)); }
    else if (t.dataset.newscat) { viewNews.cat = t.dataset.newscat; render(); }
    else if (t.dataset.ltab) { loanState.tab = t.dataset.ltab; loanState.all = false; loanState.q = ""; var lq = document.getElementById("lq"); if (lq) lq.value = ""; drawLoans(); }
    else if (t.dataset.lgoal) { loanState.goal = t.dataset.lgoal; loanState.all = false; drawLoans(); }
    else if (t.dataset.lbank) { loanState.bank = loanState.bank === t.dataset.lbank ? "" : t.dataset.lbank; loanState.all = false; drawLoans(); }
    else if (t.dataset.lhide !== undefined) { loanState.hide = !loanState.hide; drawLoans(); }
    else if (t.dataset.lall !== undefined) { loanState.all = true; drawLoans(); }
    else if (t.dataset.loan) { pickLoan(t.dataset.loan); }
    else if (t.dataset.lgoto) {
      var lo = loanState.list.filter(function (x) { return x.id === t.dataset.lgoto; })[0];
      if (lo) {
        loanState.tab = lo.cat === "comm" ? lo.seg : lo.cat; loanState.goal = lo.goal; loanState.bank = ""; loanState.q = ""; loanState.all = true; drawLoans();
        var el = document.querySelector('#loanList [data-lid="' + lo.id + '"]');
        if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hflash"); setTimeout(function () { el.classList.remove("hflash"); }, 1600); }
      }
    }
    else if (t.dataset.pcat) { viewLeisure.cat = t.dataset.pcat; render(); }
    else if (t.dataset.kind) {
      calc.kind = t.dataset.kind;
      document.querySelectorAll("[data-kind]").forEach(function (b) { b.classList.toggle("active", b === t); });
      document.getElementById("calcResult").innerHTML = calcResultHtml();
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
    if (t.dataset.conv !== undefined) {
      ratesState.amount = Number(t.value) || 0;
      var u = ratesState.list && ratesState.list.find(function (v) { return v.Ccy === "USD"; }), o = document.getElementById("convOut");
      if (u && o) o.textContent = money(ratesState.amount * Number(u.Rate), 0) + " " + T("sum");
    }
    if (t.id === "lq") { clearTimeout(drawLoans._t); loanState.q = t.value; loanState.all = false; drawLoans._t = setTimeout(drawLoans, 200); }
    if (t.id === "hq") { clearTimeout(healthSearch._t); var hv = t.value; healthSearch._t = setTimeout(function () { healthSearch(hv); }, 200); }
    if (t.id === "q") { clearTimeout(runSearch._t); var v = t.value; runSearch._t = setTimeout(function () { runSearch(v); }, 250); }
  });

  document.addEventListener("change", function (e) {
    if (e.target.dataset.district !== undefined) { viewHealth.district = e.target.value; render(); }
    if (e.target.dataset.hdistrict !== undefined) setHealthDistrict(e.target.value);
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
  if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  applyLang();
  render();
  startSnow();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
