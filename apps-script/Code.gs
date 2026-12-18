/**
 * Imkon — мини-сервер на Google Apps Script.
 * Отдаёт сайту данные из Google Таблицы и принимает заявки.
 *
 * Как установить: см. README.md, раздел «Google Таблица и Apps Script».
 * 1) Создайте Google Таблицу → Расширения → Apps Script → вставьте этот код.
 * 2) Выполните функцию setup() один раз — она создаст листы с нужными колонками.
 * 3) Развернуть → Новое развёртывание → Веб-приложение,
 *    «Запуск от имени»: я, «Доступ»: все. Скопируйте адрес в config.js (API_URL).
 */

// Листы, которые сайт может читать (всё остальное — закрыто).
var PUBLIC_SHEETS = {
  news:      ['id', 'date', 'category', 'district', 'title', 'summary', 'body', 'source', 'link', 'image', 'pinned', 'digest', 'published', 'lang', 'image_credit'],
  offers:    ['id', 'bank', 'color', 'type', 'rate', 'term_max', 'amount_max', 'features', 'link', 'published'],
  // Кредиты 9 госбанков. bank: nbu, agro, sqb, asaka, xalq, brb, mkb, aloqa, turon; seg: person/business;
  // cat: lgota (льготный) / gov (госпрограмма) / comm (коммерческий); goal: mortgage, auto, micro, edu, biz, agro, green, consumer, export, housing;
  // amount — в сумах, term — в месяцах; status: active / paused; kk: «да» — программа для Каракалпакстана
  // Реклама по блокам сайта: block — home, news, health, learn, credits, leisure, info; до 4 слайдов на блок.
  // title/text/button — узбекский (главный), *_ru — русский. published «да» — слайд включён.
  ads:       ['id', 'block', 'order', 'advertiser', 'title', 'text', 'button', 'title_ru', 'text_ru', 'button_ru', 'image', 'image_mobile', 'color', 'link', 'start', 'end', 'published'],
  loans:     ['id', 'bank', 'seg', 'cat', 'goal', 'kind', 'name', 'rate', 'rate_to', 'rate_text', 'amount', 'amount_text', 'term', 'tags', 'kk', 'status', 'link', 'published'],
  questions: ['id', 'date', 'author', 'topic', 'question', 'answer', 'answered_by', 'published'],
  clinics:   ['id', 'district', 'type', 'kind', 'name', 'address', 'phone', 'hours', 'map', 'lat', 'lng', 'published'],
  places:    ['id', 'category', 'featured', 'name', 'kind', 'address', 'hours', 'price', 'tags', 'phone', 'map', 'photo', 'published'],
  events:    ['id', 'date', 'title', 'place', 'time', 'price', 'published'],
  // Слайдер на главной: 5 главных тем. image — ссылка на фото 1920×1080, image_mobile — 1080×1350 (необязательно)
  slides:    ['id', 'order', 'tag', 'title', 'text', 'title_qq', 'text_qq', 'title_uz', 'text_uz', 'image', 'image_mobile', 'link', 'button', 'start', 'end', 'published']
};

// Листы для входящих данных с сайта (их сайт НЕ читает).
var INBOX = {
  application: { sheet: 'inbox_applications', cols: ['sent_at', 'name', 'phone', 'district', 'topic', 'message', 'consent'] },
  question:    { sheet: 'inbox_questions',    cols: ['sent_at', 'name', 'topic', 'question'] },
  place:       { sheet: 'inbox_places',       cols: ['sent_at', 'name', 'category', 'kind', 'address', 'hours', 'phone', 'contact'] }
};

