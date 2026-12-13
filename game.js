/**
 * Santa's Snowy Puzzle Adventure - Frontend State, Puzzle Mechanics & Audio
 * Author: Alexa Veloz (UI Design, CSS & JavaScript Puzzle Mechanics)
 * Team: Girls Who Code | Course: CSC 4370
 */

const API_BASE = "api"; // Connects to Usra's PHP endpoints on Codd

// =========================================================
// 1. APPLICATION STATE SHAPE
// =========================================================
const gameState = {
  playerId: null,
  username: "Guest Elf",
  sessionId: null,
  boardSize: 4, // 3, 4, 6, 8, 10
  board: [], // 1D array of numbers; 0 represents Empty
  emptyIndex: 15,
  selectedMode: "gift-shop", // 'gift-shop' | 'winter-wonderland' | 'gingerbread-village'
  difficultyMode: "Adaptive", // 'Easy' | 'Normal' | 'Hard' | 'Adaptive'
  currentDifficulty: "Normal", // 'Easy' | 'Normal' | 'Hard'
  lastShuffleSteps: 0,
  moves: 0,
  elapsedSeconds: 0,
  remainingHints: 3,
  status: "idle", // 'idle' | 'in_progress' | 'completed' | 'abandoned'
  lastThreeCompleted: [], // Invariant: ONLY status === 'completed' entries in this visit
  isPreviewing: false,
  timerInterval: null
};

const DIFFICULTY_CONFIG = {
  Easy: {
    hints: 5,
    shuffleMultiplier: 0.65,
    badgeClass: "diff-easy"
  },
  Normal: {
    hints: 3,
    shuffleMultiplier: 1.0,
    badgeClass: "diff-normal"
  },
  Hard: {
    hints: 1,
    shuffleMultiplier: 1.55,
    badgeClass: "diff-hard"
  }
};

function applyDifficultyBadge(el, difficulty) {
  if (!el) return;
  const label = DIFFICULTY_CONFIG[difficulty] ? difficulty : "Normal";
  el.textContent = label;
  el.classList.remove("diff-easy", "diff-normal", "diff-hard", "badge-green");
  el.classList.add("diff-badge", DIFFICULTY_CONFIG[label].badgeClass);
}

// =========================================================
// 2. WEB AUDIO ENGINE
// =========================================================
class FestiveAudioEngine {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.stepIndex = 0;
    this.loopTimer = null;
    this.melody = [
      329.63, 329.63, 329.63, 0,
      329.63, 329.63, 329.63, 0,
      329.63, 392.00, 261.63, 293.66, 329.63, 0,
      349.23, 349.23, 349.23, 349.23, 349.23, 329.63, 329.63, 329.63,
      329.63, 293.66, 293.66, 329.63, 293.66, 392.00
    ];
  }

  start() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.scheduleNextNote();
  }

  stop() {
    this.isPlaying = false;
    clearTimeout(this.loopTimer);
  }

  scheduleNextNote() {
    if (!this.isPlaying) return;

    const freq = this.melody[this.stepIndex % this.melody.length];
    if (freq > 0) {
      this.playTone(freq, 0.18, "triangle", 0.08);
    }
    this.stepIndex++;

    const intensityBoost = Math.min(180, gameState.moves * 3 + Math.floor(gameState.elapsedSeconds / 2));
    const intervalMs = Math.max(170, 360 - intensityBoost);

    this.loopTimer = setTimeout(() => this.scheduleNextNote(), intervalMs);
  }

  playTone(freq, duration, type = "sine", volume = 0.12) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playSlideSound() {
    if (!document.getElementById("toggle-music").checked) return;
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.playTone(523.25, 0.08, "sine", 0.07);
  }

  playVictoryFanfare() {
    if (!document.getElementById("toggle-music").checked) return;
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.3, "triangle", 0.15), idx * 140);
    });
  }
}

const audioEngine = new FestiveAudioEngine();

