/* ===========================================================
   Field Journal — app.js
   Hand-written vanilla JavaScript. No frameworks, no libraries.

   Week 1: installable shell, 3 views, offline service worker.
   Week 2: save text entries with IndexedDB (db.js) and list them.
   Week 3: attach a photo from the device CAMERA (camera.js), with
           front/back camera switching.
   Week 4: tag entries with GEOLOCATION (geo.js).
   Week 5: install button and polish.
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
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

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
  home: function () {
    return (
      '<h2>My Journal</h2>' +
      '<div id="entries"><p class="muted-note">Loading entries…</p></div>'
    );
  },

  // New Entry: a note plus a photo captured from the camera.
  new: function () {
    return (
      '<h2>New Entry</h2>' +
      '<form id="entry-form" class="card">' +
        '<label class="field-label" for="note">Your note</label>' +
        '<textarea id="note" class="input" rows="4" maxlength="500" ' +
          'placeholder="What happened? Where are you?" required></textarea>' +

        '<div class="field-label">Photo</div>' +
        // Live camera preview (shown only while the camera is on)
        '<video id="cam" class="cam" playsinline hidden></video>' +
        // Captured / chosen photo preview
        '<img id="photo-preview" class="photo-preview" alt="Entry photo" hidden />' +
        // Buttons
        '<div class="cam-controls">' +
          '<button type="button" id="open-cam" class="btn-outline">📷 Open camera</button>' +
          '<button type="button" id="snap" class="btn-outline" hidden>Capture photo</button>' +
          '<button type="button" id="switch-cam" class="btn-outline" hidden>🔄 Switch camera</button>' +
          '<button type="button" id="retake" class="btn-outline" hidden>Retake</button>' +
        '</div>' +
        // Fallback file picker (used if the live camera is unavailable)
        '<input type="file" id="file-cam" accept="image/*" capture="environment" hidden />' +

        '<div class="field-label">Location</div>' +
        '<div class="loc-row">' +
          '<button type="button" id="add-loc" class="btn-outline">📍 Add my location</button>' +
          '<span id="loc-status" class="loc-status muted-note" aria-live="polite">No location added.</span>' +
        '</div>' +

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

/* ---------- 3. Home: load and render entries ---------- */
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
          // The photo is a data URL this app created, so it is safe to use as src.
          (e.photo ? '<img class="entry-photo" src="' + e.photo + '" alt="Entry photo" loading="lazy" />' : '') +
          '<p class="entry-note">' + escapeHtml(e.note) + '</p>' +
          (e.location ?
            '<p class="entry-loc">📍 <a href="' + window.Geo.mapLink(e.location) + '" ' +
            'target="_blank" rel="noopener">' + escapeHtml(window.Geo.format(e.location)) + '</a></p>' : '') +
          '<div class="entry-meta">' +
            '<span class="entry-date">' + escapeHtml(formatDate(e.createdAt)) + '</span>' +
            '<button class="link-danger" data-delete="' + e.id + '">Delete</button>' +
          '</div>' +
        '</article>';
    }
    box.innerHTML = html;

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

