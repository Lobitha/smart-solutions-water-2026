const scene = document.getElementById('sceneWrap');
const hotspots = document.getElementById('hotspots');
const magnifier = document.getElementById('magnifier');
const inspectLabel = document.getElementById('inspectLabel');
const clueModal = document.getElementById('clueModal');
const finishModal = document.getElementById('finishModal');
const helpModal = document.getElementById('helpModal');
const clueCount = document.getElementById('clueCount');
const timerEl = document.getElementById('timer');
const toast = document.getElementById('toast');
const hintBtn = document.getElementById('hintBtn');
const hintCountEl = document.getElementById('hintCount');
const scorePreview = document.getElementById('scorePreview');

const clues = [
  {id:'shower', x:9.5, y:19.0, w:12.5, h:23.0, title:'Shower left running', text:'Water is flowing while nobody is using the shower. Turning it off avoids unnecessary water use.', tip:'Look inside the bathroom window.'},
  {id:'sink', x:23.5, y:32.0, w:11.5, h:13.0, title:'Dripping sink', text:'The bathroom tap is not fully closed. A small drip can waste water little by little over time.', tip:'Check the sink below the mirror.'},
  {id:'washer', x:14.0, y:45.0, w:13.5, h:30.0, title:'Small laundry load', text:'The washing machine is running with only a few clothes. Using full loads helps save water and energy.', tip:'Look at the washing machine.'},
  {id:'tank', x:67.5, y:16.0, w:9.0, h:22.0, title:'Overflowing tank', text:'Water is spilling from the storage tank. This means treated water is being lost instead of stored.', tip:'Look below the water tank.'},
  {id:'faucet', x:47.0, y:49.0, w:10.5, h:25.0, title:'Leaking outdoor faucet', text:'Water is dripping from the outdoor faucet and forming a puddle. The leak should be repaired.', tip:'Check the faucet near the path.'},
  {id:'sprinkler', x:58.5, y:56.0, w:22.5, h:27.0, title:'Sprinkler wasting water', text:'The sprinkler is spraying far beyond the plants. Water is reaching the path and grass instead of only the root area.', tip:'Watch where the sprinkler sprays.'},
  {id:'hose', x:77.0, y:70.0, w:16.0, h:10.0, markX:84.0, markY:75.0, title:'Leaking hose connection', text:'Water is escaping near the hose connection. A loose connection can waste water while the hose is being used.', tip:'Inspect the green hose connection.'},
  {id:'flowerbed', x:75.0, y:53.0, w:17.0, h:15.0, markX:84.0, markY:64.0, title:'Overwatered flower bed', text:'This area is already soaked, but it is still receiving water. Watering should match the plants’ needs.', tip:'Look for the wet soil near the flowers.'}
];

let found = new Set();
let wrongAreas = [];
let hints = 3;
let score = 0;
const startTime = Date.now();

function getScenePoint(e) {
  const r = scene.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) / r.width * 100,
    y: (e.clientY - r.top) / r.height * 100
  };
}

function inside(item, x, y) {
  return x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h;
}

function showToast(message) {
  toast.textContent = message;
  toast.style.display = 'block';
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.style.display = 'none', 2200);
}

function registerWrong(x, y) {
  // A small wrong-click zone is locked after the first penalty.
  // Clicking the same wrong area again does not remove more points.
  if (wrongAreas.some(a => Math.hypot(x - a.x, y - a.y) < 3.2)) return;
  wrongAreas.push({x, y});
  score -= 25;
  scorePreview.textContent = `${score} pts`;
  showToast('Wrong choice! −25 points. This area is no longer selectable.');
}

function markFound(item) {
  const mark = document.createElement('div');
  mark.className = 'found-mark';
  // Put the check exactly over the center of the discovered problem,
  // rather than covering the whole hitbox.
  mark.style.left = (item.markX ?? (item.x + item.w / 2)) + '%';
  mark.style.top = (item.markY ?? (item.y + item.h / 2)) + '%';
  hotspots.appendChild(mark);
}

