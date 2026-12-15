const $ = selector => document.querySelector(selector);
const board = $('canvas'), ctx = board.getContext('2d'), button = $('button');
const W = 21, N = W * 17, center = 178;
const cells = Array.from({length:N}, (_,i) => i);
const food = new Map();
let days, nextDays, deck, snake, direction, turns, score, level, timer, state;
let best = 0, previousBest = 0;
try { best = Number(localStorage.snakeBest) || 0; } catch {}
$('#best').textContent = best;

function valid(rows) {
  return Array.isArray(rows) && rows.length >= 350 && rows.length <= 367 &&
    rows.every(d => /^\d{4}-\d\d-\d\d$/.test(d.date) && Number.isInteger(d.count) &&
      d.count >= 0 && Number.isInteger(d.level) && d.level >= 0 && d.level <= 4) &&
    rows.some(d => d.count);
}

async function refresh() {
  const today = new Date().toISOString().slice(0,10);
  let saved;
  try { saved = JSON.parse(localStorage.snakeDays); } catch {}
  function accept(rows, label) {
    nextDays = {rows, label};
    if (!state || state === 'ready') reset();
  }
  if (valid(saved?.rows)) {
    accept(saved.rows, 'GitHub');
    if (saved.day === today) return;
  }
  if (!nextDays) {
    try {
      const rows = await (await fetch('days.json')).json();
      if (valid(rows)) accept(rows, 'Snapshot');
    } catch {}
  }
  try {
    const response = await fetch('https://github-contributions-api.jogruber.de/v4/jasrasr?y=last',
      {signal:AbortSignal.timeout(8000),referrerPolicy:'no-referrer'});
    const {contributions:rows} = await response.json();
    if (!valid(rows)) throw Error();
    accept(rows, 'GitHub');
    localStorage.snakeDays = JSON.stringify({day:today, rows});
  } catch {
    if (!nextDays) button.textContent = 'Reload to retry';
  }
}

function spawn(at) {
  const free = cells.filter(i => !food.has(i) && !snake.includes(i));
  if (!free.length || !deck.length) return;
  const pick = Math.floor(Math.random()*deck.length);
  food.set(at ?? free[Math.floor(Math.random()*free.length)], deck.splice(pick,1)[0]);
}

function reset() {
  clearTimeout(timer);
  days = nextDays.rows;
  $('#source').textContent = nextDays.label + ' · ' + days[0].date + ' — ' + days.at(-1).date;
  deck = days.filter(d => d.count);
  snake = [center, center-1, center-2];
  direction = 1;
  turns = [];
  previousBest = best;
  score = 0;
  level = 1;
  food.clear();
  spawn(center+4);
  for (let i=1;i<18;i++) spawn();
  state = 'ready';
  button.disabled = false;
  button.textContent = '▶ Start game';
  $('#status').textContent = 'Eat green days for points. Avoid walls and your tail.';
  draw();
}

function draw() {
  ctx.clearRect(0,0,840,680);
  function square(i,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(i%W*40+3,Math.floor(i/W)*40+3,34,34,6);
    ctx.fill();
  }
  for (const i of cells) square(i,'#222e41');
  for (const [i,d] of food) square(i,['#14864c','#159957','#16b864','#29d77b','#80fa98'][d.level]);
  snake.forEach((i,n) => square(i,n ? '#22caae' : '#42edff'));
  ctx.fillStyle = '#081423';
  for (const side of [-1,1]) {
    const x = Math.abs(direction) === 1 ? direction*6 : side*8;
    const y = Math.abs(direction) === W ? Math.sign(direction)*6 : side*8;
    ctx.fillRect(snake[0]%W*40+16+x,Math.floor(snake[0]/W)*40+16+y,8,8);
  }
  $('#score').textContent = score;
  $('#level').textContent = level;
  $('#best').textContent = best;
}

function finish(message) {
  state = 'over';
  button.textContent = '↻ Play again';
  $('#status').textContent = message + ' · Score ' + score;
  recordRun();
}

function schedule() {
  timer = setTimeout(step, Math.max(85,245-(level-1)*20));
}

function step() {
  direction = turns.shift() ?? direction;
  const head = snake[0], next = head + direction;
  if (next < 0 || next >= N || Math.abs(next%W-head%W)>1) return finish('Hit the wall');
  const day = food.get(next);
  if (snake.slice(0,day ? snake.length : -1).includes(next)) return finish('Caught your tail');
  if (!day) snake.pop();
  snake.unshift(next);
  if (day) {
    food.delete(next);
    score += day.count;
    level = 1 + Math.floor((snake.length-3)/4);
    $('#status').textContent = day.date + ' · +' + day.count + ' contributions';
    if (score > best) {
      best = score;
      try { localStorage.snakeBest = best; } catch {}
    }
    spawn();
  }
  draw();
  if (!food.size) return finish('Year cleared!');
  schedule();
}

function toggle() {
  if (!state) return;
  if (state === 'running') {
    clearTimeout(timer);
    state = 'paused';
    button.textContent = '▶ Resume';
    return;
  }
  if (state === 'over') reset();
  document.querySelector('#submitScore').hidden = true;
  state = 'running';
  button.textContent = 'Ⅱ Pause';
  schedule();
}
button.onclick = toggle;
function steer(d) {
  if (state === 'ready') toggle();
  if (state !== 'running' || turns.length >= 2) return;
  if (Math.abs(turns.at(-1) ?? direction) !== Math.abs(d)) turns.push(d);
}
const keys = {arrowup:-W,w:-W,arrowdown:W,s:W,arrowright:1,d:1,arrowleft:-1,a:-1};
document.addEventListener('keydown',e => {
  if (e.target.closest('input,form,details')) return;
  if (e.ctrlKey || e.metaKey || e.altKey || !state) return;
  const key = e.key.toLowerCase();
  if (!(key in keys) && key !== ' ' && key !== 'r') return;
  e.preventDefault();
  if (e.repeat) return;
  if (key === ' ') toggle();
  else if (key === 'r') { reset(); toggle(); }
  else steer(keys[key]);
});
let start;
board.onpointerdown = e => {
  board.setPointerCapture(e.pointerId);
  start = e;
};
board.onpointermove = e => {
  if (!start || start.pointerId !== e.pointerId) return;
  const x = e.clientX-start.clientX, y = e.clientY-start.clientY;
  if (Math.max(Math.abs(x),Math.abs(y)) < 16) return;
  steer(Math.abs(x)>Math.abs(y) ? Math.sign(x) : W*Math.sign(y));
  start = e;
};
board.onpointerup = board.onpointercancel = () => start = null;
document.addEventListener('visibilitychange',() => {
  if (document.hidden && state === 'running') toggle();
  if (!document.hidden) refresh();
});
refresh();
setInterval(refresh,3600000);
