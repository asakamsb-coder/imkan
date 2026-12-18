/* Imkon — админ-панель. Открывается по адресу сайта с #admin и нигде не показывается посетителям.
   Пароль проверяет Apps Script; на сайте он не хранится. */
(function () {
  "use strict";
  var CFG = window.IMKON_CONFIG || {};
  var root;                                   // контейнер страницы
  var S = { tab: "slides", slides: [], news: [], apps: [], ads: [], adBlock: "credits", adSel: null, adLang: "uz", sel: null, lang: "ru", newsFilter: "draft", busy: false };

  /* ---------- утилиты ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function token() { try { return sessionStorage.getItem("imkon:admin") || ""; } catch (e) { return ""; } }
  function setToken(t) { try { t ? sessionStorage.setItem("imkon:admin", t) : sessionStorage.removeItem("imkon:admin"); } catch (e) {} }
  function tokenAlive() { var t = token().split("."); return t.length === 2 && Number(t[0]) > Date.now(); }
  function toast(m) { var t = document.getElementById("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("show"); }, 3200); }
  function yes(v) { return v === true || /^(да|yes|true|1)$/i.test(String(v || "").trim()); }
  function today() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tashkent" }); }
  function fmtD(iso) { if (!iso) return ""; var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? esc(iso) : d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }); }

  function api(action, payload) {
    if (!CFG.API_URL) return Promise.reject(new Error("API_URL не задан в config.js"));
    var body = Object.assign({ action: action, token: token() }, payload || {});
    return fetch(CFG.API_URL, { method: "POST", body: JSON.stringify(body) })   // text/plain — без лишних CORS-запросов
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok && d.error === "auth") { setToken(""); render(); throw new Error("Сессия истекла, войдите снова"); }
        if (!d.ok) throw new Error(errText(d));
        return d;
      });
  }
  function errText(d) {
    return { locked: "Слишком много попыток. Вход заблокирован на 15 минут.", no_password: "Пароль ещё не задан. В таблице: меню Imkon → «Задать пароль админ-панели».",
      wrong: "Неверный пароль" + (d.left != null ? ". Осталось попыток: " + d.left : ""), type: "Нужен файл JPG, PNG или WebP", size: "Фото слишком большое",
      changed: "Строка изменилась в таблице. Обновите список.", sheet: "Нет доступа к этому листу" }[d.error] || ("Ошибка: " + (d.error || "неизвестная"));
  }
  function busy(on) { S.busy = on; root.classList.toggle("adm-busy", on); }

  /* ---------- вход ---------- */
  function loginView() {
    return '<div class="adm-login"><form class="card adm-login-card" data-adm="login">' +
      '<div class="item"><img src="assets/logo.svg" width="36" height="36" alt="" /><b style="font-size:1.1rem">Imkon · Админ</b></div>' +
      '<div class="notice teal small">Страница скрыта: её нет в меню сайта, она открывается только по прямому адресу.</div>' +
      "<h1 style='font-size:1.5rem;margin:0'>Вход для администратора</h1>" +
      '<div class="field"><label for="adm-pass">Пароль</label><input id="adm-pass" name="password" type="password" autocomplete="current-password" required /></div>' +
      '<button class="btn btn-primary btn-block">Войти</button>' +
      '<p class="small muted" style="margin:0">После 5 неверных попыток вход блокируется на 15 минут.</p>' +
      (!CFG.API_URL ? '<div class="notice small">API_URL не задан в config.js — админ-панель не сможет работать.</div>' : "") +
    "</form></div>";
  }

  /* ---------- оболочка ---------- */
  var TABS = [["slides", "Слайды"], ["ads", "Реклама"], ["news", "Новости"], ["apps", "Заявки"]];
  function shell(inner) {
    var drafts = S.news.filter(function (n) { return !yes(n.published); }).length;
    return '<div class="adm">' +
      '<aside class="adm-side"><div class="item adm-brand"><img src="assets/logo.svg" width="34" height="34" alt="" /><span class="txt"><b>Imkon</b><span>Админ-панель</span></span></div>' +
      '<nav class="adm-nav">' + TABS.map(function (t) {
        var badge = t[0] === "news" && drafts ? '<span class="adm-badge">' + drafts + "</span>" : t[0] === "apps" && S.apps.length ? '<span class="adm-badge">' + S.apps.length + "</span>" : "";
        return '<button class="' + (S.tab === t[0] ? "active" : "") + '" data-adm-tab="' + t[0] + '">' + t[1] + badge + "</button>";
      }).join("") + "</nav>" +
      '<div class="adm-side-foot"><a href="#home" target="_blank" rel="noopener">Открыть сайт ↗</a><button class="adm-link danger" data-adm="logout">Выйти</button></div></aside>' +
      '<section class="adm-main">' + inner + "</section></div>";
  }

  /* ---------- слайды ---------- */
  var LANGS = [["ru", "RU · Русский"], ["qq", "QQ · Qaraqalpaqsha"], ["uz", "UZ · Oʻzbekcha"]];
  function sortSlides() { S.slides.sort(function (a, b) { return (Number(a.order) || 99) - (Number(b.order) || 99); }); }
  function slideState(s) {
    if (!yes(s.published)) return ["Скрыт", "off"];
    var t = today();
    if (s.start && String(s.start) > t) return ["С " + fmtD(s.start), "wait"];
    if (s.end && String(s.end) < t) return ["Завершён", "off"];
    return ["На сайте", "on"];
  }
  function thumb(s) {
    var img = s.image && /^(https?:\/\/|assets\/)/.test(s.image) ? s.image : "";
    return '<span class="adm-thumb">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : "") + "</span>";
  }
  function slidesView() {
    sortSlides();
    var cur = S.sel != null ? S.slides[S.sel] : null;
    var live = S.slides.filter(function (s) { return slideState(s)[1] === "on"; }).length;
    return '<div class="adm-head"><div><h1>Слайды на главной</h1><p class="muted small">На сайте показываются первые 5 активных по порядку. Сейчас активных: ' + live + ".</p></div>" +
      '<button class="btn btn-soft" data-adm="add-slide">+ Добавить слайд</button></div>' +
      '<div class="adm-split">' +
        '<div class="card adm-list">' + (S.slides.length ? S.slides.map(function (s, i) {
          var st = slideState(s);
          return '<div class="adm-row' + (i === S.sel ? " sel" : "") + '">' +
            '<button class="adm-row-main" data-adm-sel="' + i + '"><span class="adm-n">' + (i + 1) + "</span>" + thumb(s) +
            '<span class="txt"><b>' + esc(s.title || "Без заголовка") + '</b><span>' + esc(s.tag || "") + (s.end ? " · до " + fmtD(s.end) : "") + "</span></span>" +
            '<span class="adm-state ' + st[1] + '">' + st[0] + "</span></button>" +
            '<span class="adm-order"><button aria-label="Выше" data-adm-move="' + i + ':-1"' + (i ? "" : " disabled") + '>▲</button><button aria-label="Ниже" data-adm-move="' + i + ':1"' + (i < S.slides.length - 1 ? "" : " disabled") + ">▼</button></span></div>";
        }).join("") : '<div class="stack"><p class="muted" style="margin:0">Слайдов в таблице пока нет. Сейчас на сайте показываются 5 стартовых слайдов.</p>' +
          '<button class="btn btn-primary" data-adm="import-slides">Перенести 5 стартовых слайдов сюда</button></div>') + "</div>" +
        '<div class="card adm-edit">' + (cur ? slideForm(cur) : '<p class="muted">Выберите слайд слева или добавьте новый.</p>') + "</div>" +
      "</div>";
  }
  function linkOptions(cur) {
    var sections = [["#news", "Раздел: Новости"], ["#health", "Раздел: Здоровье"], ["#health/benefits", "Раздел: Льготы"], ["#learn", "Раздел: Обучение"],
      ["#credits", "Раздел: Кредиты"], ["#leisure", "Раздел: Отдых"], ["#info", "Раздел: Полезное"], ["#apply", "Форма консультации"]];
    var news = S.news.filter(function (n) { return yes(n.published); }).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 40)
      .map(function (n) { return ["#news/" + n.id, "Новость: " + String(n.title).slice(0, 70)]; });
    var all = sections.concat(news);
    var known = all.some(function (o) { return o[0] === cur; });
    return all.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") +
      '<option value="__custom"' + (!known && cur ? " selected" : "") + ">Своя ссылка https://…</option>";
  }
  function slideForm(s) {
    var L = S.lang, sfx = L === "ru" ? "" : "_" + L;
    var isCustom = s.link && !/^#/.test(s.link);
    return '<form data-adm="save-slide" class="stack">' +
      '<div class="adm-edit-head"><b>Слайд ' + (S.sel + 1) + '</b><label class="checkbox" style="margin:0"><input type="checkbox" name="published"' + (yes(s.published) ? " checked" : "") + " /> Показывать на сайте</label></div>" +
      '<div class="adm-photos">' +
        photoBox("image", "Фото для компьютера · 1920×1080", s.image, "wide") +
        photoBox("image_mobile", "Для телефона · 1080×1350 (необязательно)", s.image_mobile, "tall") +
      "</div>" +
      '<div class="chips" style="margin:0">' + LANGS.map(function (l) {
        var filled = l[0] === "ru" || s["title_" + l[0]];
        return '<button type="button" class="chip' + (L === l[0] ? " active" : "") + '" data-adm-lang="' + l[0] + '">' + l[1] + (filled ? "" : " ·  пусто") + "</button>";
      }).join("") + "</div>" +
      (L !== "ru" ? '<p class="small muted" style="margin:0">Если поле на этом языке пустое, на сайте покажется русский текст.</p>' : "") +
      '<div class="field" style="margin:0"><label>Заголовок (' + L.toUpperCase() + ')</label><input name="title' + sfx + '" value="' + esc(s["title" + sfx]) + '" maxlength="120"' + (L === "ru" ? " required" : "") + " /></div>" +
      '<div class="field" style="margin:0"><label>Короткий текст (' + L.toUpperCase() + ')</label><input name="text' + sfx + '" value="' + esc(s["text" + sfx]) + '" maxlength="180" /></div>' +
      '<div class="row"><div class="field" style="margin:0"><label>Метка темы</label><input name="tag" value="' + esc(s.tag) + '" maxlength="30" placeholder="Здоровье, Льготы, Важно…" /></div>' +
      '<div class="field" style="margin:0"><label>Текст кнопки</label><input name="button" value="' + esc(s.button || "Читать") + '" maxlength="24" /></div></div>' +
      '<div class="field" style="margin:0"><label>Куда ведёт кнопка</label><select name="linkSel" data-adm-linksel>' + linkOptions(s.link) + "</select>" +
        '<input name="linkCustom" placeholder="https://…" value="' + (isCustom ? esc(s.link) : "") + '" style="margin-top:8px' + (isCustom ? "" : ";display:none") + '" /></div>' +
      '<div class="row"><div class="field" style="margin:0"><label>Показывать с</label><input type="date" name="start" value="' + esc(String(s.start || "").slice(0, 10)) + '" /></div>' +
      '<div class="field" style="margin:0"><label>Показывать по (необязательно)</label><input type="date" name="end" value="' + esc(String(s.end || "").slice(0, 10)) + '" /></div></div>' +
      '<div class="adm-actions"><button class="btn btn-primary">Сохранить</button><button type="button" class="btn adm-del" data-adm="del-slide">Удалить слайд</button></div>' +
    "</form>";
  }
  function photoBox(field, label, url, kind) {
    var ok = url && /^(https?:\/\/|assets\/)/.test(url);
    return '<div class="adm-photo ' + kind + '"><span class="small" style="font-weight:700">' + label + "</span>" +
      '<div class="adm-photo-prev">' + (ok ? '<img src="' + esc(url) + '" alt="" />' : '<span class="small muted">Фото не выбрано — будет рисунок по теме</span>') + "</div>" +
      '<div class="btn-row">' +
        '<label class="btn btn-soft adm-file">Выбрать фото<input type="file" accept="image/jpeg,image/png,image/webp" data-adm-upload="' + field + '" /></label>' +
        '<label class="btn btn-soft adm-file adm-cam">Сделать фото<input type="file" accept="image/*" capture="environment" data-adm-upload="' + field + '" /></label>' +
        (url ? '<button type="button" class="btn adm-link" data-adm-clear="' + field + '">Убрать</button>' : "") +
      "</div></div>";
  }
  // Читает поля формы в текущий слайд, чтобы смена языка и загрузка фото не теряли введённое
  function syncForm() {
    var f = root.querySelector('form[data-adm="save-slide"]');
    if (!f || S.sel == null) return;
    var s = S.slides[S.sel];
    ["title", "text", "title_qq", "text_qq", "title_uz", "text_uz", "tag", "button", "start", "end"].forEach(function (k) { if (f.elements[k]) s[k] = f.elements[k].value.trim(); });
    s.published = f.elements.published.checked ? "да" : "";
    var sel = f.elements.linkSel.value;
    s.link = sel === "__custom" ? f.elements.linkCustom.value.trim() : sel;
  }

  /* сжатие фото в браузере: длинная сторона до maxW, JPEG 82% */
  function resize(file, maxW, maxH) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, maxW / img.width, maxH / img.height);
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.82).split(",")[1]);
      };
      img.onerror = function () { fail(new Error("Не удалось прочитать фото")); };
      img.src = url;
    });
  }

  /* ---------- реклама по блокам ---------- */
  var AD_BLOCKS = [["home", "Главная"], ["news", "Новости"], ["health", "Здоровье"], ["learn", "Обучение"], ["credits", "Кредиты"], ["leisure", "Отдых"], ["info", "Полезное"]];
  var AD_MAX = 4;
  function adList() {
    return S.ads.filter(function (a) { return String(a.block || "") === S.adBlock; })
      .sort(function (a, b) { return (Number(a.order) || 99) - (Number(b.order) || 99); });
  }
  function adColor(c) { return /^#[0-9a-f]{6}$/i.test(String(c || "")) ? c : "#0d7480"; }
  function adPreview(a) {
    var L = S.adLang, t = L === "ru" ? (a.title_ru || a.title) : (a.title || a.title_ru), x = L === "ru" ? (a.text_ru || a.text) : (a.text || a.text_ru);
    var b = (L === "ru" ? (a.button_ru || a.button) : (a.button || a.button_ru)) || (L === "ru" ? "Подробнее" : "Batafsil");
    var img = a.image && /^https?:\/\//.test(a.image) ? a.image : "";
    return '<div class="adm-adprev" style="--adc:' + adColor(a.color) + '">' + (img ? '<img src="' + esc(img) + '" alt="" />' : "") +
      '<span class="adm-adprev-top"><span>' + esc(a.advertiser || "Рекламодатель") + "</span><i>" + (L === "ru" ? "Реклама" : "Reklama") + "</i></span>" +
      '<span class="adm-adprev-body"><b>' + esc(t || "Заголовок") + "</b><span>" + esc(x || "") + "</span>" + (a.link ? "<em>" + esc(b) + " →</em>" : "") + "</span></div>";
  }
  function adsView() {
    var list = adList(), cur = S.adSel != null ? list[S.adSel] : null;
    var cnt = function (k) { return S.ads.filter(function (a) { return String(a.block || "") === k; }).length; };
    return '<div class="adm-head"><div><h1>Реклама по блокам сайта</h1><p class="muted small">В каждом блоке — до 4 слайдов. Слайдер стоит первым, под заголовком раздела, и меняется каждые 6 секунд. Метка «Reklama» ставится всегда. Если в блоке нет включённых слайдов — рекламы там нет.</p></div>' +
      (list.length < AD_MAX ? '<button class="btn btn-soft" data-adm="add-ad">+ Добавить слайд</button>' : "") + "</div>" +
      '<div class="chips">' + AD_BLOCKS.map(function (b) {
        return '<button class="chip' + (S.adBlock === b[0] ? " active" : "") + '" data-adm-adblock="' + b[0] + '">' + b[1] + " " + cnt(b[0]) + "/" + AD_MAX + "</button>";
      }).join("") + "</div>" +
      '<div class="adm-split">' +
        '<div class="card adm-list">' + (list.length ? list.map(function (a, i) {
          var st = slideState(a), img = a.image && /^https?:\/\//.test(a.image) ? a.image : "";
          return '<div class="adm-row' + (i === S.adSel ? " sel" : "") + '">' +
            '<button class="adm-row-main" data-adm-adsel="' + i + '"><span class="adm-n">' + (i + 1) + "</span>" +
            '<span class="adm-thumb" style="background:' + adColor(a.color) + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : "") + "</span>" +
            '<span class="txt"><b>' + esc(a.title || a.title_ru || "Без заголовка") + "</b><span>" + esc(a.advertiser || "") + (a.end ? " · до " + fmtD(a.end) : "") + "</span></span>" +
            '<span class="adm-state ' + st[1] + '">' + st[0] + "</span></button>" +
            '<span class="adm-order"><button aria-label="Выше" data-adm-admove="' + i + ':-1"' + (i ? "" : " disabled") + '>▲</button><button aria-label="Ниже" data-adm-admove="' + i + ':1"' + (i < list.length - 1 ? "" : " disabled") + ">▼</button></span></div>";
        }).join("") + (list.length >= AD_MAX ? '<p class="small muted" style="margin:6px 0 0">Все 4 места заняты — удалите слайд, чтобы добавить новый.</p>' : "")
          : '<p class="muted" style="margin:0">В этом блоке рекламы нет. Нажмите «+ Добавить слайд».</p>') + "</div>" +
        '<div class="card adm-edit">' + (cur ? adForm(cur, S.adSel) : '<p class="muted">Выберите слайд слева или добавьте новый.</p>') + "</div>" +
      "</div>";
  }
  function adPhotoBox(field, label, url) {
    var ok = url && /^https?:\/\//.test(url);
    return '<div class="adm-photo ' + (field === "image" ? "wide" : "tall") + '"><span class="small" style="font-weight:700">' + label + "</span>" +
      '<div class="adm-photo-prev">' + (ok ? '<img src="' + esc(url) + '" alt="" />' : '<span class="small muted">Без картинки — цветной фон</span>') + "</div>" +
      '<div class="btn-row"><label class="btn btn-soft adm-file">Выбрать картинку<input type="file" accept="image/jpeg,image/png,image/webp" data-adm-adupload="' + field + '" /></label>' +
        (url ? '<button type="button" class="btn adm-link" data-adm-adclear="' + field + '">Убрать</button>' : "") + "</div></div>";
  }
  function adForm(a, i) {
    var L = S.adLang, sfx = L === "ru" ? "_ru" : "";
    return '<form data-adm="save-ad" class="stack">' +
      '<div class="adm-edit-head"><b>Слайд ' + (i + 1) + '</b><label class="checkbox" style="margin:0"><input type="checkbox" name="published"' + (yes(a.published) ? " checked" : "") + " /> Показывать на сайте</label></div>" +
      '<div class="adm-photos">' + adPhotoBox("image", "Для компьютера · 1920×700", a.image) + adPhotoBox("image_mobile", "Для телефона · 1080×1200 (необязательно)", a.image_mobile) + "</div>" +
      '<div class="row"><div class="field" style="margin:0"><label>Рекламодатель</label><input name="advertiser" value="' + esc(a.advertiser) + '" maxlength="40" placeholder="Например: Xalq banki" /></div>' +
        '<div class="field" style="margin:0"><label>Цвет фона</label><input type="color" name="color" value="' + adColor(a.color) + '" style="height:44px;padding:4px" /></div></div>' +
      '<div class="field" style="margin:0"><label>Ссылка кнопки</label><input name="link" value="' + esc(a.link) + '" placeholder="https://… или #credits" maxlength="300" /></div>' +
      '<div class="row"><div class="field" style="margin:0"><label>Показывать с</label><input type="date" name="start" value="' + esc(String(a.start || "").slice(0, 10)) + '" /></div>' +
        '<div class="field" style="margin:0"><label>по (необязательно)</label><input type="date" name="end" value="' + esc(String(a.end || "").slice(0, 10)) + '" /></div></div>' +
      '<div class="chips" style="margin:0"><button type="button" class="chip' + (L === "uz" ? " active" : "") + '" data-adm-adlang="uz">UZ — главный</button><button type="button" class="chip' + (L === "ru" ? " active" : "") + '" data-adm-adlang="ru">RU' + (a.title_ru ? "" : " · пусто") + "</button></div>" +
      (L === "ru" ? '<p class="small muted" style="margin:0">Если русский текст пустой, на русской версии сайта покажется узбекский.</p>' : "") +
      '<div class="row"><div class="field" style="margin:0"><label>Заголовок (' + L.toUpperCase() + ')</label><input name="title' + sfx + '" value="' + esc(a["title" + sfx]) + '" maxlength="70"' + (L === "uz" ? " required" : "") + " /></div>" +
        '<div class="field" style="margin:0"><label>Текст кнопки</label><input name="button' + sfx + '" value="' + esc(a["button" + sfx]) + '" maxlength="24" placeholder="' + (L === "ru" ? "Подробнее" : "Batafsil") + '" /></div></div>' +
      '<div class="field" style="margin:0"><label>Короткий текст (' + L.toUpperCase() + ')</label><input name="text' + sfx + '" value="' + esc(a["text" + sfx]) + '" maxlength="140" /></div>' +
      '<span class="small muted">Предпросмотр</span>' + adPreview(a) +
      '<div class="adm-actions"><button class="btn btn-primary">Сохранить</button><button type="button" class="btn adm-del" data-adm="del-ad">Удалить слайд</button></div>' +
    "</form>";
  }
  function syncAdForm() {
    var f = root.querySelector('form[data-adm="save-ad"]');
    if (!f || S.adSel == null) return;
    var a = adList()[S.adSel];
    if (!a) return;
    ["advertiser", "color", "link", "start", "end", "title", "text", "button", "title_ru", "text_ru", "button_ru"].forEach(function (k) { if (f.elements[k]) a[k] = f.elements[k].value.trim(); });
    a.published = f.elements.published.checked ? "да" : "";
  }
  function adClick(d) {
    if (d.admAdblock) { syncAdForm(); S.adBlock = d.admAdblock; S.adSel = null; render(); return true; }
    if (d.admAdsel != null) {
      syncAdForm(); S.adSel = Number(d.admAdsel); render();
      if (window.innerWidth <= 900) { var ed = root.querySelector(".adm-edit"); if (ed) ed.scrollIntoView({ behavior: "smooth" }); }
      return true;
    }
    if (d.admAdlang) { syncAdForm(); S.adLang = d.admAdlang; render(); return true; }
    if (d.admAdclear) { syncAdForm(); adList()[S.adSel][d.admAdclear] = ""; render(); return true; }
    if (d.adm === "add-ad") {
      syncAdForm();
      var list = adList();
      if (list.length >= AD_MAX) { toast("В блоке уже 4 слайда"); return true; }
      var max = list.reduce(function (m, a) { return Math.max(m, Number(a.order) || 0); }, 0);
      S.ads.push({ block: S.adBlock, order: max + 1, color: "#0d7480", published: "да" });
      S.adSel = list.length; S.adLang = "uz"; render(); return true;
    }
    if (d.admAdmove) {
      syncAdForm();
      var p = d.admAdmove.split(":"), l2 = adList(), i = Number(p[0]), j = i + Number(p[1]), a = l2[i], b = l2[j];
      a.order = j + 1; b.order = i + 1;
      busy(true);
      Promise.all([a._row ? api("save", { sheet: "ads", row: a._row, data: strip(a) }) : null, b._row ? api("save", { sheet: "ads", row: b._row, data: strip(b) }) : null])
        .then(function () { toast("Порядок сохранён"); if (S.adSel === i) S.adSel = j; else if (S.adSel === j) S.adSel = i; })
        .catch(function (er) { toast(er.message); }).then(function () { busy(false); render(); });
      return true;
    }
    if (d.adm === "del-ad") {
      var x = adList()[S.adSel];
      if (!confirm("Удалить рекламный слайд «" + (x.title || "без заголовка") + "»? Это нельзя отменить.")) return true;
      if (!x._row) { S.ads.splice(S.ads.indexOf(x), 1); S.adSel = null; render(); return true; }
      busy(true);
      api("remove", { sheet: "ads", row: x._row, id: x.id }).then(function () { toast("Слайд удалён"); S.adSel = null; return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return true;
    }
    return false;
  }
  function strip(o) { var c = Object.assign({}, o); delete c._row; return c; }
  function adUpload(t) {
    var file = t.files && t.files[0];
    if (!file) return;
    var field = t.dataset.admAdupload, wide = field === "image";
    syncAdForm(); busy(true); toast("Сжимаю и загружаю картинку…");
    resize(file, wide ? 1920 : 1080, wide ? 1920 : 1200)
      .then(function (b64) { return api("upload", { name: (wide ? "ad-" : "ad-m-") + Date.now() + ".jpg", mime: "image/jpeg", data: b64 }); })
      .then(function (r) { adList()[S.adSel][field] = r.url; toast("Картинка загружена. Нажмите «Сохранить»"); })
      .catch(function (er) { toast(er.message); })
      .then(function () { busy(false); render(); });
  }
  function adSave() {
    syncAdForm();
    var a = adList()[S.adSel];
    if (a.link && !/^(#[\w\-\/]*|https:\/\/\S+)$/.test(a.link)) { toast("Ссылка должна начинаться с https:// или # (раздел сайта)"); return; }
    if (a.start && a.end && a.end < a.start) { toast("Дата «по» раньше даты «с»"); return; }
    busy(true);
    api("save", { sheet: "ads", row: a._row, data: strip(a) }).then(function (r) { a._row = r.row; a.id = r.id; toast("Сохранено. На сайте — в течение минуты"); return loadAll(); })
      .catch(function (er) { toast(er.message); busy(false); });
  }

  /* ---------- новости ---------- */
  var CATS = ["Здоровье", "Экономика", "Махалля", "Обучение", "Льготы", "Работа", "Коммунальные", "Безопасность", "Транспорт", "Культура", "Платформа"];
  function newsView() {
    var list = S.news.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var drafts = list.filter(function (n) { return !yes(n.published); });
    var pub = list.filter(function (n) { return yes(n.published); });
    var shown = S.newsFilter === "draft" ? drafts : pub;
    return '<div class="adm-head"><div><h1>Новости</h1><p class="muted small">Черновики собираются автоматически каждый понедельник. Проверьте и опубликуйте нужные.' +
        (S.updatedAt ? " Список обновлён в " + S.updatedAt + "." : "") + '</p></div>' +
      '<div class="btn-row" style="flex:none"><button class="btn btn-soft adm-refresh" data-adm="refresh" title="Загрузить свежий список из таблицы"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>Обновить</button><button class="btn btn-soft" data-adm="fill-photos" title="Подобрать фото из фотобанка всем новостям без фото">Фото ко всем</button><button class="btn btn-soft" data-adm="collect">Собрать новости сейчас</button><button class="btn btn-primary" data-adm="add-news">+ Новость</button></div></div>' +
      '<div class="chips"><button class="chip' + (S.newsFilter === "draft" ? " active" : "") + '" data-adm-nf="draft">Черновики (' + drafts.length + ')</button>' +
      '<button class="chip' + (S.newsFilter === "pub" ? " active" : "") + '" data-adm-nf="pub">Опубликованные (' + pub.length + ")</button></div>" +
      (S.newsEdit ? newsForm(S.newsEdit) : "") +
      (shown.length ? '<div class="stack">' + shown.map(function (n) {
        return '<div class="card adm-news"><div class="news-row-meta"><span class="tag">' + esc(n.category || "—") + '</span><span class="small muted">' + esc(n.district || "") + " · " + fmtD(n.date) + (n.source ? " · " + esc(n.source) : "") + "</span>" +
            (n.lang ? '<span class="tag">' + esc(String(n.lang).toUpperCase()) + "</span>" : "") +
            (yes(n.digest) ? '<span class="tag ochre">Дайджест</span>' : "") + (yes(n.pinned) ? '<span class="tag red">Важно</span>' : "") + "</div>" +
          "<b>" + esc(n.title) + "</b>" + (n.summary ? '<span class="small muted">' + esc(String(n.summary).slice(0, 220)) + "</span>" : "") +
          (n.link ? '<a class="small" href="' + esc(n.link) + '" target="_blank" rel="noopener">Открыть источник ↗</a>' : "") +
          '<div class="btn-row adm-news-btns">' +
            (yes(n.published) ? '<button class="btn btn-soft" data-adm-news="' + n._row + ':unpub">Снять с сайта</button>' : '<button class="btn btn-primary" data-adm-news="' + n._row + ':pub">Опубликовать</button>') +
            '<button class="btn btn-soft" data-adm-news="' + n._row + ':digest">' + (yes(n.digest) ? "Убрать из дайджеста" : "В дайджест") + "</button>" +
            '<button class="btn btn-soft" data-adm-news="' + n._row + ':pin">' + (yes(n.pinned) ? "Открепить" : "Закрепить «Важно»") + "</button>" +
            '<button class="btn btn-soft" data-adm-news="' + n._row + ':edit">Изменить</button>' +
            '<button class="btn adm-del" data-adm-news="' + n._row + ':del">Удалить</button>' +
          "</div></div>";
      }).join("") + "</div>" : '<p class="muted">' + (S.newsFilter === "draft" ? "Черновиков нет. Нажмите «Собрать новости сейчас» или дождитесь понедельника." : "Опубликованных новостей нет.") + "</p>");
  }
  function newsForm(n) {
    return '<form class="card stack adm-newsform" data-adm="save-news"><b>' + (n._row ? "Изменить новость" : "Новая новость") + "</b>" +
      '<div class="field" style="margin:0"><label>Заголовок</label><input name="title" required maxlength="200" value="' + esc(n.title) + '" /></div>' +
      '<div class="field" style="margin:0"><label>Кратко (1–2 предложения своими словами)</label><textarea name="summary" rows="2" maxlength="300">' + esc(n.summary) + "</textarea></div>" +
      '<div class="field" style="margin:0"><label>Текст (необязательно)</label><textarea name="body" rows="4" maxlength="3000">' + esc(n.body) + "</textarea></div>" +
      '<div class="row"><div class="field" style="margin:0"><label>Рубрика</label><select name="category">' + CATS.map(function (c) { return "<option" + (c === n.category ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div>" +
      '<div class="field" style="margin:0"><label>География</label><input name="district" value="' + esc(n.district || "Весь Узбекистан") + '" list="adm-districts" /></div></div>' +
      '<datalist id="adm-districts"><option>Весь Узбекистан</option><option>Каракалпакстан</option><option>г. Нукус</option></datalist>' +
      '<div class="row"><div class="field" style="margin:0"><label>Источник</label><input name="source" value="' + esc(n.source) + '" placeholder="Минздрав, Kun.uz…" /></div>' +
      '<div class="field" style="margin:0"><label>Ссылка на источник</label><input name="link" type="url" value="' + esc(n.link) + '" placeholder="https://…" /></div></div>' +
      '<div class="row"><div class="field" style="margin:0"><label>Дата</label><input type="date" name="date" value="' + esc(String(n.date || today()).slice(0, 10)) + '" /></div>' +
      "</div>" +
      newsPhotoBox(n) +
      '<div class="field" style="margin:0"><label>Язык новости — на какой версии сайта показывать</label><select name="lang">' +
        [["", "Определить автоматически"], ["ru", "Русский (RU)"], ["qq", "Каракалпакский (QQ)"], ["uz", "Узбекский (UZ)"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === String(n.lang || "") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="adm-actions"><button class="btn btn-primary">Сохранить</button><button type="button" class="btn btn-soft" data-adm="cancel-news">Отмена</button></div></form>';
  }

  // Фото новости: своё (файл или камера) или подбор из фотобанка Pexels
  function newsPhotoBox(n) {
    var ok = n.image && /^https?:\/\//.test(n.image);
    return '<div class="adm-photo wide"><span class="small" style="font-weight:700">Фото новости</span>' +
      '<div class="adm-photo-prev">' + (ok ? '<img src="' + esc(n.image) + '" alt="" />' : '<span class="small muted">Фото нет — на сайте будет обложка с орнаментом по теме</span>') + "</div>" +
      (n.image_credit ? '<span class="small muted">Фото: ' + esc(n.image_credit) + "</span>" : "") +
      '<div class="btn-row">' +
        '<label class="btn btn-soft adm-file">Загрузить своё<input type="file" accept="image/jpeg,image/png,image/webp" data-news-upload="1" /></label>' +
        '<label class="btn btn-soft adm-file adm-cam">Сделать фото<input type="file" accept="image/*" capture="environment" data-news-upload="1" /></label>' +
        '<button type="button" class="btn btn-soft" data-adm="news-pexels">' + (n.image_credit ? "Другое фото" : "Подобрать из фотобанка") + "</button>" +
        (n.image ? '<button type="button" class="btn adm-link" data-adm="news-photo-clear">Убрать</button>' : "") +
      "</div></div>";
  }
  // Сохраняет введённый текст формы новости перед перерисовкой
  function syncNewsForm() {
    var f = root.querySelector('form[data-adm="save-news"]');
    if (!f || !S.newsEdit) return;
    ["title", "summary", "body", "category", "district", "source", "link", "date", "lang"].forEach(function (k) { if (f.elements[k]) S.newsEdit[k] = f.elements[k].value.trim(); });
  }

  /* ---------- заявки ---------- */
  function appsView() {
    var list = S.apps.slice().reverse();
    return '<div class="adm-head"><div><h1>Заявки на консультацию</h1><p class="muted small">Новые сверху. Полный список — в таблице, лист inbox_applications.</p></div></div>' +
      (list.length ? '<div class="stack">' + list.slice(0, 100).map(function (a) {
        return '<div class="card adm-news"><div class="news-row-meta"><b>' + esc(a.name) + "</b>" +
          (a.phone ? '<a class="tag" href="tel:' + esc(String(a.phone).replace(/[^\d+]/g, "")) + '">' + esc(a.phone) + "</a>" : "") +
          '<span class="small muted">' + esc(a.district || "") + " · " + esc(String(a.sent_at || "").slice(0, 16).replace("T", " ")) + "</span></div>" +
          (a.topic ? "<span><b>Тема:</b> " + esc(a.topic) + "</span>" : "") + (a.message ? '<span class="small muted">' + esc(a.message) + "</span>" : "") + "</div>";
      }).join("") + "</div>" : '<p class="muted">Заявок пока нет.</p>');
  }

  /* ---------- отрисовка и загрузка ---------- */
  function render() {
    if (!root) return;
    if (!tokenAlive()) { root.innerHTML = loginView(); return; }
    var inner = S.tab === "news" ? newsView() : S.tab === "apps" ? appsView() : S.tab === "ads" ? adsView() : slidesView();
    root.innerHTML = shell(inner);
  }
  function loadAll() {
    busy(true);
    S.adsErr = false;
    var adsReq = api("list", { sheet: "ads" }).catch(function () { S.adsErr = true; return { rows: [] }; });
    return Promise.all([api("list", { sheet: "slides" }), api("list", { sheet: "news" }), api("list", { sheet: "inbox_applications" }), adsReq])
      .then(function (r) { S.slides = r[0].rows; S.news = r[1].rows; S.apps = r[2].rows; S.ads = r[3].rows; S.updatedAt = new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); if (S.sel != null && S.sel >= S.slides.length) S.sel = null; })
      .catch(function (e) { toast(e.message); })
      .then(function () { busy(false); render(); });
  }

  /* ---------- события ---------- */
  function onClick(e) {
    var t = e.target.closest("button, [data-adm-sel]");
    if (!t || !root.contains(t) || S.busy) return;
    var d = t.dataset;
    if (d.admTab) { S.tab = d.admTab; S.newsEdit = null; render(); return; }
    if (adClick(d)) return;
    if (d.adm === "logout") { setToken(""); S = Object.assign(S, { slides: [], news: [], apps: [], sel: null }); render(); return; }
    if (d.admSel != null) {
      syncForm(); S.sel = Number(d.admSel); S.lang = "ru"; render();
      if (window.innerWidth <= 900) { var ed = root.querySelector(".adm-edit"); if (ed) ed.scrollIntoView({ behavior: "smooth" }); }
      return;
    }
    if (d.admLang) { syncForm(); S.lang = d.admLang; render(); return; }
    if (d.admClear) { syncForm(); S.slides[S.sel][d.admClear] = ""; render(); return; }
    if (d.adm === "import-slides") {
      busy(true); toast("Переношу слайды…");
      fetch("data/slides.json").then(function (r) { return r.json(); }).then(function (list) {
        return list.reduce(function (p, s, i) {
          var rec = Object.assign({}, s, { id: "s" + (i + 1), published: "да" });
          return p.then(function () { return api("save", { sheet: "slides", data: rec }); });
        }, Promise.resolve());
      }).then(function () { toast("Готово: 5 слайдов в таблице. Теперь их можно менять"); S.sel = 0; return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (d.adm === "add-slide") {
      syncForm();
      var max = S.slides.reduce(function (m, s) { return Math.max(m, Number(s.order) || 0); }, 0);
      S.slides.push({ order: max + 1, tag: "", title: "", text: "", button: "Читать", link: "#news", published: "" });
      S.sel = S.slides.length - 1; S.lang = "ru"; render(); return;
    }
    if (d.admMove) {
      var p = d.admMove.split(":"), i = Number(p[0]), j = i + Number(p[1]);
      var a = S.slides[i], b = S.slides[j];
      var oa = a.order, ob = b.order;
      a.order = ob || j + 1; b.order = oa || i + 1;
      if (a.order === b.order) { a.order = j + 1; b.order = i + 1; }
      busy(true);
      Promise.all([a._row ? api("save", { sheet: "slides", row: a._row, data: a }) : null, b._row ? api("save", { sheet: "slides", row: b._row, data: b }) : null])
        .then(function () { toast("Порядок сохранён"); if (S.sel === i) S.sel = j; else if (S.sel === j) S.sel = i; })
        .catch(function (er) { toast(er.message); }).then(function () { busy(false); render(); });
      return;
    }
    if (d.adm === "del-slide") {
      var s = S.slides[S.sel];
      if (!confirm("Удалить слайд «" + (s.title || "без заголовка") + "»? Это нельзя отменить.")) return;
      if (!s._row) { S.slides.splice(S.sel, 1); S.sel = null; render(); return; }
      busy(true);
      api("remove", { sheet: "slides", row: s._row, id: s.id }).then(function () { toast("Слайд удалён"); S.sel = null; return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (d.admNf) { S.newsFilter = d.admNf; render(); return; }
    if (d.adm === "add-news") { S.newsEdit = { date: today(), district: "Весь Узбекистан" }; render(); return; }
    if (d.adm === "cancel-news") { S.newsEdit = null; render(); return; }
    if (d.adm === "news-photo-clear") { syncNewsForm(); S.newsEdit.image = ""; S.newsEdit.image_credit = ""; render(); return; }
    if (d.adm === "news-pexels") {
      syncNewsForm();
      var ne = S.newsEdit; ne._px = (ne._px || 0) + (ne.image_credit ? 1 : 0);
      busy(true); toast("Подбираю фото…");
      api("photo", { text: (ne.title || "") + " " + (ne.summary || ""), category: ne.category, n: ne._px })
        .then(function (r) { ne.image = r.url; ne.image_credit = r.credit; toast("Фото подобрано. Нажмите «Сохранить»"); })
        .catch(function (er) { toast(er.message); })
        .then(function () { busy(false); render(); });
      return;
    }
    if (d.adm === "fill-photos") {
      busy(true); toast("Подбираю фото к новостям без фото…");
      api("fillphotos", {}).then(function (r) { toast("Подобрано фото: " + r.filled); return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (d.adm === "refresh") {
      var before = S.news.filter(function (x) { return !yes(x.published); }).length;
      loadAll().then(function () {
        var now = S.news.filter(function (x) { return !yes(x.published); }).length;
        toast(now > before ? "Новых черновиков: " + (now - before) : "Список обновлён, новых черновиков нет");
      });
      return;
    }
    if (d.adm === "collect") {
      busy(true); toast("Собираю новости… это может занять до минуты");
      api("collect").then(function (r) {
        toast("Добавлено черновиков: " + r.result.added + (r.result.errors.length ? ". Не открылись источники: " + r.result.errors.length : ""));
        S.newsFilter = "draft"; return loadAll();
      }).catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (d.admNews) {
      var q = d.admNews.split(":"), row = Number(q[0]), act = q[1];
      var n = S.news.find(function (x) { return x._row === row; });
      if (!n) return;
      if (act === "edit") { S.newsEdit = Object.assign({}, n); render(); window.scrollTo(0, 0); return; }
      if (act === "del") {
        if (!confirm("Удалить новость «" + String(n.title).slice(0, 60) + "»?")) return;
        busy(true);
        api("remove", { sheet: "news", row: row, id: n.id }).then(function () { toast("Удалено"); return loadAll(); }).catch(function (er) { toast(er.message); busy(false); });
        return;
      }
      var upd = Object.assign({}, n);
      if (act === "pub") upd.published = "да";
      if (act === "unpub") upd.published = "";
      if (act === "digest") upd.digest = yes(n.digest) ? "" : "да";
      if (act === "pin") upd.pinned = yes(n.pinned) ? "" : "да";
      busy(true);
      api("save", { sheet: "news", row: row, data: upd }).then(function () { Object.assign(n, upd); toast("Сохранено. На сайте — в течение минуты"); })
        .catch(function (er) { toast(er.message); }).then(function () { busy(false); render(); });
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!root.contains(t)) return;
    if (t.dataset.admLinksel !== undefined) {
      var c = t.form.elements.linkCustom;
      c.style.display = t.value === "__custom" ? "" : "none";
      if (t.value === "__custom") c.focus();
    }
    if (t.dataset.admAdupload) { adUpload(t); return; }
    if (t.dataset.newsUpload) {
      var nf = t.files && t.files[0];
      if (!nf) return;
      syncNewsForm(); busy(true); toast("Сжимаю и загружаю фото…");
      resize(nf, 1600, 1600)
        .then(function (b64) { return api("upload", { name: "news-" + Date.now() + ".jpg", mime: "image/jpeg", data: b64 }); })
        .then(function (r) { S.newsEdit.image = r.url; S.newsEdit.image_credit = ""; toast("Фото загружено. Нажмите «Сохранить»"); })
        .catch(function (er) { toast(er.message); })
        .then(function () { busy(false); render(); });
      return;
    }
    if (t.dataset.admUpload) {
      var file = t.files && t.files[0];
      if (!file) return;
      var field = t.dataset.admUpload;
      syncForm(); busy(true); toast("Сжимаю и загружаю фото…");
      var wide = field === "image";
      resize(file, wide ? 1920 : 1080, wide ? 1920 : 1350)
        .then(function (b64) { return api("upload", { name: (wide ? "slide-" : "slide-m-") + Date.now() + ".jpg", mime: "image/jpeg", data: b64 }); })
        .then(function (r) { S.slides[S.sel][field] = r.url; toast("Фото загружено. Нажмите «Сохранить»"); })
        .catch(function (er) { toast(er.message); })
        .then(function () { busy(false); render(); });
    }
  }

  function onSubmit(e) {
    var f = e.target;
    if (!root.contains(f) || !f.dataset.adm) return;
    e.preventDefault();
    if (S.busy) return;
    if (f.dataset.adm === "login") {
      busy(true);
      api("login", { password: f.elements.password.value }).then(function (r) { setToken(r.token); f.reset(); return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (f.dataset.adm === "save-slide") {
      syncForm();
      var s = S.slides[S.sel];
      if (s.link && !/^(#|https?:\/\/)/.test(s.link)) { toast("Ссылка должна начинаться с https://"); return; }
      if (s.start && s.end && s.end < s.start) { toast("Дата «по» раньше даты «с»"); return; }
      var data = Object.assign({}, s); delete data._row;
      busy(true);
      api("save", { sheet: "slides", row: s._row, data: data }).then(function (r) { s._row = r.row; s.id = r.id; toast("Сохранено. На сайте — в течение минуты"); return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
      return;
    }
    if (f.dataset.adm === "save-ad") { adSave(); return; }
    if (f.dataset.adm === "save-news") {
      var n = Object.assign({}, S.newsEdit);
      ["title", "summary", "body", "category", "district", "source", "link", "date", "lang"].forEach(function (k) { n[k] = f.elements[k].value.trim(); });
      if (n.link && !/^https?:\/\//.test(n.link)) { toast("Ссылка должна начинаться с https://"); return; }
      var row = n._row; delete n._row;
      busy(true);
      api("save", { sheet: "news", row: row, data: n }).then(function () { toast(row ? "Новость сохранена" : "Новость добавлена как черновик"); S.newsEdit = null; return loadAll(); })
        .catch(function (er) { toast(er.message); busy(false); });
    }
  }

  window.ImkonAdmin = {
    mount: function (el) {
      root = el;
      if (!root._admBound) {
        root.addEventListener("click", onClick);
        root.addEventListener("change", onChange);
        root.addEventListener("submit", onSubmit);
        root.addEventListener("input", function (e) {   // живой предпросмотр рекламного слайда
          var f = e.target.form;
          if (!f || f.dataset.adm !== "save-ad") return;
          syncAdForm();
          var pv = f.querySelector(".adm-adprev"), a = adList()[S.adSel];
          if (pv && a) pv.outerHTML = adPreview(a);
        });
        root._admBound = true;
      }
      render();
      if (tokenAlive()) loadAll();
    }
  };
})();