function doGet(e) {
  var name = (e && e.parameter && e.parameter.sheet) || '';
  if (name === 'rates') return json_(rates_());
  if (name === 'rateshist') return json_(rateHist_(e.parameter.period));
  if (!PUBLIC_SHEETS[name]) return json_({ error: 'unknown sheet' });

  var cache = CacheService.getScriptCache();
  var hit = cache.get('sheet:' + name);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) return json_([]);
  var values = sh.getDataRange().getValues();
  var head = values.shift().map(String);
  var tz = Session.getScriptTimeZone();
  var rows = values
    .filter(function (r) { return r.join('').trim() !== ''; })
    .map(function (r) {
      var o = {};
      head.forEach(function (h, i) {
        var v = r[i];
        if (v instanceof Date) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
        o[h] = v;
      });
      return o;
    })
    // На сайт попадают только строки, где в колонке published стоит «да».
    .filter(function (o) { return String(o.published).toLowerCase() === 'да' || o.published === true; })
    .map(function (o) { delete o.published; return o; });

  var text = JSON.stringify(rows);
  cache.put('sheet:' + name, text, 300); // кэш 5 минут
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.action) return json_(admin_(data));
    var cfg = INBOX[data.type];
    if (!cfg) return json_({ ok: false, error: 'unknown type' });

    // Простая защита от спама: не больше 30 сообщений в минуту на весь сайт.
    var cache = CacheService.getScriptCache();
    var n = Number(cache.get('rate') || 0);
    if (n > 30) return json_({ ok: false, error: 'rate limit' });
    cache.put('rate', String(n + 1), 60);

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    var sh = sheet_(cfg.sheet, cfg.cols);
    sh.appendRow(cfg.cols.map(function (c) {
      var v = String(data[c] == null ? '' : data[c]).slice(0, 1000);
      return /^[=+\-@]/.test(v) ? "'" + v : v; // защита от формул в ячейках
    }));
    lock.releaseLock();
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** Создаёт недостающие листы с заголовками. Можно запускать повторно — существующие данные не трогает. */
function setup() {
  Object.keys(PUBLIC_SHEETS).forEach(function (name) { ensureCols_(sheet_(name, PUBLIC_SHEETS[name]), PUBLIC_SHEETS[name]); });
  Object.keys(INBOX).forEach(function (k) { sheet_(INBOX[k].sheet, INBOX[k].cols); });
  var sl = SpreadsheetApp.getActive().getSheetByName('slides');
  if (sl) {
    var sh = ensureCols_(sl, PUBLIC_SHEETS.slides);
    if (sl.getLastRow() === 1) {
      [{ order: 1, tag: 'Льготы', title: 'Пенсии и пособия в 2027 году повысят не ниже инфляции', text: 'Что известно о повышении выплат.', link: '#news/n20261210-pens', button: 'Читать' },
       { order: 2, tag: 'Здоровье', title: 'Медикам — помощь с ипотекой, сельским врачам — 50 млн сумов', text: 'Меры поддержки медиков с 2027 года.', link: '#news/n20261209-med', button: 'Читать' },
       { order: 3, tag: 'Важно', title: 'В Нукусе снег и мороз до −11°', text: 'Утеплите трубы, будьте осторожны на дорогах.', link: '#news/n20261210-snow', button: 'Подробнее' },
       { order: 4, tag: 'Экономика', title: 'Малый бизнес на три года освободят от проверок', text: 'Мораторий с 1 января 2027 года.', link: '#news/n20261209-check', button: 'Читать' },
       { order: 5, tag: 'Каракалпакстан', title: 'Под Нукусом создадут дата-парк на 600 гектаров', text: 'Проекты на $3 млрд и новые рабочие места.', link: '#news/n20261203-data', button: 'Читать' }
      ].forEach(function (r, i) {
        r.id = 's' + (i + 1); r.published = 'да';
        sl.appendRow(sh.map(function (k) { return r[k] == null ? '' : r[k]; }));
      });
    } else {
      // старые строки без id получают id
      var idc = sh.indexOf('id') + 1, n = sl.getLastRow() - 1;
      var ids = sl.getRange(2, idc, n, 1).getValues();
      sl.getRange(2, idc, n, 1).setValues(ids.map(function (r, i) { return [r[0] || 's' + Utilities.getUuid().slice(0, 6)]; }));
    }
  }
  var src = sheet_('sources', SOURCE_COLS);
  if (src.getLastRow() === 1) {
    // Сначала — новости о Каракалпакстане (фильтр по словам), затем полезные общие новости Узбекистана.
    STARTER_SOURCES.forEach(function (r) { src.appendRow(r); });
  }

}

/** Сбросить кэш вручную (если правки в таблице не появились на сайте). */
function clearCache() {
  CacheService.getScriptCache().removeAll(Object.keys(PUBLIC_SHEETS).map(function (n) { return 'sheet:' + n; }).concat(['rates', 'rh:week', 'rh:month', 'rh:year']));
}

/** Сбрасывать кэш при каждой правке таблицы — установите триггер «При изменении» на эту функцию. */
function onEdit() { clearCache(); }

function sheet_(name, cols) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#dcf0f1');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


/* =====================================================================
   ЕЖЕНЕДЕЛЬНЫЕ НОВОСТИ
   Лист «sources» — откуда собирать новости (RSS или Atom-ленты):
     name      — название источника (покажется на сайте как «Источник»)
     url       — адрес RSS-ленты
     category  — рубрика или «авто» (определится по словам в заголовке)
     district  — район или «Весь регион»
     keywords  — брать только новости, где есть эти слова (через запятую); пусто = все
     active    — «да», чтобы источник работал
   Раз в неделю collectNews() кладёт свежие новости в лист «news» как ЧЕРНОВИКИ
   (колонка published пустая). Вы проверяете их и ставите «да» — новость на сайте.
   ===================================================================== */

var SOURCE_COLS = ['name', 'url', 'category', 'district', 'keywords', 'active', 'photo'];
// photo = «да» — брать фото из источника. Включайте только если источник разрешил использовать свои фото.
var KENES = ['Жокаргы Кенес', 'https://joqargikenes.uz/ru/categories/news/', 'авто', 'Каракалпакстан', '', 'да', 'нет'];

// Адрес сайта — нужен, чтобы загрузить стартовые новости (importStarterNews).
var SITE_URL = 'https://imkan-six.vercel.app';

