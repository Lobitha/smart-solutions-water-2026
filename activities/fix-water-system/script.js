const SIZE = 20;
const MIN_PATH_LENGTH = 200;
const boardEl = document.getElementById('board');
const movesEl = document.getElementById('moves');
const timeEl = document.getElementById('time');
const message = document.getElementById('message');
const finishBtn = document.getElementById('finish');

let cells = [];
let moves = 0;
let started = Date.now();
let timer = null;
let zoom = 44;
let solved = false;

// Directions: 0 = up, 1 = right, 2 = down, 3 = left.
const DIRS = [[0,-1],[1,0],[0,1],[-1,0]];
const OPP = [2,3,0,1];

function key(r, c) { return r * SIZE + c; }

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// Creates a spanning tree. Because it is a tree, there is exactly one
// connection path between the blue tank and green house in the solved board.
// We regenerate until that unique path is long enough to make the mission
// meaningfully longer than the first version.
function treePathLength(conn) {
  const target = SIZE * SIZE - 1;
  const parent = new Int32Array(SIZE * SIZE);
  parent.fill(-1);
  const queue = [0];
  parent[0] = 0;
  let head = 0;

  while (head < queue.length) {
    const i = queue[head++];
    if (i === target) break;
    const mask = conn[i];
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    for (let d = 0; d < 4; d++) {
      if (!mask[d]) continue;
      const nr = r + DIRS[d][1];
      const nc = c + DIRS[d][0];
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
      const n = key(nr, nc);
      if (parent[n] !== -1) continue;
      parent[n] = i;
      queue.push(n);
    }
  }

  let length = 1;
  let cur = target;
  while (cur !== 0 && parent[cur] !== -1) {
    cur = parent[cur];
    length++;
  }
  return length;
}

function generateTree() {
  const conn = Array.from({ length: SIZE * SIZE }, () => [false, false, false, false]);
  const seen = new Set([0]);
  const stack = [0];

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const r = Math.floor(cur / SIZE);
    const c = cur % SIZE;
    const options = [];

    for (let d = 0; d < 4; d++) {
      const nr = r + DIRS[d][1];
      const nc = c + DIRS[d][0];
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
        const n = key(nr, nc);
        if (!seen.has(n)) options.push([d, n]);
      }
    }

    if (!options.length) {
      stack.pop();
      continue;
    }

    const [d, n] = options[Math.floor(Math.random() * options.length)];
    conn[cur][d] = true;
    conn[n][OPP[d]] = true;
    seen.add(n);
    stack.push(n);
  }

  return conn;
}

function shapeFromMask(mask) {
  const count = mask.filter(Boolean).length;
  if (count === 1) return 'end';
  if (count === 2) {
    if (mask[0] && mask[2]) return 'straightV';
    if (mask[1] && mask[3]) return 'straightH';
    return 'corner';
  }
  if (count === 3) return 'tee';
  return 'cross';
}

function pathForShape(shape) {
  switch (shape) {
    case 'end':
      return '<path d="M50 50 L50 8" />';
    case 'straightV':
      return '<path d="M50 5 L50 95" />';
    case 'straightH':
      return '<path d="M5 50 L95 50" />';
    case 'corner':
      return '<path d="M50 95 L50 50 L95 50" />';
    case 'tee':
      return '<path d="M50 95 L50 50 L5 50 M50 50 L95 50" />';
    case 'cross':
      return '<path d="M50 5 L50 95 M5 50 L95 50" />';
    default:
      return '';
  }
}

function lineForDir(d) {
  const points = {
    0: 'M50 50 L50 5',
    1: 'M50 50 L95 50',
    2: 'M50 50 L50 95',
    3: 'M50 50 L5 50'
  };
  return points[d];
}

