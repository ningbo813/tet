/* 简易俄罗斯方块（含：Ghost、简单模式可变换 N 次、提交后自动新局） */
/* 仅用于 demo，逻辑清晰、易扩展 */

const COLS = 10;
const MAX_LEADERBOARD_ENTRIES = 10;  // 每个难度排行榜前10名
const ROWS = 20;
const BLOCK = 24; // 每个方块像素（绘制时用）
const boardCanvas = document.getElementById("board");
const context = boardCanvas.getContext("2d");
context.scale(BLOCK, BLOCK); // 以“方块”为单位绘制

const nextCanvas = document.getElementById("next");
const nextCtx = nextCanvas.getContext("2d");
nextCtx.scale(20, 20);

let board = createMatrix(ROWS, COLS);
let score = 0;
let dropInterval = 500;
let dropCounter = 0;
let lastTime = 0;
let isStarted = false;
let isPaused = false;

let currentPiece = null;
let nextPiece = null;

let swapLimit = 3;   // 简单模式允许的变换次数 N（每局）
let swapCount = 0;   // 当前局剩余变换次数
let canSwap = false; // 当为简单模式且游戏中时允许交换逻辑

// 方块形状（矩阵）和颜色
const SHAPES = {
  I: { shape: [[1,1,1,1]], color: "#00f0f0" },
  J: { shape: [[1,0,0],[1,1,1]], color: "#0000f0" },
  L: { shape: [[0,0,1],[1,1,1]], color: "#f0a000" },
  O: { shape: [[1,1],[1,1]], color: "#f0f000" },
  S: { shape: [[0,1,1],[1,1,0]], color: "#00f000" },
  T: { shape: [[0,1,0],[1,1,1]], color: "#a000f0" },
  Z: { shape: [[1,1,0],[0,1,1]], color: "#f00000" }
};
const SHAPE_KEYS = Object.keys(SHAPES);

// DOM 元素
const scorePanel = document.getElementById("score-panel");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const difficultySelect = document.getElementById("difficulty");
const swapLimitInput = document.getElementById("swapLimit");
const scoreboard = document.getElementById("scoreboard");
const submitScoreBtn = document.getElementById("submitScore");
const playerNameInput = document.getElementById("playerName");
const highscoresDiv = document.getElementById("highscores");

// 事件绑定
startBtn.addEventListener("click", startGame);
pauseBtn.addEventListener("click", togglePause);
document.addEventListener("keydown", handleKey);
submitScoreBtn.addEventListener("click", saveScore);

// ---------- 工具函数 ----------
function createMatrix(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(0));
}
function randomPiece() {
  const k = SHAPE_KEYS[Math.floor(Math.random() * SHAPE_KEYS.length)];
  const s = SHAPES[k];
  return {
    shape: cloneMatrix(s.shape),
    color: s.color,
    x: Math.floor((COLS - s.shape[0].length) / 2),
    y: 0
  };
}
function cloneMatrix(m) {
  return m.map(row => row.slice());
}
function getCurrentDifficultyKey() {
  switch (dropInterval) {
    case 800: return "easy";
    case 500: return "medium";
    case 300: return "hard";
    default: return "medium";
  }
}
// ---------- 绘图 ----------
function drawBoard() {
  // 背景（每个单元格）
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      context.fillStyle = board[r][c] ? board[r][c] : "#000";
      context.fillRect(c, r, 1, 1);
      // 边框细线
      if (!board[r][c]) {
        context.strokeStyle = "rgba(255,255,255,0.03)";
        context.lineWidth = 0.02;
        context.strokeRect(c + 0.005, r + 0.005, 0.99, 0.99);
      }
    }
  }
}

function drawPiece(piece) {
  if (!piece) return;
  for (let y = 0; y < piece.shape.length; y++) {
    for (let x = 0; x < piece.shape[y].length; x++) {
      if (piece.shape[y][x]) {
        context.fillStyle = piece.color;
        context.fillRect(piece.x + x, piece.y + y, 1, 1);
      }
    }
  }
}

function drawGhost(piece) {
  if (!piece) return;
  let ghost = {
    shape: cloneMatrix(piece.shape),
    x: piece.x,
    y: piece.y,
    color: piece.color
  };
  // 下移直到碰撞
  while (!isCollide(ghost)) {
    ghost.y++;
  }
  ghost.y--; // 回退一个位置为最终位置
  // 绘制浅色虚影
  for (let y = 0; y < ghost.shape.length; y++) {
    for (let x = 0; x < ghost.shape[y].length; x++) {
      if (ghost.shape[y][x]) {
        context.fillStyle = "rgba(255,255,255,0.12)";
        context.fillRect(ghost.x + x, ghost.y + y, 1, 1);
      }
    }
  }
}

function drawNext() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextPiece) return;
  const s = nextPiece.shape;
  for (let y = 0; y < s.length; y++) {
    for (let x = 0; x < s[y].length; x++) {
      if (s[y][x]) {
        nextCtx.fillStyle = nextPiece.color;
        nextCtx.fillRect(x, y, 1, 1);
      }
    }
  }
}