// =========================================================
// 3. PUZZLE GENERATION, ROW/COLUMN SLIDING & SOLVE DETECTION
// =========================================================
function createSolvedBoard(size) {
  const total = size * size;
  const board = [];
  for (let i = 1; i < total; i++) {
    board.push(i);
  }
  board.push(0);
  return board;
}

function getRowCol(index, size) {
  return {
    row: Math.floor(index / size),
    col: index % size
  };
}

function isTileMovable(tileIndex, emptyIndex, size) {
  if (tileIndex === emptyIndex) return false;
  const tilePos = getRowCol(tileIndex, size);
  const emptyPos = getRowCol(emptyIndex, size);
  return tilePos.row === emptyPos.row || tilePos.col === emptyPos.col;
}

function slideTiles(clickedIndex, isShuffling = false) {
  const size = gameState.boardSize;
  const emptyIdx = gameState.emptyIndex;

  if (!isTileMovable(clickedIndex, emptyIdx, size)) return false;

  const clickedPos = getRowCol(clickedIndex, size);
  const emptyPos = getRowCol(emptyIdx, size);
  const step =
    clickedPos.row === emptyPos.row
      ? clickedIndex < emptyIdx ? -1 : 1
      : clickedIndex < emptyIdx ? -size : size;

  let current = emptyIdx;
  while (current !== clickedIndex) {
    const next = current + step;
    gameState.board[current] = gameState.board[next];
    current = next;
  }
  gameState.board[clickedIndex] = 0;
  gameState.emptyIndex = clickedIndex;

  if (!isShuffling) {
    gameState.moves++;
    audioEngine.playSlideSound();
    updateStatsUI();
    renderBoard();

    if (checkSolved()) {
      handlePuzzleCompleted();
    }
  }
  return true;
}

function shuffleBoard() {
  const size = gameState.boardSize;
  gameState.board = createSolvedBoard(size);
  gameState.emptyIndex = size * size - 1;

  const diffMultiplier = DIFFICULTY_CONFIG[gameState.currentDifficulty]?.shuffleMultiplier || 1.0;
  const shuffleSteps = Math.max(12, Math.floor(size * size * 2.5 * diffMultiplier));
  gameState.lastShuffleSteps = shuffleSteps;

  let lastEmpty = -1;
  for (let i = 0; i < shuffleSteps; i++) {
    const candidates = [];
    for (let idx = 0; idx < gameState.board.length; idx++) {
      if (idx !== lastEmpty && isTileMovable(idx, gameState.emptyIndex, size)) {
        candidates.push(idx);
      }
    }
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    lastEmpty = gameState.emptyIndex;
    slideTiles(pick, true);
  }

  if (checkSolved()) {
    slideTiles(size * size - 2, true);
  }
}

function checkSolved() {
  const total = gameState.board.length;
  for (let i = 0; i < total - 1; i++) {
    if (gameState.board[i] !== i + 1) return false;
  }
  return gameState.board[total - 1] === 0;
}

// =========================================================
// 4. ADAPTIVE DIFFICULTY INVARIANT (Client Mirror + API Sync)
// =========================================================
/**
 * Adaptive mode starts at Normal and uses moves, time, and shuffle steps
 * from the last 3 completed runs in this visit. Shuffle depth is a step count,
 * not an optimal-distance estimate. Abandoned runs are never included.
 */