var KK_WORDS = 'Каракалпак, Нукус, Qoraqalpog, Nukus, Қорақалпоғ, Нукус, Мойнак, Муйнак, Кунград, Чимбай, Беруни, Турткуль, Ходжейли, Тахиаташ, Элликкала';
var STARTER_SOURCES = [
  // name, url, category, district, keywords, active
  ['Kun.uz',    'https://kun.uz/news/rss',         'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Газета.uz', 'https://www.gazeta.uz/ru/rss/',   'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Upl.uz',    'https://upl.uz/rss.xml',          'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Газета.uz', 'https://www.gazeta.uz/ru/rss/',   'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Kun.uz',    'https://kun.uz/news/rss',         'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Upl.uz',    'https://upl.uz/rss.xml',          'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['UzA',       'https://uza.uz/uz/rss',           'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Nuz.uz',    'https://nuz.uz/feed',             'авто', 'Весь Узбекистан',  'полезное',  'да']
];

// Слова для автоопределения рубрики (рус., узб., каракалп.).
var CATEGORY_WORDS = {
  'Здоровье':     ['здравоохран', 'больниц', 'поликлиник', 'врач', 'медик', 'медицин', 'вакцин', 'прививк', 'минздрав', 'лекарств', 'sog\'liq', 'shifokor', 'kasalxona', 'densawl'],
  'Льготы':       ['пособи', 'льгот', 'пенси', 'социальн выплат', 'малообеспеч', 'инвалидност', 'социальный реестр', 'материальн помощ', 'nafaqa', 'pensiya', 'imtiyoz'],
  'Махалля':      ['махалл', 'mahalla', 'хокимият', 'hokimlik', 'сход граждан'],
  'Экономика':    ['кредит', 'налог', 'предприним', 'малый бизнес', 'инвестиц', 'зарплат', 'ипотек', 'tadbirkor', 'soliq', 'kredit'],
  'Обучение':     ['школ', 'школьник', 'обучени', 'образовани', 'студент', 'абитуриент', 'университет', 'вуз', 'каникул', 'ta\'lim', 'maktab', 'talaba'],
  'Работа':       ['ваканс', 'трудоустр', 'занятост', 'безработ', 'рабочих мест', 'ярмарк вакан', 'bandlik', 'ish o\'rni'],
  'Коммунальные': ['газоснаб', 'подач газа', 'электроснаб', 'электроэнерги', 'водоснаб', 'питьев вод', 'отоплени', 'коммунальн', 'тариф', 'elektr', 'gaz ta\'minot'],
  'Безопасность': ['мошенни', 'киберпреступ', 'безопасност', 'пожар', 'гололед', 'угарн газ', 'firibgar', 'xavfsizlik'],
  'Транспорт':    ['автодорог', 'дорожн', 'транспорт', 'автобус', 'поезд', 'железн дорог', 'авиарейс', 'аэропорт', 'avtobus', 'poyezd'],
  'Культура':     ['музей', 'театр', 'фестивал', 'концерт', 'выставк', 'muzey', 'teatr', 'festival']
};

/** Собрать новости за последние 8 дней со всех активных источников в черновики. */
function collectNews() {
  var ss = SpreadsheetApp.getActive();
  var sl = SpreadsheetApp.getActive().getSheetByName('slides');
  if (sl && sl.getLastRow() === 1) {
    [[1, 'Льготы', 'Пенсии и пособия в 2027 году повысят не ниже инфляции', 'Что известно о повышении выплат.', '', '', '#news/n20261210-pens', 'Читать', 'да'],
     [2, 'Здоровье', 'Медикам — помощь с ипотекой, сельским врачам — 50 млн сумов', 'Меры поддержки медиков с 2027 года.', '', '', '#news/n20261209-med', 'Читать', 'да'],
     [3, 'Важно', 'В Нукусе снег и мороз до −11°', 'Утеплите трубы, будьте осторожны на дорогах.', '', '', '#news/n20261210-snow', 'Подробнее', 'да'],
     [4, 'Экономика', 'Малый бизнес на три года освободят от проверок', 'Мораторий с 1 января 2027 года.', '', '', '#news/n20261209-check', 'Читать', 'да'],
     [5, 'Каракалпакстан', 'Под Нукусом создадут дата-парк на 600 гектаров', 'Проекты на $3 млрд и новые рабочие места.', '', '', '#news/n20261203-data', 'Читать', 'да']
    ].forEach(function (r) { sl.appendRow(r); });
  }
  var src = sheet_('sources', SOURCE_COLS);
  ensureCols_(src, SOURCE_COLS);
  // официальный сайт Жокаргы Кенеса добавляется в источники автоматически
  var srcUrls = src.getLastRow() > 1 ? src.getRange(2, 2, src.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  if (!srcUrls.some(function (u) { return u.indexOf('joqargikenes.uz') >= 0; })) src.appendRow(KENES);
  var news = sheet_('news', PUBLIC_SHEETS.news);
  ensureCols_(news, PUBLIC_SHEETS.news);
  var head = news.getRange(1, 1, 1, news.getLastColumn()).getValues()[0].map(String);
  var linkCol = head.indexOf('link');
  var known = {};
  if (news.getLastRow() > 1 && linkCol >= 0) {
    news.getRange(2, linkCol + 1, news.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0]) known[String(r[0])] = true; });
  }
  var since = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  var added = 0, errors = [];

  src.getDataRange().getValues().slice(1).forEach(function (row) {
    var s = {}; SOURCE_COLS.forEach(function (c, i) { s[c] = row[i]; });
    if (String(s.active).toLowerCase() !== 'да' || !s.url) return;
    if (String(s.url).indexOf('joqargikenes.uz') >= 0) {
      try {
        readKenes_(String(s.url), String(s.photo).toLowerCase() === 'да', since).forEach(function (it) {
          if (known[it.link]) return;
          var rec = {
            id: 'jk' + it.post + '-' + it.lang, date: it.date, category: guessCategory_((it.ruText || it.title).toLowerCase()),
            district: s.district || 'Каракалпакстан', title: it.title.slice(0, 200), summary: it.summary.slice(0, 300), body: '',
            source: s.name, link: it.link, image: it.image || '', pinned: '', digest: '', published: '', lang: it.lang
          };
          if (!rec.image) addPhoto_(rec, it.ruText || it.title, 'jk' + it.post);   // одно фото на все три языка новости
          news.appendRow(head.map(function (h) { return rec[h] == null ? '' : rec[h]; }));
          known[it.link] = true; added++;
        });
      } catch (e) { errors.push(s.name + ': ' + e.message); }
      return;
    }
    var words = String(s.keywords || '').split(',').map(function (w) { return w.trim().toLowerCase(); }).filter(String);
    try {
      readFeed_(String(s.url)).forEach(function (it) {
        if (!it.link || known[it.link] || (it.date && it.date < since)) return;
        var text = (it.title + ' ' + it.summary).toLowerCase();
        var useful = words.length === 1 && words[0] === 'полезное';
        // «полезное» — берём только новости, которые относятся к одной из рубрик (здоровье, льготы, налоги…)
        if (useful && !scoreCategory_(text).score) return;
        if (!useful && words.length && !words.some(function (w) { return text.indexOf(w) >= 0; })) return;
        var cat = (!s.category || String(s.category).toLowerCase() === 'авто') ? guessCategory_(text) : String(s.category);
        var lang = detectLang_(it.title + ' ' + it.summary);
        if (lang === 'uz') { it.title = uzLatin_(it.title); it.summary = uzLatin_(it.summary); }
        var rec = {
          lang: lang, image_credit: '',
          id: 'a' + Utilities.getUuid().slice(0, 8), date: it.date || new Date(), category: cat,
          district: s.district || 'Весь регион', title: it.title.slice(0, 200),
          summary: it.summary.slice(0, 300), body: '', source: s.name, link: it.link,
          image: '', pinned: '', digest: '', published: '' // черновик
        };
        if (!rec.image) addPhoto_(rec, rec.title, rec.id);
        news.appendRow(head.map(function (h) { return rec[h] == null ? '' : rec[h]; }));
        known[it.link] = true; added++;
      });
    } catch (e) {
      errors.push(s.name + ': ' + e.message);
    }
  });

  clearCache();
  PropertiesService.getScriptProperties().setProperty('lastCollect', JSON.stringify({ at: new Date(), added: added, errors: errors }));
  return { added: added, errors: errors };
}