// ---------- 碰撞/锁定/清行 ----------
function isCollide(piece) {
  for (let y = 0; y < piece.shape.length; y++) {
    for (let x = 0; x < piece.shape[y].length; x++) {
      if (!piece.shape[y][x]) continue;
      const by = piece.y + y;
      const bx = piece.x + x;
      if (by >= ROWS || bx < 0 || bx >= COLS) return true;
      if (by >= 0 && board[by][bx]) return true;
    }
  }
  return false;
}

function mergePiece(piece) {
  for (let y = 0; y < piece.shape.length; y++) {
    for (let x = 0; x < piece.shape[y].length; x++) {
      if (piece.shape[y][x]) {
        const by = piece.y + y;
        const bx = piece.x + x;
        if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
          board[by][bx] = piece.color;
        }
      }
    }
  }
}

function clearLines() {
  let lines = 0;
  outer:
  for (let r = ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      if (!board[r][c]) {
        continue outer;
      }
    }
    // 当前行是满的
    board.splice(r, 1);
    board.unshift(Array(COLS).fill(0));
    lines++;
    r++; // 检查同一行号（因为行已经上移）
  }
  if (lines > 0) {
    score += lines * 100;
    updateScore();
  }
}

// ---------- 方块操作 ----------
function rotateMatrix(matrix, dir = 1) {
  // 顺时针转置
  const N = matrix.length;
  const res = Array.from({ length: N }, () => Array(N).fill(0));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      res[x][N - 1 - y] = matrix[y][x];
    }
  }
  return dir === 1 ? res : rotateMatrix(res, 1); // 单纯返回顺时针
}

function rotatePiece(piece) {
  // 为了简单，先把 shape 转为方阵（补 0）
  const h = piece.shape.length;
  const w = piece.shape[0].length;
  const n = Math.max(h, w);
  const square = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => (piece.shape[r] && piece.shape[r][c]) ? piece.shape[r][c] : 0)
  );
  const rotated = rotateMatrix(square, 1);
  // squeeze 去掉多余的 0 行/列
  const squeezed = squeezeMatrix(rotated);
  const oldX = piece.x;
  piece.shape = squeezed;
  // 矫正位置，防止出界或穿墙
  if (piece.x + piece.shape[0].length > COLS) {
    piece.x = COLS - piece.shape[0].length;
  }
  if (piece.x < 0) piece.x = 0;
  if (isCollide(piece)) {
    // 如果旋转后碰撞，则回退
    piece.shape = squareToOriginal(square, h, w);
    piece.x = oldX;
  }
}

function squeezeMatrix(m) {
  // 去除最外侧为全 0 的行列
  let top = 0, bottom = m.length - 1;
  let left = 0, right = m[0].length - 1;
  while (top <= bottom && m[top].every(v => !v)) top++;
  while (bottom >= top && m[bottom].every(v => !v)) bottom--;
  while (left <= right && m.every(row => !row[left])) left++;
  while (right >= left && m.every(row => !row[right])) right--;
  const out = [];
  for (let r = top; r <= bottom; r++) {
    out.push(m[r].slice(left, right + 1));
  }
  return out.length ? out : [[0]];
}
function squareToOriginal(square, h, w) {
  // 将 n*n 的方阵按原 h,w 裁切回去（用于旋转失败回退）
  const res = [];
  for (let r = 0; r < h; r++) {
    res.push(square[r].slice(0, w));
  }
  return res;
}

// ---------- 下落/锁定逻辑 ----------
function drop() {
  if (!currentPiece) return;
  currentPiece.y++;
  if (isCollide(currentPiece)) {
    currentPiece.y--;
    mergePiece(currentPiece);
    clearLines();
    spawnNext();
  }
  dropCounter = 0;
}

function spawnNext() {
  currentPiece = nextPiece || randomPiece();
  nextPiece = randomPiece();
  // 重置变换次数（仅当简单模式有效）
  canSwap = (dropInterval === 800);
  if (canSwap) {
    // swapLimit 从界面读取（start 时已设置），swapCount 初始化为 swapLimit
    // 这里只保持 swapCount 不做变动（startGame 会初始化）
  } else {
    swapCount = 0;
  }
  // 如果新生成的方块一生成就碰撞 -> 游戏结束
  if (isCollide(currentPiece)) {
    gameOver();
  }
  drawNext();
  updateScore();
}

// ---------- 游戏控制 ----------
function startGame() {
  // 初始化参数
  dropInterval = parseInt(document.getElementById("difficulty").value, 10);
  const n = parseInt(document.getElementById("swapLimit").value, 10);
  swapLimit = Number.isInteger(n) && n > 0 ? n : 3;

  board = createMatrix(ROWS, COLS);
  score = 0;
  isStarted = true;
  isPaused = false;
  swapCount = (dropInterval === 800) ? swapLimit : 0;
  canSwap = (dropInterval === 800);

  nextPiece = randomPiece();
  spawnNext();

  scoreboard.style.display = "none";
  updateScore();

  lastTime = performance.now();
  requestAnimationFrame(update);
}

