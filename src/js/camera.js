/* ===========================================================
   Field Journal — camera.js
   Hand-written access to the device CAMERA (a native feature).

   It uses the MediaDevices API (navigator.mediaDevices.getUserMedia)
   to show a live camera preview, then grabs a single frame onto a
   <canvas> and returns it as a compressed JPEG data URL that we can
   store in IndexedDB with the entry.

   It can use either the back camera ('environment') or the front
   camera ('user'), and switch between them while the preview is on.

   Purpose in the app: attach a photo to a journal entry.

   If the live camera is not available (older browser, or permission
   denied), app.js falls back to a normal file picker with capture,
   which still uses the camera on phones.
   =========================================================== */

'use strict';

var Camera = (function () {
  var activeStream = null;
  var facing = 'environment'; // 'environment' = back camera, 'user' = front

  // Is the live-camera API available in this browser?
  function isSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  // Internal: open a stream for the current facing mode and show it.
  function openStream(videoEl) {
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing },
      audio: false
    }).then(function (stream) {
      activeStream = stream;
      videoEl.srcObject = stream;
      return videoEl.play();
    });
  }

  // Start the camera. An optional facingMode ('environment' or 'user')
  // chooses which camera to open; defaults to the back camera.
  function start(videoEl, facingMode) {
    facing = facingMode || 'environment';
    return openStream(videoEl);
  }

  // Switch between the back and front cameras. Stops the current
  // stream, flips the facing mode and reopens. If the other camera
  // cannot be opened (e.g. a laptop with only one camera), it falls
  // back to the camera that was working before.
  function switchCamera(videoEl) {
    var previous = facing;
    stop();
    facing = (facing === 'environment') ? 'user' : 'environment';
    return openStream(videoEl).catch(function (err) {
      facing = previous;         // revert
      return openStream(videoEl) // reopen the one that worked
        .then(function () { throw err; }); // still report that the switch failed
    });
  }

  // Which camera is currently in use.
  function getFacing() { return facing; }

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

  return {
    isSupported: isSupported,
    start: start,
    switchCamera: switchCamera,
    getFacing: getFacing,
    capture: capture,
    stop: stop
  };
})();

window.Camera = Camera;