/** Понедельник: собрать новости и прислать владельцу таблицы письмо-напоминание. */
function weeklyNewsJob() {
  var res = collectNews();
  var ss = SpreadsheetApp.getActive();
  var body = 'Добрый день!\n\n' +
    'Собрано новых черновиков новостей: ' + res.added + '.\n' +
    'Откройте лист «news», проверьте новости и поставьте «да» в колонке published у тех, что публикуем.\n' +
    'Отметьте «да» в колонке digest у 3 главных новостей недели и в pinned — у срочных объявлений.\n\n' +
    (res.errors.length ? 'Не удалось прочитать источники:\n' + res.errors.join('\n') + '\n\n' : '') +
    'Таблица: ' + ss.getUrl();
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Imkon: новости недели ждут проверки (' + res.added + ')', body);
}

/** Выполните один раз: включает еженедельный сбор по понедельникам в 7:00. */
function setupWeeklyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'weeklyNewsJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklyNewsJob').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
}

/** Меню «Imkon» в таблице. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Imkon')
    .addItem('Собрать новости сейчас', 'collectNewsMenu_')
    .addItem('Загрузить стартовые новости с сайта', 'importStarterNews')
    .addItem('Подобрать фото к новостям', 'fillNewsPhotosMenu_')
    .addItem('Загрузить кредиты 9 госбанков с сайта', 'importLoansMenu_')
    .addItem('Ключ Pexels (фото к новостям)', 'setPexelsKey')
    .addItem('Обновить сайт (сбросить кэш)', 'clearCache')
    .addSeparator()
    .addItem('Задать пароль админ-панели', 'setAdminPassword')
    .addToUi();
}
function collectNewsMenu_() {
  var r = collectNews();
  SpreadsheetApp.getUi().alert('Добавлено черновиков: ' + r.added + (r.errors.length ? '\n\nОшибки:\n' + r.errors.join('\n') : ''));
}

function scoreCategory_(text) {
  var best = '', score = 0;
  Object.keys(CATEGORY_WORDS).forEach(function (c) {
    // «социальн выплат» = в тексте есть обе части слова
    var n = CATEGORY_WORDS[c].filter(function (w) { return w.split(' ').every(function (p) { return text.indexOf(p) >= 0; }); }).length;
    if (n > score) { score = n; best = c; }
  });
  return { cat: best, score: score };
}
function guessCategory_(text) {
  var r = scoreCategory_(text);
  return r.score ? r.cat : 'Махалля';
}

/**
 * Загружает в лист loans все кредиты 9 госбанков с сайта (data/loans.json) — после этого их можно править в таблице.
 * Внимание: лист loans перезаписывается полностью.
 */
function importLoans() {
  var list = JSON.parse(UrlFetchApp.fetch(SITE_URL + '/data/loans.json').getContentText());
  var cols = PUBLIC_SHEETS.loans;
  var sh = sheet_('loans', cols); ensureCols_(sh, cols);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var rows = list.map(function (it) { it.published = 'да'; return head.map(function (h) { return it[h] == null ? '' : it[h]; }); });
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows);
  clearCache();
  return rows.length;
}
function importLoansMenu_() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert('Лист loans будет заполнен заново кредитами с сайта. Продолжить?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  ui.alert('Загружено кредитов: ' + importLoans());
}

/** Выполните один раз после setup(): переносит в таблицу стартовые новости с сайта (уже проверенные, published = да). */
function importStarterNews() {
  var list = JSON.parse(UrlFetchApp.fetch(SITE_URL + '/data/news.json').getContentText());
  var news = sheet_('news', PUBLIC_SHEETS.news);
  var head = news.getRange(1, 1, 1, news.getLastColumn()).getValues()[0].map(String);
  var idCol = head.indexOf('id');
  var have = {};
  if (news.getLastRow() > 1) news.getRange(2, idCol + 1, news.getLastRow() - 1, 1).getValues().forEach(function (r) { have[r[0]] = true; });
  var n = 0;
  list.forEach(function (it) {
    if (have[it.id]) return;
    it.published = 'да';
    news.appendRow(head.map(function (h) { return it[h] == null ? '' : it[h]; }));
    n++;
  });
  clearCache();
  return n;
}

