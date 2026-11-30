/* ===========================================================
   Field Journal — db.js
   A small hand-written wrapper around IndexedDB.

   IndexedDB is a database built into the browser. It lets us
   store journal entries ON THE DEVICE, so they are kept even
   after the app is closed and are fully available offline.

   Week 2: store text notes. Later weeks will add a photo and
   a location to each entry (the same store, extra fields).
   =========================================================== */

'use strict';

var DB_NAME = 'field-journal';
var DB_VERSION = 1;
var STORE = 'entries';

// Open (or create) the database. Returns a Promise that resolves
// with the database connection.
function openDB() {
  return new Promise(function (resolve, reject) {
    var request = indexedDB.open(DB_NAME, DB_VERSION);

    // Runs only when the database is first created or its version
    // changes. This is where we define the structure (the "store").
    request.onupgradeneeded = function (event) {
      var db = event.target.result;
      if (!db.objectStoreNames.contains(STORE)) {
        // Each entry gets an auto-incrementing numeric id.
        var store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        // An index on the date lets us sort newest-first later.
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = function (event) { resolve(event.target.result); };
    request.onerror = function (event) { reject(event.target.error); };
  });
}

// Helper: run a transaction on the entries store.
function withStore(mode, callback) {
  return openDB().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, mode);
      var store = tx.objectStore(STORE);
      var result = callback(store);
      tx.oncomplete = function () { resolve(result && result.value !== undefined ? result.value : result); };
      tx.onerror = function () { reject(tx.error); };
    });
  });
}

// Add a new entry. `entry` is a plain object, e.g. { note, createdAt }.
function addEntry(entry) {
  return withStore('readwrite', function (store) {
    var req = store.add(entry);
    var box = {};
    req.onsuccess = function () { box.value = req.result; }; // the new id
    return box;
  });
}

// Get every entry, sorted newest-first.
function getAllEntries() {
  return withStore('readonly', function (store) {
    var box = { value: [] };
    var req = store.getAll();
    req.onsuccess = function () {
      var list = req.result || [];
      list.sort(function (a, b) { return b.createdAt - a.createdAt; });
      box.value = list;
    };
    return box;
  });
}

// Delete one entry by its id.
function deleteEntry(id) {
  return withStore('readwrite', function (store) {
    store.delete(id);
    return { value: true };
  });
}

// Expose the functions on a single global object so app.js can use them.
window.JournalDB = {
  addEntry: addEntry,
  getAllEntries: getAllEntries,
  deleteEntry: deleteEntry
};
