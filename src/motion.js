// Adds the silent background loop after the page and its links are on screen.
// Without JavaScript, with reduced motion, or if the video fails, the still image stays.
(function () {
  var scene = document.querySelector(".scene");
  var button = document.querySelector(".motion");
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var video = null;
  var chosePause = false; // a visitor who paused is never restarted automatically
  if (!scene || !button) return;

  function label() {
    button.textContent = video && !video.paused ? "Pause motion" : "Play motion";
  }
  function drop() {
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    video = null;
    button.classList.add("waiting");
  }
  function start() {
    var saving = navigator.connection && navigator.connection.saveData;
    if (video || chosePause || still.matches || saving || document.hidden) return;
    video = document.createElement("video");
    video.muted = video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("loop", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("aria-hidden", "true");
    video.tabIndex = -1;
    video.disablePictureInPicture = true;
    video.poster = scene.dataset.poster;
    video.preload = "auto";
    video.addEventListener("playing", function () {
      video.classList.add("on");
      button.classList.remove("waiting");
      label();
    });
    video.addEventListener("pause", label);
    video.addEventListener("error", drop);
    video.src = scene.dataset.video;
    scene.appendChild(video);
    var p = video.play();
    if (p) p.catch(function () { if (video && !video.classList.contains("on")) drop(); });
  }

  button.addEventListener("click", function () {
    if (!video) return;
    chosePause = !video.paused;
    if (chosePause) video.pause(); else video.play().catch(function () {});
  });
  function onPreference() { if (still.matches) drop(); else start(); }
  if (still.addEventListener) still.addEventListener("change", onPreference);

  document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); });

  function later() { setTimeout(start, 400); }
  if (document.readyState === "complete") later();
  else addEventListener("load", later);
})();