function togglePause() {
  if (!isStarted) return;
  isPaused = !isPaused;
  if (!isPaused) {
    lastTime = performance.now();
    requestAnimationFrame(update);
  }
}

function gameOver() {
  isStarted = false;
  // 显示输入框
  scoreboard.style.display = "block";
  playerNameInput.value = "";
  highscoresDiv.innerText = "";
}

// 保存分数并在 1 秒后自动开始新局
function saveScore() {
  const name = playerNameInput.value.trim() || "匿名";
  saveToLeaderboard(name, score);

  // 延迟重新开始游戏
  setTimeout(() => {
    startGame();
  }, 1000);
}

// ---------- 输入处理 ----------
function handleKey(e) {
  if (!isStarted) return; // 未开始的状态，不响应键盘
  if (isPaused) return;

  const key = e.key;
  if (key === "ArrowLeft") {
    currentPiece.x--;
    if (isCollide(currentPiece)) currentPiece.x++;
  } else if (key === "ArrowRight") {
    currentPiece.x++;
    if (isCollide(currentPiece)) currentPiece.x--;
  } else if (key === "ArrowDown") {
    drop();
  } else if (key === "ArrowUp") {
    rotatePiece(currentPiece);
  } else if (key === " ") {
    // 空格键：仅当为简单模式且还有剩余交换次数时有效
    e.preventDefault();
    if (canSwap && swapCount > 0) {
      // 把当前方块直接替换为一个新的随机方块（下落中可多次替换，直到 swapCount 用尽）
      currentPiece = randomPiece();
      // 保持 x 尽量居中
      currentPiece.x = Math.max(0, Math.min(COLS - currentPiece.shape[0].length, Math.floor((COLS - currentPiece.shape[0].length) / 2)));
      swapCount--;
      updateScore();
      drawNext();
    }
  }
}

// ---------- 更新/渲染循环 ----------
function update(time = 0) {
  if (!isStarted || isPaused) return;
  const delta = time - lastTime;
  lastTime = time;
  dropCounter += delta;
  if (dropCounter > dropInterval) {
    currentPiece.y++;
    if (isCollide(currentPiece)) {
      currentPiece.y--;
      mergePiece(currentPiece);
      clearLines();
      spawnNext();
    }
    dropCounter = 0;
  }

  // 绘制
  context.clearRect(0, 0, COLS, ROWS);
  drawBoard();
  drawGhost(currentPiece);
  drawPiece(currentPiece);

  requestAnimationFrame(update);
}

// ---------- 界面更新 ----------
function updateScore() {
  let text = `分数：${score}`;
  if (canSwap) {
    text += ` | 剩余变换次数：${swapCount}`;
  }
  scorePanel.innerText = text;
}

// 初始化画面（展示下一块空白）
(function init() {
  context.fillStyle = "#000";
  context.fillRect(0, 0, COLS, ROWS);
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  updateScore();
  renderLeaderboard(); // ← 添加这行
})();

// 将用户分数存入 localStorage 并排序保存
function saveToLeaderboard(name, score) {
  const difficulty = getCurrentDifficultyKey();
  const key = `tetris_highscores_${difficulty}`;
  const data = JSON.parse(localStorage.getItem(key)) || [];

  data.push({ name, score });
  data.sort((a, b) => b.score - a.score);
  if (data.length > MAX_LEADERBOARD_ENTRIES) {
    data.length = MAX_LEADERBOARD_ENTRIES;
  }

  localStorage.setItem(key, JSON.stringify(data));
  renderLeaderboard();
}

// 动态渲染排行榜到右侧 HTML 页面
function renderLeaderboard() {
  const difficulties = ["easy", "medium", "hard"];
  const titles = { easy: "简单", medium: "中等", hard: "困难" };
  const container = document.getElementById("leaderboard-content");
  container.innerHTML = "";

  difficulties.forEach(level => {
    const key = `tetris_highscores_${level}`;
    const data = JSON.parse(localStorage.getItem(key)) || [];

    const section = document.createElement("div");
    section.className = "difficulty-section";

    const toggle = document.createElement("div");
    toggle.className = "difficulty-toggle";
    toggle.textContent = `${titles[level]}模式 ▼`;

    const list = document.createElement("ol");
    list.className = "difficulty-list";

    data.forEach(entry => {
      const li = document.createElement("li");
      li.textContent = `${entry.name} - ${entry.score}`;
      list.appendChild(li);
    });

    // 折叠功能
    toggle.addEventListener("click", () => {
      list.classList.toggle("show");
      toggle.textContent = `${titles[level]}模式 ${list.classList.contains("show") ? "▲" : "▼"}`;
    });

    section.appendChild(toggle);
    section.appendChild(list);
    container.appendChild(section);
  });
}
