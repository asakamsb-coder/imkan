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
  news:      ['id', 'date', 'category', 'title', 'summary', 'body', 'image', 'link', 'published'],
  offers:    ['id', 'bank', 'color', 'type', 'rate', 'term_max', 'amount_max', 'features', 'link', 'published'],
  questions: ['id', 'date', 'author', 'topic', 'question', 'answer', 'answered_by', 'published'],
  clinics:   ['id', 'district', 'type', 'name', 'address', 'phone', 'hours', 'map', 'published'],
  places:    ['id', 'category', 'featured', 'name', 'kind', 'address', 'hours', 'price', 'tags', 'phone', 'map', 'photo', 'published'],
  events:    ['id', 'date', 'title', 'place', 'time', 'price', 'published']
};

// Листы для входящих данных с сайта (их сайт НЕ читает).
var INBOX = {
  application: { sheet: 'inbox_applications', cols: ['sent_at', 'name', 'phone', 'district', 'topic', 'message', 'consent'] },
  question:    { sheet: 'inbox_questions',    cols: ['sent_at', 'name', 'topic', 'question'] },
  place:       { sheet: 'inbox_places',       cols: ['sent_at', 'name', 'category', 'kind', 'address', 'hours', 'phone', 'contact'] }
};

function doGet(e) {
  var name = (e && e.parameter && e.parameter.sheet) || '';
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

/** Выполните один раз: создаёт все листы с заголовками и примерами. */
function setup() {
  Object.keys(PUBLIC_SHEETS).forEach(function (name) { sheet_(name, PUBLIC_SHEETS[name]); });
  Object.keys(INBOX).forEach(function (k) { sheet_(INBOX[k].sheet, INBOX[k].cols); });

  var news = SpreadsheetApp.getActive().getSheetByName('news');
  if (news.getLastRow() === 1) {
    news.appendRow(['n1', new Date(), 'Платформа', 'Запуск платформы Imkon',
      'Новости, обучение, здоровье, кредиты и отдых — в одном месте.',
      'Это пример новости. Замените её своей.', '', '', 'да']);
  }
}

/** Сбросить кэш вручную (если правки в таблице не появились на сайте). */
function clearCache() {
  CacheService.getScriptCache().removeAll(Object.keys(PUBLIC_SHEETS).map(function (n) { return 'sheet:' + n; }));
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