function predictNextDifficulty(completedRuns, boardSize = gameState.boardSize) {
  const validRuns = completedRuns
    .filter((run) => run.status === "completed")
    .slice(-3);

  if (validRuns.length < 3) {
    return "Normal";
  }

  const avgMoves =
    validRuns.reduce((sum, run) => sum + Number(run.moves), 0) / validRuns.length;
  const avgTime =
    validRuns.reduce((sum, run) => sum + Number(run.timeSeconds), 0) / validRuns.length;
  const avgShuffleSteps =
    validRuns.reduce((sum, run) => sum + Number(run.shuffleSteps || 0), 0) / validRuns.length;

  const sizeNum = Number(boardSize) || 4;
  const scale = (sizeNum * sizeNum) / 16;
  const stepFactor =
    avgShuffleSteps > 0
      ? Math.min(1.25, Math.max(0.85, avgShuffleSteps / (sizeNum * 40)))
      : 1.0;

  const hardMaxMoves = 25 * scale * stepFactor;
  const hardMaxTime = 75 * scale;
  const easyMinMoves = 40 * scale;
  const easyMinTime = 120 * scale;

  if (avgMoves <= hardMaxMoves && avgTime <= hardMaxTime) {
    return "Hard";
  }
  if (avgMoves > easyMinMoves || avgTime > easyMinTime) {
    return "Easy";
  }
  return "Normal";
}

function updateAdaptiveRuleNote() {
  const noteEl = document.getElementById("adaptive-rule-note");
  if (!noteEl) return;
  const predicted = predictNextDifficulty(gameState.lastThreeCompleted, gameState.boardSize);
  const count = gameState.lastThreeCompleted.length;
  noteEl.textContent =
    `Adaptive: ${predicted} (${count}/3 completed runs in this visit). Uses moves and shuffle steps from the last 3 completed runs in this visit; shuffle depth is not an optimal-distance estimate.`;
}

