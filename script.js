(() => {
  "use strict";

  const sections = Array.from(document.querySelectorAll(".story-section"));
  const previousButton = document.getElementById("previousSection");
  const nextButton = document.getElementById("nextSection");
  const progressFill = document.getElementById("progressFill");
  const chapterIndicator = document.getElementById("chapterIndicator");
  const musicButton = document.getElementById("musicToggle");
  const music = document.getElementById("loveSong");
  const restartButton = document.getElementById("restartStory");
  const heartsLayer = document.getElementById("floatingHearts");
  let currentIndex = 0;

  let revealCount = 0;

  // Texts appear one after another as they come into view.
  const TEXTS = ".eyebrow, h1, h2, h3, p, .urdu span, figcaption, .promise span, .primary-button, .text-button";
  const revealer = "IntersectionObserver" in window && new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach((entry, i) => {
      entry.target.style.animationDelay = `${i * 0.3}s`;
      entry.target.classList.add(revealCount++ % 2 ? "from-right" : "from-left", "is-shown");
      revealer.unobserve(entry.target);
    });
  }, { threshold: 0.2 });

  function revealTexts(section) {
    revealCount = 0;
    if (!revealer) return;
    revealer.disconnect();
    section.querySelectorAll(TEXTS).forEach(el => {
      // The portrait heading has its own falling animation; poetry lines animate one by one.
      if (el.closest(".portrait-stage") || el.matches(".portrait-poetry p.urdu")) return;
      el.classList.remove("reveal", "is-shown", "from-left", "from-right");
      void el.offsetWidth;
      el.classList.add("reveal");
      revealer.observe(el);
    });
  }
  let heartTimer = null;

  function showSection(index) {
    if (index < 0 || index >= sections.length) return;
    currentIndex = index;

    sections.forEach((section, i) => {
      const active = i === currentIndex;
      section.classList.toggle("is-active", active);
      section.setAttribute("aria-hidden", String(!active));
    });

    document.body.classList.toggle("portrait-mode", sections[currentIndex].id === "portrait");

    const displayNumber = String(currentIndex + 1).padStart(2, "0");
    chapterIndicator.textContent = `${displayNumber} / ${String(sections.length).padStart(2, "0")}`;
    progressFill.style.width = `${((currentIndex + 1) / sections.length) * 100}%`;
    previousButton.disabled = currentIndex === 0;
    nextButton.disabled = currentIndex === sections.length - 1;
    nextButton.innerHTML = currentIndex === sections.length - 1 ? "<span>End</span> ♥" : "<span>Next</span> →";

    revealTexts(sections[currentIndex]);

    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    window.dispatchEvent(new CustomEvent("storysectionchange", { detail: { index: currentIndex, id: sections[currentIndex].id } }));
  }

  document.querySelectorAll("[data-next]").forEach(button => {
    button.addEventListener("click", () => showSection(currentIndex + 1));
  });
  previousButton.addEventListener("click", () => showSection(currentIndex - 1));
  nextButton.addEventListener("click", () => showSection(currentIndex + 1));
  restartButton.addEventListener("click", () => showSection(0));

  document.querySelector(".brand").addEventListener("click", event => {
    event.preventDefault();
    showSection(0);
  });

  const cover = document.getElementById("cover");
  const openButton = document.getElementById("openLetter");

  function setMusicLabel(text) {
    musicButton.setAttribute("aria-label", text);
    musicButton.querySelector(".music-label").textContent = text;
  }
  function syncMusicButton() {
    const playing = !music.paused;
    musicButton.classList.toggle("is-playing", playing);
    setMusicLabel(playing ? "Pause our song" : "Play our song");
  }
  async function playSong() {
    try {
      await music.play();
      syncMusicButton();
      return true;
    } catch (error) {
      console.warn("Music could not be played. Check music/love-song.mp3.", error);
      if (error.name !== "NotAllowedError") setMusicLabel("Song not found");
      return error.name !== "NotAllowedError";
    }
  }

  music.addEventListener("play", syncMusicButton);
  music.addEventListener("pause", syncMusicButton);
  musicButton.addEventListener("click", () => {
    if (music.paused) playSong();
    else music.pause();
  });
  cover.addEventListener("click", () => {
    cover.hidden = true;
    playSong();
    revealTexts(sections[currentIndex]);
  });
  // Try to play as soon as the site opens; if the browser blocks it, ask for one tap.
  playSong().then(allowed => {
    if (!allowed) {
      cover.hidden = false;
      openButton.focus();
    }
  });

  function createHeart() {
    if (!heartsLayer || document.hidden) return;
    const heart = document.createElement("span");
    heart.className = "floating-heart";
    heart.textContent = Math.random() > 0.5 ? "♥" : "♡";
    heart.style.left = `${Math.random() * 100}%`;
    heart.style.fontSize = `${10 + Math.random() * 16}px`;
    heart.style.animationDuration = `${8 + Math.random() * 8}s`;
    heart.style.setProperty("--drift", `${-45 + Math.random() * 90}px`);
    heartsLayer.appendChild(heart);
    window.setTimeout(() => heart.remove(), 17000);
  }

  heartTimer = window.setInterval(createHeart, 1450);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) createHeart();
  });

  showSection(0);
  window.addEventListener("beforeunload", () => {
    if (heartTimer) window.clearInterval(heartTimer);
  });
})();
