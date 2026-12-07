/* ===========================================================
   Field Journal — geo.js
   Hand-written access to GEOLOCATION (a native device feature).

   It uses the browser's Geolocation API
   (navigator.geolocation.getCurrentPosition) to read the device's
   current latitude and longitude.

   Purpose in the app: tag each journal entry with the place it was
   written, so entries are tied to where they happened.
   =========================================================== */

'use strict';

var Geo = (function () {

  // Is the Geolocation API available in this browser?
  function isSupported() {
    return 'geolocation' in navigator;
  }

  // Get the current position. Returns a Promise that resolves with
  // a small plain object { lat, lng, accuracy } we can store.
  function getCurrent() {
    return new Promise(function (resolve, reject) {
      if (!isSupported()) {
        reject(new Error('Geolocation is not supported on this device.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy // in metres
          });
        },
        function (err) { reject(err); },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  // Format a stored location as a short, readable string.
  function format(loc) {
    if (!loc) return '';
    return loc.lat.toFixed(5) + ', ' + loc.lng.toFixed(5);
  }

  // Build a link to an online map for the location (used when online).
  function mapLink(loc) {
    if (!loc) return '#';
    return 'https://www.openstreetmap.org/?mlat=' + loc.lat +
           '&mlon=' + loc.lng + '#map=16/' + loc.lat + '/' + loc.lng;
  }

  return {
    isSupported: isSupported,
    getCurrent: getCurrent,
    format: format,
    mapLink: mapLink
  };
})();

window.Geo = Geo;
