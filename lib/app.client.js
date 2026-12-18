// Small browser script: genre auto-filter, thumbnail preview + shrinking before upload.
(function () {
  'use strict';

  document.querySelectorAll('[data-autosubmit]').forEach(function (el) {
    el.addEventListener('change', function () { el.form.submit(); });
  });

  var form = document.querySelector('[data-upload-form]');
  if (!form) return;

  var input = form.querySelector('[data-thumb-input]');
  var preview = form.querySelector('[data-thumb-preview]');
  var info = form.querySelector('[data-thumb-info]');
  var submit = form.querySelector('[data-submit]');
  var MAX_W = 1600, MAX_H = 1600, KEEP_UNDER = 1.2 * 1024 * 1024, HARD_LIMIT = 4 * 1024 * 1024;
  var busy = false;

  function showPreview(file) {
    var url = URL.createObjectURL(file);
    preview.innerHTML = '';
    var img = new Image();
    img.alt = 'Thumbnail preview';
    img.src = url;
    preview.appendChild(img);
  }

  function setInfo(text, bad) {
    info.textContent = text;
    info.style.color = bad ? '#a51d26' : '';
  }

  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  function toBlob(canvas, type, q) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, type, q); });
  }

  async function shrink(file) {
    var img = await loadImage(file);
    var w = img.naturalWidth, h = img.naturalHeight;
    if (file.size <= KEEP_UNDER && w <= MAX_W && h <= MAX_H) return file;
    var scale = Math.min(1, MAX_W / w, MAX_H / h);
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#16090b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    var blob = await toBlob(canvas, 'image/webp', 0.85);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85);
    var ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    var name = (file.name.replace(/\.[^.]+$/, '') || 'thumbnail') + '.' + ext;
    return new File([blob], name, { type: blob.type });
  }

  if (input) {
    input.addEventListener('change', async function () {
      var file = input.files && input.files[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        setInfo('Please choose a JPG, PNG or WEBP image.', true);
        input.value = '';
        return;
      }
      busy = true;
      if (submit) submit.disabled = true;
      setInfo('Preparing image…');
      try {
        var out = await shrink(file);
        if (out !== file && window.DataTransfer) {
          var dt = new DataTransfer();
          dt.items.add(out);
          input.files = dt.files;
        }
        var final = input.files[0];
        if (final.size > HARD_LIMIT) {
          setInfo('This image is too large (' + kb(final.size) + '). Please use a smaller one.', true);
          input.value = '';
        } else {
          showPreview(final);
          setInfo('Ready: ' + kb(final.size) + (out !== file ? ' (shrunk from ' + kb(file.size) + ')' : ''));
        }
      } catch (e) {
        setInfo("Couldn't read that image. Please try another file.", true);
        input.value = '';
      }
      busy = false;
      if (submit) submit.disabled = false;
    });
  }

  form.addEventListener('submit', function (e) {
    if (busy) { e.preventDefault(); return; }
    if (submit) {
      setTimeout(function () { submit.disabled = true; submit.textContent = 'Publishing…'; }, 0);
    }
  });
})();