/* ---------- 4. New Entry: note + camera photo ---------- */
function wireEntryForm() {
  var form = document.getElementById('entry-form');
  if (!form) return;

  var video    = document.getElementById('cam');
  var preview  = document.getElementById('photo-preview');
  var openBtn  = document.getElementById('open-cam');
  var snapBtn  = document.getElementById('snap');
  var switchBtn= document.getElementById('switch-cam');
  var retakeBtn= document.getElementById('retake');
  var fileInput= document.getElementById('file-cam');
  var addLocBtn= document.getElementById('add-loc');
  var locStatus= document.getElementById('loc-status');

  var photo = null;   // the captured/chosen photo as a data URL
  var geoLoc = null;  // the captured location { lat, lng, accuracy }

  // Mirror the preview for the front ('user') camera, like a selfie view.
  function applyMirror() {
    if (window.Camera.getFacing() === 'user') video.classList.add('mirror');
    else video.classList.remove('mirror');
  }

  function showCaptured(dataUrl) {
    photo = dataUrl;
    preview.src = dataUrl;
    preview.hidden = false;
    video.hidden = true;
    openBtn.hidden = true;
    snapBtn.hidden = true;
    switchBtn.hidden = true;
    retakeBtn.hidden = false;
  }

  function resetPhotoUI() {
    photo = null;
    preview.hidden = true;
    preview.removeAttribute('src');
    video.hidden = true;
    snapBtn.hidden = true;
    switchBtn.hidden = true;
    retakeBtn.hidden = true;
    openBtn.hidden = false;
    window.Camera.stop();
  }

  // Open camera (or fall back to the file picker).
  openBtn.addEventListener('click', function () {
    if (window.Camera.isSupported()) {
      window.Camera.start(video, 'environment').then(function () {
        video.hidden = false;
        openBtn.hidden = true;
        snapBtn.hidden = false;
        switchBtn.hidden = false;
        applyMirror();
      }).catch(function () {
        // Permission denied or no camera: use the file picker instead.
        fileInput.click();
      });
    } else {
      fileInput.click();
    }
  });

  // Switch between the back and front cameras.
  switchBtn.addEventListener('click', function () {
    switchBtn.disabled = true;
    window.Camera.switchCamera(video)
      .then(applyMirror)
      .catch(function () {
        // Only one camera available: keep the current one and apply its mirror state.
        applyMirror();
      })
      .then(function () { switchBtn.disabled = false; });
  });

  // Capture a frame from the live camera.
  snapBtn.addEventListener('click', function () {
    var dataUrl = window.Camera.capture(video);
    window.Camera.stop();
    showCaptured(dataUrl);
  });

  // Start over.
  retakeBtn.addEventListener('click', resetPhotoUI);

  // Fallback: a photo chosen from the file picker.
  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { showCaptured(reader.result); };
    reader.readAsDataURL(file);
  });

  // Capture the current location (geolocation).
  addLocBtn.addEventListener('click', function () {
    locStatus.textContent = 'Getting location…';
    window.Geo.getCurrent().then(function (loc) {
      geoLoc = loc;
      locStatus.textContent = '📍 ' + window.Geo.format(loc) +
        ' (±' + Math.round(loc.accuracy) + ' m)';
    }).catch(function (err) {
      geoLoc = null;
      locStatus.textContent = 'Could not get location: ' + (err.message || 'permission denied');
    });
  });

  // Save the entry.
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var note = document.getElementById('note').value.trim();
    if (!note) return;

    window.Camera.stop();
    window.JournalDB.addEntry({ note: note, photo: photo, location: geoLoc, createdAt: Date.now() })
      .then(function () { window.location.hash = '#/'; })
      .catch(function (err) { alert('Could not save: ' + (err.message || err)); });
  });
}

/* ---------- 5. Router ---------- */
var routes = { '#/': 'home', '#/new': 'new', '#/about': 'about' };

function render() {
  // Always release the camera when leaving a view.
  if (window.Camera) window.Camera.stop();

  var hash = window.location.hash || '#/';
  var name = routes[hash] || 'home';

  var viewEl = document.getElementById('view');
  viewEl.innerHTML = views[name]();
  viewEl.focus();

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

/* ---------- 7. "Install app" button ---------- */
// The browser fires 'beforeinstallprompt' when the PWA can be installed.
// We capture it and show our own Install button in the header.
var deferredInstall = null;
window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault();          // stop the default mini-infobar
  deferredInstall = event;
  var btn = document.getElementById('install-btn');
  if (btn) btn.hidden = false;
});

window.addEventListener('load', function () {
  var btn = document.getElementById('install-btn');
  if (!btn) return;
  btn.addEventListener('click', function () {
    if (!deferredInstall) return;
    deferredInstall.prompt();      // show the real install dialog
    deferredInstall.userChoice.then(function () {
      deferredInstall = null;
      btn.hidden = true;
    });
  });
});

// Once installed, hide the button.
window.addEventListener('appinstalled', function () {
  var btn = document.getElementById('install-btn');
  if (btn) btn.hidden = true;
});