/** Читает RSS 2.0 или Atom. Возвращает [{title, link, summary, date}]. */
/**
 * Новости с сайта Жокаргы Кенеса (у сайта нет RSS — читаем страницы).
 * Каждая новость берётся на трёх языках: русский (/ru/), каракалпакский (/kk/) и узбекский (/uz/).
 */
function readKenes_(listUrl, withPhoto, since) {
  var base = 'https://joqargikenes.uz';
  var html = UrlFetchApp.fetch(listUrl, { muteHttpExceptions: true }).getContentText();
  var ids = [], m, re = /\/ru\/posts\/(\d+)\//g;
  while ((m = re.exec(html)) && ids.length < 12) if (ids.indexOf(m[1]) < 0) ids.push(m[1]);
  var langs = [['ru', 'ru'], ['kk', 'qq'], ['uz', 'uz']], reqs = [];
  ids.forEach(function (id) { langs.forEach(function (l) { reqs.push({ url: base + '/' + l[0] + '/posts/' + id + '/', muteHttpExceptions: true }); }); });
  var res = reqs.length ? UrlFetchApp.fetchAll(reqs) : [];
  var text = function (s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); };
  var out = [];
  ids.forEach(function (id, i) {
    var ruText = '';
    langs.forEach(function (l, k) {
      var r = res[i * 3 + k];
      if (!r || r.getResponseCode() !== 200) return;
      var page = r.getContentText();
      var h1 = page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      var title = text(h1 ? h1[1] : (page.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
      if (!title || title.length < 15) return;               // пропускаем короткие «Назначение» и пустые страницы
      var after = h1 ? page.slice(page.indexOf(h1[0])) : page;
      var dm = after.match(/(\d{2})\.(\d{2})\.(20\d{2})/);
      var date = dm ? new Date(+dm[3], +dm[2] - 1, +dm[1], 12) : new Date();
      if (date < since) return;
      var summary = '', pm, pre = /<p[^>]*>([\s\S]*?)<\/p>/gi;
      while (!summary && (pm = pre.exec(after))) { var t = text(pm[1]); if (t.length > 40) summary = t; }
      if (summary.length > 280) summary = summary.slice(0, 280).replace(/\s+\S*$/, '') + '…';
      var img = withPhoto ? (after.match(/\/media\/uploads\/[^"'\s)]+?\.(?:jpe?g|png|webp)/i) || [])[0] : '';
      if (l[1] === 'qq') { title = kaaLatin_(title); summary = kaaLatin_(summary); }
      if (l[1] === 'uz') { title = uzLatin_(title); summary = uzLatin_(summary); }
      if (l[1] === 'ru') ruText = title + ' ' + summary;
      out.push({ post: id, lang: l[1], title: title, summary: summary, date: date, link: base + '/' + l[0] + '/posts/' + id + '/', image: img ? base + img : '', ruText: ruText });
    });
  });
  return out;
}

/** Каракалпакский: кириллица → латиница (алфавит 2016 года). */
function kaaLatin_(t) {
  var map = { 'а':'a','ә':'á','б':'b','в':'v','г':'g','ғ':'ǵ','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y','к':'k','қ':'q','л':'l','м':'m','н':'n','ң':'ń','о':'o','ө':'ó','п':'p','р':'r','с':'s','т':'t','у':'u','ү':'ú','ў':'w','ф':'f','х':'x','ҳ':'h','ц':'c','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'ı','ь':'','э':'e','ю':'yu','я':'ya' };
  return String(t || '').replace(/[А-Яа-яЁёӘәҒғҚқҢңӨөҮүЎўҲҳ]/g, function (ch) {
    var low = ch.toLowerCase(), r = map[low];
    if (r == null) return ch;
    return ch === low ? r : r.charAt(0).toUpperCase() + r.slice(1);
  });
}
/** Узбекский: приводим «ş, ç, ğ, ö» к стандартной латинице (sh, ch, g‘, o‘). */
function uzLatin_(t) {
  return String(t || '').replace(/ş/g, 'sh').replace(/Ş/g, 'Sh').replace(/ç/g, 'ch').replace(/Ç/g, 'Ch')
    .replace(/ğ/g, 'g‘').replace(/Ğ/g, 'G‘').replace(/ö/g, 'o‘').replace(/Ö/g, 'O‘').replace(/[`'ʻ]/g, '‘');
}
/** Язык текста: ru, uz или qq (так же, как на сайте). */
function detectLang_(t) {
  t = String(t || '');
  if (/[áǵńóúıÁǴŃÓÚ]|[әөүңӘӨҮҢ]/.test(t)) return 'qq';
  var cyr = (t.match(/[а-яё]/gi) || []).length, lat = (t.match(/[a-z]/gi) || []).length;
  if (cyr >= lat) return /[ўқғҳЎҚҒҲ]/.test(t) ? 'uz' : 'ru';
  return 'uz';
}

/* ---------- Фото к новостям из бесплатного фотобанка Pexels ---------- */
// Ключ хранится только на сервере (Свойства скрипта → PEXELS_KEY). Меню: Imkon → Ключ Pexels.
var PHOTO_TOPICS = [
  [/погод|снег|мороз|жара|ob-havo|qor |sovuq|hawa/i, 'snow winter city'],
  [/врач|больниц|поликлин|здоров|медиц|лечен|вакцин|аптек|пациент|shifokor|kasalxona|tibbiy|shıpaker|emlew/i, 'doctor hospital'],
  [/школ|университ|вуз|студент|образован|учител|абитуриент|maktab|universitet|talaba|ta.lim|oqıw/i, 'students university classroom'],
  [/банк|кредит|доллар|курс валют|ипотек|налог|бюджет|инвест|пенси|bank|kredit|soliq|investitsiya|pensiya/i, 'bank money finance'],
  [/транспорт|дорог|автобус|поезд|авиа|рейс|аэропорт|avtobus|poyezd|aeroport/i, 'road transport bus'],
  [/хлоп|пшениц|урож|сельск|фермер|paxta|bug.doy|hosil|fermer/i, 'cotton field farming'],
  [/арал|водо|воды|эколог|климат|orol|ekolog|aral/i, 'desert lake water ecology'],
  [/работ|ваканс|занятост|зарплат|vakansiya|maosh|bandlik|jumıs/i, 'office workers job'],
  [/стартап|цифров|\bit\b|интернет|приложени|онлайн|raqamli|internet|startap|tech/i, 'laptop technology startup'],
  [/газ|электр|коммунал|тариф|энерг|gaz|elektr|energ/i, 'power lines energy'],
  [/спорт|футбол|чемпион|олимп|турнир|sport|futbol|turnir/i, 'sport stadium'],
  [/культур|музей|театр|фестивал|концерт|праздн|madaniyat|muzey|festival|bayram/i, 'museum art culture'],
  [/пожар|мчс|дтп|полиц|безопас|мошенн|xavfsiz|firibgar/i, 'police safety'],
  [/президент|мирзи|саммит|визит|переговор|посол|встреч|prezident|sammit|tashrif/i, 'conference meeting flags'],
  [/закон|постановлен|указ|министерств|хокимият|кенес|депутат|qonun|qaror|vazirlik|keńes/i, 'government building parliament']
];
var PHOTO_BY_CAT = { 'Здоровье': 'doctor hospital', 'Экономика': 'business finance', 'Махалля': 'neighborhood community', 'Обучение': 'students classroom',
  'Льготы': 'family support', 'Работа': 'office workers', 'Коммунальные': 'power lines energy', 'Безопасность': 'police safety', 'Транспорт': 'road transport', 'Культура': 'museum art' };
function photoQuery_(text, category) {
  for (var i = 0; i < PHOTO_TOPICS.length; i++) if (PHOTO_TOPICS[i][0].test(text)) return PHOTO_TOPICS[i][1];
  return PHOTO_BY_CAT[category] || 'uzbekistan city';
}
function seedOf_(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function pexelsPhoto_(query, seed) {
  var key = PropertiesService.getScriptProperties().getProperty('PEXELS_KEY');
  if (!key) return null;
  var cache = CacheService.getScriptCache(), ck = 'px:' + query, list = null, hit = cache.get(ck);
  if (hit) list = JSON.parse(hit);
  else {
    var r = UrlFetchApp.fetch('https://api.pexels.com/v1/search?per_page=30&orientation=landscape&query=' + encodeURIComponent(query),
      { headers: { Authorization: key }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    list = (JSON.parse(r.getContentText()).photos || []).map(function (p) { return { url: p.src.landscape, credit: p.photographer + ' / Pexels', link: p.url }; });
    cache.put(ck, JSON.stringify(list), 21600);
  }
  return list.length ? list[seed % list.length] : null;
}
function addPhoto_(rec, text, seedKey) {
  try {
    var p = pexelsPhoto_(photoQuery_(String(text || rec.title) + ' ' + (rec.summary || ''), rec.category), seedOf_(seedKey || rec.id || rec.title));
    if (p) { rec.image = p.url; rec.image_credit = p.credit; }
  } catch (e) {}
  return rec;
}
/** Подобрать фото всем новостям без фото (меню и кнопка в админке). */
function fillNewsPhotos() {
  var sh = sheet_('news', PUBLIC_SHEETS.news), head = ensureCols_(sh, PUBLIC_SHEETS.news);
  if (sh.getLastRow() < 2) return 0;
  var data = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues(), n = 0;
  var col = function (k) { return head.indexOf(k); };
  data.forEach(function (row, i) {
    if (String(row[col('image')]).trim()) return;
    var rec = { id: row[col('id')], title: row[col('title')], summary: row[col('summary')], category: row[col('category')] };
    var seed = String(rec.id).replace(/-(ru|qq|uz)$/, '');   // три языка одной новости — одно фото
    addPhoto_(rec, rec.title, seed);
    if (!rec.image) return;
    sh.getRange(i + 2, col('image') + 1).setValue(rec.image);
    sh.getRange(i + 2, col('image_credit') + 1).setValue(rec.image_credit);
    n++;
  });
  clearCache();
  return n;
}
function fillNewsPhotosMenu_() {
  if (!PropertiesService.getScriptProperties().getProperty('PEXELS_KEY')) { SpreadsheetApp.getUi().alert('Сначала задайте ключ: меню Imkon → Ключ Pexels.'); return; }
  SpreadsheetApp.getUi().alert('Подобрано фото: ' + fillNewsPhotos());
}
function setPexelsKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Ключ Pexels', 'Вставьте API-ключ с pexels.com/api (хранится только на сервере):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var key = r.getResponseText().trim();
  if (!key) return;
  var test = UrlFetchApp.fetch('https://api.pexels.com/v1/search?per_page=1&query=nature', { headers: { Authorization: key }, muteHttpExceptions: true });
  if (test.getResponseCode() !== 200) { ui.alert('Ключ не подошёл (ответ ' + test.getResponseCode() + '). Проверьте и попробуйте ещё раз.'); return; }
  PropertiesService.getScriptProperties().setProperty('PEXELS_KEY', key);
  ui.alert('Ключ сохранён. Теперь новые новости будут приходить с фото. Для старых: Imkon → Подобрать фото к новостям.');
}

function readFeed_(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() >= 400) throw new Error('HTTP ' + res.getResponseCode());
  var root = XmlService.parse(res.getContentText()).getRootElement();
  var out = [];
  var clean = function (s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); };
  var channel = root.getChild('channel');
  if (channel) { // RSS
    channel.getChildren('item').forEach(function (i) {
      var d = new Date(i.getChildText('pubDate') || '');
      out.push({ title: clean(i.getChildText('title')), link: clean(i.getChildText('link')), summary: clean(i.getChildText('description')).slice(0, 300), date: isNaN(d) ? null : d });
    });
  } else { // Atom
    var ns = root.getNamespace();
    root.getChildren('entry', ns).forEach(function (e) {
      var l = e.getChild('link', ns);
      var d = new Date(e.getChildText('updated', ns) || e.getChildText('published', ns) || '');
      out.push({ title: clean(e.getChildText('title', ns)), link: l ? l.getAttribute('href').getValue() : '', summary: clean(e.getChildText('summary', ns)).slice(0, 300), date: isNaN(d) ? null : d });
    });
  }
  return out;
}


/* Курсы валют Центрального банка (cbu.uz), кэш на 1 час. */
// История курсов ЦБ для мини-графиков: 7 дней, месяц или год (кэш 6 часов)
function rateHist_(period) {
  period = { week: 'week', month: 'month', year: 'year' }[period] || 'week';
  var cache = CacheService.getScriptCache(), key = 'rh:' + period;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var steps = { week: [7, 1], month: [10, 3], year: [12, 30] }[period];
  var tz = 'Asia/Tashkent', urls = [];
  for (var i = steps[0]; i >= 1; i--) {
    var d = new Date(Date.now() - i * steps[1] * 86400000);
    urls.push({ url: 'https://cbu.uz/ru/arkhiv-kursov-valyut/json/all/' + Utilities.formatDate(d, tz, 'yyyy-MM-dd') + '/', muteHttpExceptions: true });
  }
  var out = { USD: [], EUR: [], RUB: [], CNY: [] };
  try {
    UrlFetchApp.fetchAll(urls).forEach(function (r) {
      if (r.getResponseCode() !== 200) return;
      var list = JSON.parse(r.getContentText());
      list.forEach(function (x) { if (out[x.Ccy]) out[x.Ccy].push(Number(x.Rate)); });
    });
  } catch (err) { return {}; }
  if (out.USD.length) cache.put(key, JSON.stringify(out), 21600);
  return out;
}

function rates_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('rates');
  if (hit) return JSON.parse(hit);
  try {
    var all = JSON.parse(UrlFetchApp.fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/').getContentText());
    var want = { USD: 1, EUR: 1, RUB: 1, CNY: 1, KZT: 1 };
    var out = all.filter(function (x) { return want[x.Ccy]; })
      .map(function (x) { return { Ccy: x.Ccy, Rate: x.Rate, Diff: x.Diff, Date: x.Date }; });
    cache.put('rates', JSON.stringify(out), 3600);
    return out;
  } catch (err) {
    return [];
  }
}


/* =====================================================================
   АДМИН-ПАНЕЛЬ (страница сайта #admin)
   Пароль задаётся в таблице: меню Imkon → «Задать пароль админ-панели».
   Пароль и секретный ключ хранятся в свойствах скрипта, а не на сайте.
   ===================================================================== */

var ADMIN_EDITABLE = { slides: 1, news: 1, ads: 1 };                       // можно менять
var ADMIN_READABLE = { slides: 1, news: 1, ads: 1, inbox_applications: 1, inbox_questions: 1, inbox_places: 1 };
var TOKEN_HOURS = 12;

function setAdminPassword() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Пароль админ-панели', 'Введите новый пароль (не короче 10 символов):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var p = r.getResponseText().trim();
  if (p.length < 10) { ui.alert('Пароль слишком короткий: нужно не меньше 10 символов.'); return; }
  var props = PropertiesService.getScriptProperties();
  props.setProperty('ADMIN_PASSWORD_HASH', hash_(p));
  props.setProperty('ADMIN_SECRET', Utilities.getUuid() + Utilities.getUuid()); // старые входы становятся недействительными
  ui.alert('Пароль сохранён. Вход: адрес_сайта/#admin');
}

function admin_(d) {
  var props = PropertiesService.getScriptProperties();
  if (d.action === 'login') {
    var cache = CacheService.getScriptCache();
    var fails = Number(cache.get('adminFail') || 0);
    if (fails >= 5) return { ok: false, error: 'locked' };
    var h = props.getProperty('ADMIN_PASSWORD_HASH');
    if (!h) return { ok: false, error: 'no_password' };
    Utilities.sleep(400); // замедляет подбор пароля
    if (hash_(String(d.password || '')) !== h) {
      cache.put('adminFail', String(fails + 1), 900);
      return { ok: false, error: 'wrong', left: Math.max(0, 4 - fails) };
    }
    cache.remove('adminFail');
    var exp = Date.now() + TOKEN_HOURS * 3600 * 1000;
    return { ok: true, token: exp + '.' + sign_(String(exp)) };
  }

  if (!checkToken_(d.token)) return { ok: false, error: 'auth' };

  switch (d.action) {
    case 'list': {
      if (!ADMIN_READABLE[d.sheet]) return { ok: false, error: 'sheet' };
      var sh = SpreadsheetApp.getActive().getSheetByName(d.sheet);
      if (!sh || sh.getLastRow() < 2) return { ok: true, rows: [] };
      if (PUBLIC_SHEETS[d.sheet]) ensureCols_(sh, PUBLIC_SHEETS[d.sheet]);
      var values = sh.getDataRange().getValues();
      var head = values.shift().map(String);
      var tz = Session.getScriptTimeZone();
      return { ok: true, rows: values.map(function (r, i) {
        var o = { _row: i + 2 };
        head.forEach(function (k, j) { var v = r[j]; o[k] = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v; });
        return o;
      }) };
    }
    case 'save': {
      if (!ADMIN_EDITABLE[d.sheet]) return { ok: false, error: 'sheet' };
      var lock = LockService.getScriptLock(); lock.waitLock(10000);
      try {
        var sh2 = sheet_(d.sheet, PUBLIC_SHEETS[d.sheet]);
        var head2 = ensureCols_(sh2, PUBLIC_SHEETS[d.sheet]);
        var rec = d.data || {};
        if (!rec.id) rec.id = ({ news: 'n', ads: 'a' }[d.sheet] || 's') + Utilities.getUuid().slice(0, 8);
        var row = head2.map(function (k) {
          var v = rec[k] == null ? '' : String(rec[k]).slice(0, 3000);
          return /^[=+\-@]/.test(v) ? "'" + v : v;
        });
        var rn = Number(d.row);
        if (rn >= 2 && rn <= sh2.getLastRow()) sh2.getRange(rn, 1, 1, row.length).setValues([row]);
        else { sh2.appendRow(row); rn = sh2.getLastRow(); }
        clearCache();
        return { ok: true, row: rn, id: rec.id };
      } finally { lock.releaseLock(); }
    }
    case 'remove': {
      if (!ADMIN_EDITABLE[d.sheet]) return { ok: false, error: 'sheet' };
      var sh3 = SpreadsheetApp.getActive().getSheetByName(d.sheet);
      var rn3 = Number(d.row);
      if (!sh3 || rn3 < 2 || rn3 > sh3.getLastRow()) return { ok: false, error: 'row' };
      // защита от удаления не той строки: id должен совпадать
      var head3 = sh3.getRange(1, 1, 1, sh3.getLastColumn()).getValues()[0].map(String);
      var idCol = head3.indexOf('id');
      if (idCol >= 0 && d.id && String(sh3.getRange(rn3, idCol + 1).getValue()) !== String(d.id)) return { ok: false, error: 'changed' };
      sh3.deleteRow(rn3);
      clearCache();
      return { ok: true };
    }
    case 'upload': {
      var mime = String(d.mime || '');
      if (!/^image\/(jpeg|png|webp)$/.test(mime)) return { ok: false, error: 'type' };
      var bytes = Utilities.base64Decode(String(d.data || ''));
      if (bytes.length > 6 * 1024 * 1024) return { ok: false, error: 'size' };
      var folder = folder_('Imkon — фото сайта');
      var file = folder.createFile(Utilities.newBlob(bytes, mime, String(d.name || 'photo').replace(/[^\w.\-]/g, '_')));
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return { ok: true, url: 'https://lh3.googleusercontent.com/d/' + file.getId() };
    }
    case 'collect':
      return { ok: true, result: collectNews() };
    case 'photo': {   // подобрать фото из Pexels для формы новости; n — номер варианта
      var q = photoQuery_(String(d.text || ''), String(d.category || ''));
      var p = pexelsPhoto_(q, seedOf_(String(d.text || '')) + Number(d.n || 0));
      if (!PropertiesService.getScriptProperties().getProperty('PEXELS_KEY')) return { ok: false, error: 'Ключ Pexels не задан: в таблице меню Imkon → Ключ Pexels' };
      return p ? { ok: true, url: p.url, credit: p.credit } : { ok: false, error: 'Фото не найдено' };
    }
    case 'fillphotos':
      if (!PropertiesService.getScriptProperties().getProperty('PEXELS_KEY')) return { ok: false, error: 'Ключ Pexels не задан: в таблице меню Imkon → Ключ Pexels' };
      return { ok: true, filled: fillNewsPhotos() };
    default:
      return { ok: false, error: 'action' };
  }
}

function hash_(s) {
  var salt = PropertiesService.getScriptProperties().getProperty('ADMIN_SALT');
  if (!salt) { salt = Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('ADMIN_SALT', salt); }
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + s, Utilities.Charset.UTF_8));
}
function sign_(s) {
  var secret = PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET') || '';
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret));
}
function checkToken_(t) {
  if (!t || !PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET')) return false;
  var p = String(t).split('.');
  return p.length === 2 && Number(p[0]) > Date.now() && sign_(p[0]) === p[1];
}
function ensureCols_(sh, cols) {
  var head = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  while (head.length && !head[head.length - 1]) head.pop();   // убрать пустые хвостовые колонки
  cols.forEach(function (c) {
    if (head.indexOf(c) < 0) {
      head.push(c);
      sh.getRange(1, head.length).setValue(c).setFontWeight('bold').setBackground('#dcf0f1');
    }
  });
  return head;
}
function folder_(name) {
  var it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

/** Выполните один раз из редактора, чтобы разрешить скрипту сохранять фото в Google Диск. */
function authorizeDrive() {
  var f = folder_('Imkon — фото сайта');   // создаёт папку для фото — Google спросит право на запись в Диск
  Logger.log('Папка для фото готова: ' + f.getUrl());
}