function shapeSvg(mask, flowMask) {
  const baseLines = [];
  const flowLines = [];
  for (let d = 0; d < 4; d++) {
    if (mask[d]) baseLines.push(`<path d="${lineForDir(d)}" />`);
    if (flowMask && flowMask[d]) flowLines.push(`<path d="${lineForDir(d)}" />`);
  }
  const base = baseLines.join('');
  const flowing = flowLines.join('');
  return `
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#07364b" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" opacity="0.55">${base}</g>
      <g fill="none" stroke="#bcecf5" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">${base}</g>
      <circle cx="50" cy="50" r="6" fill="#bcecf5" />
      ${flowing ? `<g fill="none" stroke="#44d9f5" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)">${flowing}</g><circle cx="50" cy="50" r="6" fill="#44d9f5" />` : ''}
      <defs><filter id="glow"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    </svg>`;
}

function currentMask(cell) {
  let m = cell.base.slice();
  for (let k = 0; k < cell.rot; k++) {
    m = [m[3], m[0], m[1], m[2]];
  }
  return m;
}

function flood() {
  cells.forEach(cell => { cell.flow = false; cell.flowMask = [false, false, false, false]; });

  const queue = [0];
  const seen = new Set([0]);

  while (queue.length) {
    const i = queue.shift();
    const cell = cells[i];
    cell.flow = true;

    const mask = currentMask(cell);
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;

    for (let d = 0; d < 4; d++) {
      if (!mask[d]) continue;
      const nr = r + DIRS[d][1];
      const nc = c + DIRS[d][0];
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;

      const n = key(nr, nc);
      const neighborMask = currentMask(cells[n]);
      if (neighborMask[OPP[d]]) {
        // Only the actual connected segment turns blue.
        cell.flowMask[d] = true;
        cells[n].flowMask[OPP[d]] = true;
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
  }

  return seen.has(SIZE * SIZE - 1);
}

function render() {
  boardEl.style.setProperty('--cell', `${zoom}px`);
  boardEl.innerHTML = '';

  cells.forEach((cell, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cell';
    if (cell.flow) el.classList.add('flow');
    if (i === 0) el.classList.add('source');
    if (i === SIZE * SIZE - 1) el.classList.add('target');

    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    el.setAttribute('aria-label', `Pipe ${r + 1}, ${c + 1}. Click to rotate.`);
    el.innerHTML = shapeSvg(currentMask(cell), cell.flowMask);
    el.addEventListener('click', () => rotate(i));
    boardEl.appendChild(el);
  });
}

function rotate(i) {
  if (solved) return;
  cells[i].rot = (cells[i].rot + 1) % 4;
  moves++;
  movesEl.textContent = moves;

  const done = flood();
  render();

  if (done) {
    solved = true;
    finishBtn.disabled = false;
    message.textContent = 'Good! The water is flowing. You can finish the mission.';
  } else {
    message.textContent = 'Rotate the pipes to connect the water.';
  }
}

function fmt(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function tick() {
  timeEl.textContent = fmt(Math.floor((Date.now() - started) / 1000));
}

function newGame() {
  clearInterval(timer);
  started = Date.now();
  moves = 0;
  solved = false;
  finishBtn.disabled = true;
  message.textContent = 'Start at the blue tank and connect the water to the house.';

  // Make the unique source-to-house route long. This prevents a lucky
  // two-minute solution caused by a short path across the board.
  let conn;
  let pathLength = 0;
  let attemptsToBuild = 0;
  do {
    conn = generateTree();
    pathLength = treePathLength(conn);
    attemptsToBuild++;
  } while (pathLength < MIN_PATH_LENGTH && attemptsToBuild < 120);

  cells = conn.map(base => ({
    base,
    shape: shapeFromMask(base),
    rot: Math.floor(Math.random() * 4),
    flow: false,
    flowMask: [false, false, false, false]
  }));

  // Avoid accidentally starting already solved. Keep the generated board random.
  let attempts = 0;
  while (flood() && attempts < 50) {
    cells.forEach(cell => { cell.rot = Math.floor(Math.random() * 4); });
    attempts++;
  }

  flood();
  render();
  movesEl.textContent = '0';
  timeEl.textContent = '00:00';
  timer = setInterval(tick, 1000);
}

function finish() {
  if (!solved) return;
  const elapsed = Math.floor((Date.now() - started) / 1000);
  const score = Math.max(50, Math.round(500 - moves * 1.2 - elapsed * 0.7));
  localStorage.setItem('waterGame2Score', String(score));

  if (parent !== window) {
    parent.postMessage({ type: 'water-pipes-score', score }, '*');
  }

  document.getElementById('finalScore').textContent = score;
  document.getElementById('win').classList.remove('hidden');
  clearInterval(timer);
}

document.getElementById('zoomIn').addEventListener('click', () => {
  zoom = Math.min(64, zoom + 4);
  render();
});

document.getElementById('zoomOut').addEventListener('click', () => {
  zoom = Math.max(28, zoom - 4);
  render();
});

document.getElementById('newGame').addEventListener('click', newGame);
document.getElementById('exitGame').addEventListener('click', () => {
  window.location.href = '../../pages/activities.html';
});
finishBtn.addEventListener('click', finish);

document.getElementById('back').addEventListener('click', () => {
  if (parent !== window) {
    parent.postMessage({ type: 'water-pipes-next' }, '*');
  } else {
    location.href = '../../pages/activities.html';
  }
});

newGame();
