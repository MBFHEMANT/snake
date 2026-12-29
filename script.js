(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const wrapper = document.getElementById("canvas-wrapper");
  const scoreEl = document.getElementById("score");
  const highScoreEl = document.getElementById("highScore");
  const overlay = document.getElementById("game-overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayCopy = document.getElementById("overlay-copy");
  const startBtn = document.getElementById("start-btn");
  const statusEl = document.getElementById("game-status");
  const unlockSection = document.getElementById("unlock-section");
  const unlockIcon = document.getElementById("unlock-icon");
  const unlockTitle = document.getElementById("unlock-title");
  const unlockDescription = document.getElementById("unlock-description");
  const openNoteBtn = document.getElementById("open-note-btn");
  const arcadePage = document.getElementById("arcade-page");
  const finalPage = document.getElementById("final-page");

  const GRID = 20;
  const STEP_MS = 145;
  const headImage = new Image();
  headImage.src = "personA.webp";

  // These are deliberately separate: eat sound only for food, crash sound only for collisions.
  const eatSound = new Audio("Audio Person A.ogg");
  const crashSound = new Audio("Audio Person A2.ogg");
  eatSound.preload = "auto";
  crashSound.preload = "auto";

  let snake = [];
  let food = { x: 14, y: 10 };
  let direction = { x: 0, y: 0 };
  let queuedDirection = { x: 0, y: 0 };
  let score = 0;
  let highScore = 0;
  let timer = null;
  let gameStarted = false;
  let gameEnded = false;
  let cell = 30;
  let lastFrame = 0;

  try { highScore = Number(localStorage.getItem("khyatiSnakeHighScore")) || 0; } catch (_) {}
  highScoreEl.textContent = formatScore(highScore);

  function formatScore(value) { return String(value).padStart(3, "0"); }

  function resizeCanvas() {
    const rect = wrapper.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.max(240, Math.floor(rect.width));
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = size / GRID;
    draw();
  }

  function resetState() {
    snake = [{x: 6, y: 10}, {x: 5, y: 10}, {x: 4, y: 10}];
    direction = {x: 0, y: 0};
    queuedDirection = {x: 0, y: 0};
    score = 0;
    gameStarted = false;
    gameEnded = false;
    scoreEl.textContent = formatScore(score);
    placeFood();
    draw();
  }

  function placeFood() {
    const free = [];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (!snake.some(part => part.x === x && part.y === y)) free.push({x, y});
      }
    }
    if (!free.length) return false;
    food = free[Math.floor(Math.random() * free.length)];
    return true;
  }

  function draw() {
    const size = cell * GRID;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#0c111b";
    ctx.fillRect(0, 0, size, size);

    // Quiet arcade grid.
    ctx.strokeStyle = "rgba(195, 178, 139, .075)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      const pos = i * cell;
      ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(size, pos); ctx.stroke();
    }

    // Glowing fruit.
    const fx = (food.x + .5) * cell, fy = (food.y + .5) * cell;
    ctx.save();
    ctx.shadowColor = "#f1c879"; ctx.shadowBlur = cell * .8;
    const gradient = ctx.createRadialGradient(fx - cell*.12, fy - cell*.15, 1, fx, fy, cell*.34);
    gradient.addColorStop(0, "#fff1c6"); gradient.addColorStop(.35, "#f3c76e"); gradient.addColorStop(1, "#b96b45");
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(fx, fy, cell*.29, 0, Math.PI*2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#9bc18c"; ctx.lineWidth = Math.max(1.5, cell*.055);
    ctx.beginPath(); ctx.moveTo(fx, fy-cell*.24); ctx.quadraticCurveTo(fx+cell*.1,fy-cell*.43,fx+cell*.19,fy-cell*.35); ctx.stroke();
    ctx.restore();

    // Snake body with softly rounded segments.
    snake.forEach((part, index) => {
      const inset = cell * .105;
      const x = part.x * cell + inset, y = part.y * cell + inset;
      const s = cell - inset*2;
      if (index === 0) {
        ctx.save();
        ctx.shadowColor = "rgba(239,211,157,.45)"; ctx.shadowBlur = cell*.35;
        if (headImage.complete && headImage.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath(); ctx.roundRect(x, y, s, s, cell*.22); ctx.clip();
          ctx.drawImage(headImage, x, y, s, s);
          ctx.restore();
        } else {
          ctx.fillStyle = "#d9bd82"; ctx.beginPath(); ctx.roundRect(x,y,s,s,cell*.2); ctx.fill();
        }
        ctx.restore();
      } else {
        const alpha = Math.max(.42, .9 - index * .018);
        ctx.fillStyle = `rgba(120, 183, 153, ${alpha})`;
        ctx.shadowColor = "rgba(111,211,164,.22)"; ctx.shadowBlur = cell*.15;
        ctx.beginPath(); ctx.roundRect(x, y, s, s, cell*.22); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(222,245,221,.18)"; ctx.lineWidth = 1;
        ctx.stroke();
      }
    });
  }

  function showOverlay(title, copy, buttonText) {
    overlayTitle.textContent = title;
    overlayCopy.innerHTML = copy;
    startBtn.innerHTML = `${buttonText} <span>↗</span>`;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() { overlay.classList.add("hidden"); }

  function startGame(initialDirection = {x: 1, y: 0}) {
    if (gameEnded) resetState();
    if (!gameStarted) {
      queuedDirection = initialDirection;
      gameStarted = true; // Unlock is NOT granted here; only a completed game can unlock.
      statusEl.textContent = "GAME IN PROGRESS";
      hideOverlay();
      if (!timer) timer = window.setInterval(gameStep, STEP_MS);
    }
  }

  function setDirection(x, y) {
    if (gameEnded) return;
    const current = queuedDirection.x || queuedDirection.y ? queuedDirection : direction;
    if (current.x === -x && current.y === -y) return;
    queuedDirection = {x, y};
    if (!gameStarted) startGame({x, y});
  }

  function gameStep() {
    if (!gameStarted || gameEnded) return;
    if (queuedDirection.x || queuedDirection.y) {
      if (!(queuedDirection.x === -direction.x && queuedDirection.y === -direction.y)) {
        direction = {...queuedDirection};
      }
    }
    if (!direction.x && !direction.y) return;

    const next = {x: snake[0].x + direction.x, y: snake[0].y + direction.y};
    const eating = next.x === food.x && next.y === food.y;
    const bodyToCheck = eating ? snake : snake.slice(0, -1);
    const hitWall = next.x < 0 || next.x >= GRID || next.y < 0 || next.y >= GRID;
    const hitBody = bodyToCheck.some(part => part.x === next.x && part.y === next.y);
    if (hitWall || hitBody) {
      finishGame("crash");
      return;
    }

    snake.unshift(next);
    if (eating) {
      playSound(eatSound);
      score += 10;
      scoreEl.textContent = formatScore(score);
      if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = formatScore(highScore);
        try { localStorage.setItem("khyatiSnakeHighScore", String(highScore)); } catch (_) {}
      }
      if (!placeFood()) {
        finishGame("win");
        return;
      }
    } else {
      snake.pop();
    }
    draw();
  }

  function playSound(audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
      const promise = audio.play();
      if (promise && typeof promise.catch === "function") promise.catch(() => {});
    } catch (_) {}
  }

  function unlockNote() {
    try { sessionStorage.setItem("khyatiBirthdayNoteUnlocked", "yes"); } catch (_) {}
    unlockSection.classList.add("unlocked");
    unlockIcon.textContent = "✧";
    unlockTitle.textContent = "FINAL WORDS FOR YOU.";
    unlockDescription.textContent = "YOU HAVE SEEN EVERYTHING,, IG.";
    openNoteBtn.disabled = false;
    openNoteBtn.textContent = "OPEN FINAL NOTE ✨";
  }

  function finishGame(result) {
    if (gameEnded) return;
    gameEnded = true;
    gameStarted = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (result === "crash") {
      playSound(crashSound); // Exactly one call for this game-ending collision.
      statusEl.textContent = "GAME OVER · TRY AGAIN";
      showOverlay("That's a wrap!", `You scored <strong>${score}</strong> points.<br>FINAL NOTE has been unlocked.`, "PLAY AGAIN");
    } else {
      statusEl.textContent = "BOARD CLEARED · YOU WIN";
      showOverlay("You cleared the board!", `A perfect run — <strong>${score}</strong> points.<br>FINAL NOTE has been unlocked.`, "PLAY AGAIN");
    }
    unlockNote();
    draw();
  }

  function resetGame() {
    if (timer) { clearInterval(timer); timer = null; }
    resetState();
    statusEl.textContent = "WAITING FOR PLAYER";
    showOverlay("Ready, Khyati?", "Guide the face, collect the glowing fruit<br>and see how long you can last.", "START PLAYING");
  }

  document.getElementById("restart-btn").addEventListener("click", resetGame);
  startBtn.addEventListener("click", () => {
    if (gameEnded) resetState();
    startGame({x: 1, y: 0});
  });

  document.addEventListener("keydown", event => {
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(event.key)) event.preventDefault();
    if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") setDirection(0,-1);
    else if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") setDirection(0,1);
    else if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") setDirection(-1,0);
    else if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") setDirection(1,0);
  });

  document.getElementById("ctrl-up").addEventListener("click", () => setDirection(0,-1));
  document.getElementById("ctrl-down").addEventListener("click", () => setDirection(0,1));
  document.getElementById("ctrl-left").addEventListener("click", () => setDirection(-1,0));
  document.getElementById("ctrl-right").addEventListener("click", () => setDirection(1,0));

  openNoteBtn.addEventListener("click", () => {
    if (openNoteBtn.disabled) return;
    arcadePage.hidden = true;
    finalPage.hidden = false;
    document.body.classList.remove("cursor-ready");
    window.scrollTo(0,0);
  });

  // Session persistence: a completed game keeps the note unlocked on this tab/session.
  try {
    if (sessionStorage.getItem("khyatiBirthdayNoteUnlocked") === "yes") unlockNote();
  } catch (_) {}

  // Lightweight celebratory confetti: CSS animates these independently of the game loop.
  const celebrationLayer = document.getElementById("celebration-layer");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (celebrationLayer && !reduceMotion) {
    const particleColors = ["#e7c98d", "#f4e8c9", "#9acdb7", "#b8a8df", "#d98c9d"];
    for (let i = 0; i < 30; i++) {
      const particle = document.createElement("span");
      const isStar = i % 4 === 0;
      particle.className = `celebration-particle${isStar ? " star" : ""}`;
      particle.textContent = isStar ? (i % 8 === 0 ? "✧" : "✦") : "";
      particle.style.setProperty("--x", `${(i * 37) % 100}%`);
      particle.style.setProperty("--size", isStar ? `${8 + (i % 5) * 2}px` : `${3 + (i % 4)}px`);
      particle.style.setProperty("--rotation", `${i * 29}deg`);
      particle.style.setProperty("--duration", `${15 + (i % 9) * 2}s`);
      particle.style.setProperty("--delay", `${-(i % 17)}s`);
      particle.style.setProperty("--drift", `${((i * 19) % 150) - 75}px`);
      particle.style.setProperty("--opacity", `${.22 + (i % 5) * .08}`);
      particle.style.setProperty("--particle-color", particleColors[i % particleColors.length]);
      celebrationLayer.appendChild(particle);
    }
  }

  // Smooth glowing birthday cursor on desktop pointer devices only.
  const cursor = document.getElementById("cursor-message");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let mouseX = -100, mouseY = -100, cursorX = -100, cursorY = -100, raf = 0;
  function cursorMove(event) {
    mouseX = event.clientX + 22;
    mouseY = event.clientY + 24;
    if (!raf) raf = requestAnimationFrame(moveCursor);
  }
  function moveCursor() {
    cursorX += (mouseX - cursorX) * .24;
    cursorY += (mouseY - cursorY) * .24;
    cursor.style.transform = `translate3d(${cursorX}px,${cursorY}px,0)`;
    if (Math.abs(mouseX-cursorX) > .4 || Math.abs(mouseY-cursorY) > .4) raf = requestAnimationFrame(moveCursor);
    else raf = 0;
  }
  function enableCursor() {
    if (finePointer.matches) {
      document.body.classList.add("cursor-ready");
      window.addEventListener("mousemove", cursorMove, {passive:true});
    } else {
      document.body.classList.remove("cursor-ready");
      window.removeEventListener("mousemove", cursorMove);
    }
  }
  enableCursor();
  if (finePointer.addEventListener) finePointer.addEventListener("change", enableCursor);
  else if (finePointer.addListener) finePointer.addListener(enableCursor);

  if (headImage.complete) resizeCanvas();
  else headImage.addEventListener("load", draw, {once:true});
  window.addEventListener("resize", resizeCanvas, {passive:true});
  resetState();
  resizeCanvas();
})();