function inspectClue(item) {
  if (found.has(item.id)) return;
  found.add(item.id);
  score += 50;
  scorePreview.textContent = `${score} pts`;
  clueCount.textContent = `${found.size} / ${clues.length}`;

  document.getElementById('clueTitle').textContent = item.title;
  document.getElementById('clueText').textContent = item.text;
  document.getElementById('continueBtn').textContent = found.size === clues.length ? 'See final score' : 'Continue investigating';

  markFound(item);
  clueModal.classList.remove('hidden');
}

// The whole scene is clickable. There are no visible target circles.
// Only a small invisible area around each real clue is correct.
scene.addEventListener('click', (e) => {
  if (found.size === clues.length || !clueModal.classList.contains('hidden')) return;

  // Ignore clicks on actual UI controls that happen to sit over the scene.
  if (e.target.closest('button') && !e.target.closest('.hotspot')) return;

  const {x, y} = getScenePoint(e);
  const clue = clues.find(item => !found.has(item.id) && inside(item, x, y));

  if (clue) {
    inspectClue(clue);
  } else {
    registerWrong(x, y);
  }
});

// Invisible geometry used only for hints/accessibility. It never intercepts clicks.
clues.forEach(item => {
  const el = document.createElement('button');
  el.className = 'hotspot clue';
  el.style.left = item.x + '%';
  el.style.top = item.y + '%';
  el.style.width = item.w + '%';
  el.style.height = item.h + '%';
  el.tabIndex = -1;
  el.setAttribute('aria-hidden', 'true');
  hotspots.appendChild(el);
});

function updateTimer() {
  const seconds = Math.floor((Date.now() - startTime) / 1000);
  timerEl.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function finish() {
  const seconds = Math.floor((Date.now() - startTime) / 1000);
  document.getElementById('finalScore').textContent = score;
  document.getElementById('hintsUsed').textContent = 3 - hints;
  document.getElementById('finalTime').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  finishModal.classList.remove('hidden');
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({type:'water-detective-score', score: score, maxScore: 400}, '*');
  }
}

document.getElementById('continueBtn').addEventListener('click', () => {
  clueModal.classList.add('hidden');
  if (found.size === clues.length) finish();
});

document.getElementById('closeClue').addEventListener('click', () => clueModal.classList.add('hidden'));
document.getElementById('againBtn').addEventListener('click', () => {
  // Move directly to Mission 2. The game is normally opened as its own page,
  // so relying only on postMessage left this button without an action.
  window.location.href = '../fix-water-system/index.html';
});
document.getElementById('exitGame').addEventListener('click', () => {
  window.location.href = '../../pages/activities.html';
});
document.getElementById('helpBtn').addEventListener('click', () => helpModal.classList.remove('hidden'));
document.getElementById('closeHelp').addEventListener('click', () => helpModal.classList.add('hidden'));
document.getElementById('startHelp').addEventListener('click', () => helpModal.classList.add('hidden'));
document.getElementById('soundBtn').addEventListener('click', (e) => {
  e.currentTarget.textContent = e.currentTarget.textContent === '🔊' ? '🔇' : '🔊';
});

hintBtn.addEventListener('click', () => {
  if (hints <= 0) {
    showToast('No hints left. Keep searching!');
    return;
  }

  hints--;
  hintCountEl.textContent = hints;
  const remaining = clues.find(item => !found.has(item.id));

  if (remaining) {
    const el = [...document.querySelectorAll('.hotspot.clue')].find(
      x => x.style.left === remaining.x + '%'
    );
    if (el) {
      el.style.outline = '5px solid #ffe45c';
      setTimeout(() => el.style.outline = '', 2500);
    }
    showToast(remaining.tip);
  }
});

setInterval(updateTimer, 1000);
updateTimer();
