/* ===========================================================
   Field Journal — app.js
   Hand-written vanilla JavaScript. No frameworks, no libraries.

   Week 1: installable shell, 3 views, offline service worker.
   Week 2: save text entries with IndexedDB (db.js) and list them.

   Camera (week 3) and geolocation (week 4) are added next.
   =========================================================== */

'use strict';

/* ---------- 1. Service worker registration ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js')
      .then(function (reg) { console.log('Service worker registered:', reg.scope); })
      .catch(function (err) { console.warn('Service worker failed:', err); });
  });
}

/* ---------- Small helpers ---------- */
// Escape user text before putting it into HTML (prevents broken markup).
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Turn a timestamp into a friendly date + time.
function formatDate(ts) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch (e) { return ''; }
}

/* ---------- 2. View templates ---------- */
var views = {
  // Home shows a container that is filled asynchronously from IndexedDB.
  home: function () {
    return (
      '<h2>My Journal</h2>' +
      '<div id="entries"><p class="muted-note">Loading entries…</p></div>'
    );
  },

  // New Entry is a working form that saves a text note.
  new: function () {
    return (
      '<h2>New Entry</h2>' +
      '<form id="entry-form" class="card">' +
        '<label class="field-label" for="note">Your note</label>' +
        '<textarea id="note" class="input" rows="5" maxlength="500" ' +
          'placeholder="What happened? Where are you?" required></textarea>' +
        '<p class="form-hint">📷 Photo and 📍 location are added in weeks 3–4.</p>' +
        '<button class="btn" type="submit">Save entry</button>' +
      '</form>'
    );
  },

  about: function () {
    return (
      '<h2>About</h2>' +
      '<div class="card">' +
        '<p class="lead">Field Journal is a Progressive Web App built with pure ' +
        'HTML, CSS and JavaScript — no frameworks or libraries.</p>' +
        '<p>It is installable, works offline, and uses native device features ' +
        '(camera and geolocation) to capture journal entries from the field.</p>' +
      '</div>' +
      '<div class="card">' +
        '<p class="lead">Native features used</p>' +
        '<ul class="feature-list">' +
          '<li><strong>Camera</strong> — attach a photo to each entry.</li>' +
          '<li><strong>Geolocation</strong> — record where the entry was made.</li>' +
        '</ul>' +
      '</div>'
    );
  }
};

/* ---------- 3. Home: load and render entries from IndexedDB ---------- */
function renderEntries() {
  var box = document.getElementById('entries');
  if (!box) return;

  window.JournalDB.getAllEntries().then(function (entries) {
    if (!entries.length) {
      box.innerHTML =
        '<div class="empty card">' +
          '<span class="big">📓</span>' +
          '<p>No entries yet.</p>' +
          '<a class="btn" href="#/new">Create your first entry</a>' +
        '</div>';
      return;
    }

    var html = '';
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      html +=
        '<article class="card entry">' +
          '<p class="entry-note">' + escapeHtml(e.note) + '</p>' +
          '<div class="entry-meta">' +
            '<span class="entry-date">' + escapeHtml(formatDate(e.createdAt)) + '</span>' +
            '<button class="link-danger" data-delete="' + e.id + '">Delete</button>' +
          '</div>' +
        '</article>';
    }
    box.innerHTML = html;

    // Wire up the delete buttons.
    var buttons = box.querySelectorAll('[data-delete]');
    for (var j = 0; j < buttons.length; j++) {
      buttons[j].addEventListener('click', function () {
        var id = Number(this.getAttribute('data-delete'));
        if (confirm('Delete this entry?')) {
          window.JournalDB.deleteEntry(id).then(renderEntries);
        }
      });
    }
  }).catch(function (err) {
    box.innerHTML = '<p class="muted-note">Could not load entries: ' + escapeHtml(err.message || err) + '</p>';
  });
}

/* ---------- 4. New Entry: handle the form submit ---------- */
function wireEntryForm() {
  var form = document.getElementById('entry-form');
  if (!form) return;

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var note = document.getElementById('note').value.trim();
    if (!note) return;

    window.JournalDB.addEntry({ note: note, createdAt: Date.now() })
      .then(function () {
        window.location.hash = '#/'; // go back to the list
      })
      .catch(function (err) {
        alert('Could not save: ' + (err.message || err));
      });
  });
}

/* ---------- 5. Router ---------- */
var routes = { '#/': 'home', '#/new': 'new', '#/about': 'about' };

function render() {
  var hash = window.location.hash || '#/';
  var name = routes[hash] || 'home';

  var viewEl = document.getElementById('view');
  viewEl.innerHTML = views[name]();
  viewEl.focus();

  // Run per-view setup after the HTML is in the page.
  if (name === 'home') renderEntries();
  if (name === 'new') wireEntryForm();

  var tabs = document.querySelectorAll('.tab');
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === name);
  }
}

window.addEventListener('hashchange', render);
window.addEventListener('load', render);

/* ---------- 6. Online / offline indicator ---------- */
function updateConnection() {
  var banner = document.getElementById('connection-banner');
  banner.hidden = !!navigator.onLine;
}
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
window.addEventListener('load', updateConnection);
