/* ===========================================================
   Field Journal — camera.js
   Hand-written access to the device CAMERA (a native feature).

   It uses the MediaDevices API (navigator.mediaDevices.getUserMedia)
   to show a live camera preview, then grabs a single frame onto a
   <canvas> and returns it as a compressed JPEG data URL that we can
   store in IndexedDB with the entry.

   Purpose in the app: attach a photo to a journal entry.

   If the live camera is not available (older browser, or permission
   denied), app.js falls back to a normal file picker with capture,
   which still uses the camera on phones.
   =========================================================== */

'use strict';

var Camera = (function () {
  var activeStream = null;

  // Is the live-camera API available in this browser?
  function isSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  // Start the camera and show the preview inside the given <video>.
  // Returns a Promise that resolves once the preview is playing.
  function start(videoEl) {
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' }, // prefer the back camera
      audio: false
    }).then(function (stream) {
      activeStream = stream;
      videoEl.srcObject = stream;
      return videoEl.play();
    });
  }

  // Capture the current frame as a compressed JPEG data URL.
  function capture(videoEl) {
    var w = videoEl.videoWidth || 640;
    var h = videoEl.videoHeight || 480;

    // Scale down large frames so stored photos stay small.
    var maxW = 1024;
    if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }

    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(videoEl, 0, 0, w, h);

    // 0.8 quality keeps the file small while still looking good.
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  // Turn the camera off and release the hardware.
  function stop() {
    if (activeStream) {
      activeStream.getTracks().forEach(function (track) { track.stop(); });
      activeStream = null;
    }
  }

  return { isSupported: isSupported, start: start, capture: capture, stop: stop };
})();

window.Camera = Camera;