async function syncRunWithBackend(runPayload) {
  if (runPayload.status === "completed") {
    gameState.lastThreeCompleted.push(runPayload);
    if (gameState.lastThreeCompleted.length > 3) {
      gameState.lastThreeCompleted.shift();
    }
  }

  const predictedAdaptive = predictNextDifficulty(
    gameState.lastThreeCompleted,
    runPayload.boardSize
  );

  const resolvedNext =
    gameState.difficultyMode === "Adaptive"
      ? predictedAdaptive
      : gameState.difficultyMode;

  try {
    const response = await fetch(`${API_BASE}/save_run.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(runPayload)
    });
    if (response.ok) {
      const data = await response.json();
      if (data.nextDifficulty && gameState.difficultyMode === "Adaptive") {
        gameState.currentDifficulty = data.nextDifficulty;
        updateAdaptiveRuleNote();
        return data.nextDifficulty;
      }
    }
  } catch (err) {
    console.warn("PHP API unreachable; using local adaptive calculation.", err);
  }

  gameState.currentDifficulty = resolvedNext;
  updateAdaptiveRuleNote();
  return resolvedNext;
}

// =========================================================
// 5. COMPLETION BOUNDARY & ABANDON HANDLERS
// =========================================================
async function handlePuzzleCompleted() {
  stopTimer();
  gameState.status = "completed";
  const prevDiff = gameState.currentDifficulty;

  const runRecord = {
    playerId: gameState.playerId,
    username: gameState.username,
    sessionId: gameState.sessionId,
    mode: gameState.selectedMode,
    boardSize: gameState.boardSize,
    moves: gameState.moves,
    timeSeconds: gameState.elapsedSeconds,
    shuffleSteps: gameState.lastShuffleSteps,
    status: "completed"
  };

  const nextDiff = await syncRunWithBackend(runRecord);

  audioEngine.playVictoryFanfare();
  triggerSnowCelebration();

  document.getElementById("res-mode").textContent = formatModeName(gameState.selectedMode);
  document.getElementById("res-size").textContent = `${gameState.boardSize}×${gameState.boardSize}`;
  document.getElementById("res-moves").textContent = gameState.moves;
  document.getElementById("res-time").textContent = formatTime(gameState.elapsedSeconds);

  applyDifficultyBadge(document.getElementById("res-prev-diff"), prevDiff);
  applyDifficultyBadge(document.getElementById("res-next-diff"), nextDiff);
  applyDifficultyBadge(document.getElementById("recommended-difficulty-badge"), nextDiff);

  updateAnalyticsUI();
  switchView("view-results");
}

async function handlePuzzleAbandoned() {
  if (gameState.status !== "in_progress") {
    switchView("view-select");
    return;
  }
  stopTimer();
  gameState.status = "abandoned";

  const abandonedRecord = {
    playerId: gameState.playerId,
    username: gameState.username,
    sessionId: gameState.sessionId,
    mode: gameState.selectedMode,
    boardSize: gameState.boardSize,
    moves: gameState.moves,
    timeSeconds: gameState.elapsedSeconds,
    shuffleSteps: gameState.lastShuffleSteps,
    status: "abandoned"
  };

  const unchangedDiff = await syncRunWithBackend(abandonedRecord);
  applyDifficultyBadge(document.getElementById("recommended-difficulty-badge"), unchangedDiff);
  switchView("view-select");
}

// =========================================================
// 6. STRATEGIC ASSISTANCE (MAGIC HINT & PREVIEW BOARD)
// =========================================================
function triggerMagicHint() {
  if (gameState.remainingHints <= 0 || gameState.status !== "in_progress") return;

  const size = gameState.boardSize;
  const emptyIdx = gameState.emptyIndex;
  let bestTileIdx = -1;
  let bestScore = Infinity;

  for (let idx = 0; idx < gameState.board.length; idx++) {
    if (!isTileMovable(idx, emptyIdx, size)) continue;

    const tileVal = gameState.board[idx];
    const goalIdx = tileVal - 1;
    const goalPos = getRowCol(goalIdx, size);
    const newPos = getRowCol(emptyIdx, size);
    const dist = Math.abs(goalPos.row - newPos.row) + Math.abs(goalPos.col - newPos.col);

    if (dist < bestScore) {
      bestScore = dist;
      bestTileIdx = idx;
    }
  }

  if (bestTileIdx !== -1) {
    gameState.remainingHints--;
    updateStatsUI();
    const tileButtons = document.querySelectorAll("#puzzle-board .tile");
    tileButtons.forEach((btn) => btn.classList.remove("hint-target"));
    if (tileButtons[bestTileIdx]) {
      tileButtons[bestTileIdx].classList.add("hint-target");
      announceScreenReader(`Magic hint: Tile ${gameState.board[bestTileIdx]} is highlighted.`);
    }
  }
}

function triggerBoardPreview() {
  if (gameState.isPreviewing || gameState.status !== "in_progress") return;
  gameState.isPreviewing = true;

  const savedBoard = [...gameState.board];
  const savedEmpty = gameState.emptyIndex;

  gameState.board = createSolvedBoard(gameState.boardSize);
  gameState.emptyIndex = gameState.boardSize * gameState.boardSize - 1;
  renderBoard(true);

  setTimeout(() => {
    gameState.board = savedBoard;
    gameState.emptyIndex = savedEmpty;
    gameState.isPreviewing = false;
    renderBoard();
  }, 1800);
}

// =========================================================
// 7. RENDERING, TIMER & UI HELPERS
// =========================================================
function renderBoard(isPreview = false) {
  const boardEl = document.getElementById("puzzle-board");
  const size = gameState.boardSize;

  const maxBoardPx = Math.min(440, window.innerWidth - 64);
  const tilePx = Math.max(32, Math.floor((maxBoardPx - (size - 1) * 6) / size));

  boardEl.style.setProperty("--grid-cols", size);
  boardEl.style.setProperty("--tile-size", `${tilePx}px`);
  boardEl.className = `puzzle-grid theme-${gameState.selectedMode}`;
  boardEl.innerHTML = "";

  gameState.board.forEach((value, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "gridcell");

    if (value === 0) {
      btn.className = "tile empty";
      btn.setAttribute("aria-label", "Empty space");
      btn.disabled = true;
    } else {
      const movable = !isPreview && isTileMovable(idx, gameState.emptyIndex, size);
      btn.className = `tile${movable ? " movable" : ""}`;
      btn.textContent = value;
      btn.setAttribute("aria-label", `Tile ${value}${movable ? ", movable" : ""}`);
      btn.addEventListener("click", () => {
        if (!gameState.isPreviewing && gameState.status === "in_progress") {
          slideTiles(idx, false);
        }
      });
    }
    boardEl.appendChild(btn);
  });
}

function startNewGame() {
  stopTimer();
  gameState.sessionId = `sess_${Date.now()}`;
  gameState.moves = 0;
  gameState.elapsedSeconds = 0;
  gameState.remainingHints = DIFFICULTY_CONFIG[gameState.currentDifficulty]?.hints ?? 3;
  gameState.status = "in_progress";

  shuffleBoard();
  updateStatsUI();
  renderBoard();
  switchView("view-game");

  gameState.timerInterval = setInterval(() => {
    gameState.elapsedSeconds++;
    document.getElementById("stat-timer").textContent = formatTime(gameState.elapsedSeconds);
  }, 1000);
}

function stopTimer() {
  clearInterval(gameState.timerInterval);
  gameState.timerInterval = null;
}

function updateStatsUI() {
  document.getElementById("stat-timer").textContent = formatTime(gameState.elapsedSeconds);
  document.getElementById("stat-moves").textContent = gameState.moves;
  document.getElementById("stat-hints").textContent = gameState.remainingHints;
  applyDifficultyBadge(document.getElementById("stat-difficulty"), gameState.currentDifficulty);
  document.getElementById("btn-hint").disabled = gameState.remainingHints <= 0;
}

function updateAnalyticsUI() {
  const runs = gameState.lastThreeCompleted;
  const count = runs.length;
  const avgMoves = count ? Math.round(runs.reduce((s, r) => s + r.moves, 0) / count) : 0;
  const avgTime = count ? Math.round(runs.reduce((s, r) => s + r.timeSeconds, 0) / count) : 0;

  document.getElementById("ana-completed").textContent = count;
  document.getElementById("ana-avg-moves").textContent = avgMoves;
  document.getElementById("ana-avg-time").textContent = formatTime(avgTime);
  applyDifficultyBadge(document.getElementById("ana-next-diff"), gameState.currentDifficulty);

  const tbody = document.getElementById("leaderboard-body");
  tbody.innerHTML = runs
    .slice()
    .reverse()
    .map(
      (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${r.username}</td>
        <td>${formatModeName(r.mode)} (${r.boardSize}×${r.boardSize}, ${r.shuffleSteps || 0} steps)</td>
        <td>${r.moves}</td>
        <td>${formatTime(r.timeSeconds)}</td>
      </tr>`
    )
    .join("");
}

function triggerSnowCelebration() {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  const layer = document.getElementById("celebration-layer");
  const glyphs = ["❄️", "🎄", "✨", "🎁"];
  for (let i = 0; i < 28; i++) {
    const flake = document.createElement("span");
    flake.className = "snowflake";
    flake.textContent = glyphs[i % glyphs.length];
    flake.style.left = `${Math.random() * 100}vw`;
    flake.style.animationDuration = `${2 + Math.random() * 2}s`;
    layer.appendChild(flake);
    setTimeout(() => flake.remove(), 4200);
  }
}

function switchView(viewId) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(viewId).classList.add("active");
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function formatModeName(slug) {
  return {
    "gift-shop": "Santa's Gift Shop",
    "winter-wonderland": "Winter Wonderland",
    "gingerbread-village": "Gingerbread Village"
  }[slug] || slug;
}

function announceScreenReader(msg) {
  document.getElementById("game-feedback").textContent = msg;
}

// =========================================================
// 8. EVENT LISTENERS & KEYBOARD ACCESSIBILITY
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  applyDifficultyBadge(document.getElementById("recommended-difficulty-badge"), gameState.currentDifficulty);
  applyDifficultyBadge(document.getElementById("stat-difficulty"), gameState.currentDifficulty);
  applyDifficultyBadge(document.getElementById("ana-next-diff"), gameState.currentDifficulty);
  updateAdaptiveRuleNote();

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-nav");
      if (gameState.status === "in_progress" && target !== "view-game") {
        handlePuzzleAbandoned();
      } else {
        switchView(target);
      }
    });
  });

  document.getElementById("btn-how-to-play").addEventListener("click", () => {
    document.getElementById("how-to-play-card").classList.toggle("hidden");
  });

  document.querySelectorAll(".theme-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".theme-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      gameState.selectedMode = card.dataset.theme;
    });
  });

  document.querySelectorAll(".size-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".size-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      gameState.boardSize = Number(pill.dataset.size);
      if (gameState.difficultyMode === "Adaptive") {
        gameState.currentDifficulty = predictNextDifficulty(
          gameState.lastThreeCompleted,
          gameState.boardSize
        );
        applyDifficultyBadge(
          document.getElementById("recommended-difficulty-badge"),
          gameState.currentDifficulty
        );
        updateAdaptiveRuleNote();
      }
    });
  });

  document.querySelectorAll(".diff-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".diff-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");

      const mode = pill.dataset.diffMode;
      gameState.difficultyMode = mode;
      gameState.currentDifficulty =
        mode === "Adaptive"
          ? predictNextDifficulty(gameState.lastThreeCompleted, gameState.boardSize)
          : mode;

      applyDifficultyBadge(
        document.getElementById("recommended-difficulty-badge"),
        gameState.currentDifficulty
      );
      applyDifficultyBadge(
        document.getElementById("stat-difficulty"),
        gameState.currentDifficulty
      );
      updateAdaptiveRuleNote();
    });
  });

  document.getElementById("btn-start-puzzle").addEventListener("click", startNewGame);
  document.getElementById("btn-shuffle").addEventListener("click", startNewGame);
  document.getElementById("btn-reset").addEventListener("click", startNewGame);
  document.getElementById("btn-hint").addEventListener("click", triggerMagicHint);
  document.getElementById("btn-preview").addEventListener("click", triggerBoardPreview);
  document.getElementById("btn-abandon").addEventListener("click", handlePuzzleAbandoned);

  document.getElementById("toggle-music").addEventListener("change", (e) => {
    if (e.target.checked) audioEngine.start();
    else audioEngine.stop();
  });

  document.getElementById("toggle-night").addEventListener("change", (e) => {
    document.body.classList.toggle("night-mode", e.target.checked);
  });

  document.addEventListener("keydown", (e) => {
    if (gameState.status !== "in_progress") return;
    const size = gameState.boardSize;
    const { row, col } = getRowCol(gameState.emptyIndex, size);
    let targetIdx = -1;

    if (e.key === "ArrowUp" && row < size - 1) targetIdx = gameState.emptyIndex + size;
    if (e.key === "ArrowDown" && row > 0) targetIdx = gameState.emptyIndex - size;
    if (e.key === "ArrowLeft" && col < size - 1) targetIdx = gameState.emptyIndex + 1;
    if (e.key === "ArrowRight" && col > 0) targetIdx = gameState.emptyIndex - 1;

    if (targetIdx !== -1) {
      e.preventDefault();
      slideTiles(targetIdx, false);
    }
  });

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("login-username").value.trim();
    gameState.username = username || "Elf Player";
    document.getElementById("auth-message").textContent = `Welcome back, ${gameState.username}!`;
    document.getElementById("nav-user-badge").textContent = gameState.username;
    document.getElementById("nav-user-badge").classList.remove("hidden");
    setTimeout(() => switchView("view-select"), 600);
  });

  document.getElementById("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("reg-username").value.trim();
    gameState.username = username || "New Elf";
    document.getElementById("auth-message").textContent = `Account created for ${gameState.username}!`;
    document.getElementById("nav-user-badge").textContent = gameState.username;
    document.getElementById("nav-user-badge").classList.remove("hidden");
    setTimeout(() => switchView("view-select"), 600);
  });
});