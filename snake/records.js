const endpoint = null; // Enable after confirming the public API deployment.
let runs = [], savedOK = true, shared = [], pending = false;
try {
  runs = JSON.parse(localStorage.snakeRuns || '[]');
  if (!Array.isArray(runs)) throw Error();
} catch { runs = []; savedOK = false; }

function saveRuns() {
  try {
    if (savedOK) localStorage.snakeRuns = JSON.stringify(runs);
  } catch { savedOK = false; }
  if (!savedOK) $('#warning').textContent = 'Storage unavailable. New results last only for this page session.';
}

function showTable(id, rows) {
  const body = $(id);
  body.replaceChildren();
  rows.forEach((r,i) => {
    const tr = body.insertRow();
    const date = r.date ? new Date(r.date).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'}) : 'First run · time unknown';
    const values = [i+1,r.score,r.level,date];
    if (id === '#world') values.splice(1,0,r.name);
    else values.splice(3,0,r.length ?? '—');
    for (const value of values) tr.insertCell().textContent = value;
  });
}

function personal() {
  let total=0, longest=0, high=0;
  for (const run of runs) {
    total += run.score;
    longest = Math.max(longest, run.length || 0);
    high = Math.max(high, run.level);
  }
  $('#games').textContent = runs.length;
  $('#points').textContent = total.toLocaleString();
  $('#average').textContent = runs.length ? (total/runs.length).toFixed(1) : '—';
  $('#highest').textContent = high || '—';
  $('#longest').textContent = longest || '—';
  showTable('#top', [...runs].reverse().sort((a,b)=>b.score-a.score).slice(0,10));
  $('#historyCount').textContent = 'All scores ('+runs.length+')';
  if ($('#archive').open) showTable('#history',[...runs].reverse());
  $('#empty').hidden = !!runs.length;
}
$('#archive').ontoggle = personal;

function recordRun() {
  const run = {score, level, length:snake.length, date:new Date().toISOString()};
  runs.push(run);
  saveRuns();
  personal();
  if (score > previousBest) {
    $('#status').textContent = '🏆 New personal best! ' + score + ' points';
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('#status').animate([{transform:'scale(.85)'},{transform:'scale(1.12)',color:'#ffda69'},{transform:'scale(1)'}],{duration:850});
  }
  offer(run);
}

function offer(run) {
  $('#submitScore').hidden = !endpoint || !run.score || !!run.sent;
  $('#postLabel').textContent = 'Post '+run.score+' points publicly';
  $('#postMessage').textContent = '';
}

async function leaderboard(run, name) {
  if (pending) return;
  pending = true;
  $('#send').disabled = $('#refresh').disabled = true;
  const message = run ? $('#postMessage') : $('#connection');
  message.textContent = run ? 'Submitting…' : 'Loading…';
  try {
    const options = {signal:AbortSignal.timeout(9000),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'};
    if (run) Object.assign(options,{method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name, score:run.score, level:run.level, id:run.id})});
    const response = await fetch(endpoint,options);
    if (!response.ok) throw Error(response.status);
    shared = (await response.json()).scores;
    showTable('#world',shared);
    $('#connection').textContent = shared.length ? '' : 'No public scores yet.';
    if (run) {
      run.sent = true;
      saveRuns();
      if (runs.at(-1) === run) {
        $('#submitScore').hidden = true;
        message.textContent = shared.some(r=>r.name===name && r.score===run.score)
          ? 'Score on the global board!' : 'Score below the global top 10.';
      }
    }
  } catch (e) {
    message.textContent = e.message === '429' ? 'Please wait a minute before posting again.' :
      run ? 'Could not post. Your personal results are unchanged.' : 'Global scores unavailable. Try Refresh.';
  } finally {
    pending = false;
    $('#send').disabled = $('#refresh').disabled = false;
  }
}
$('#refresh').onclick = () => leaderboard();
$('#submitScore').onsubmit = e => {
  e.preventDefault();
  const run = runs.at(-1);
  if (!run || run.sent || pending) return;
  run.id ||= crypto.randomUUID();
  saveRuns();
  leaderboard(run,$('#initials').value.toUpperCase());
};

if ((best === 983 && !runs.length || location.hash === '#first-run-983') && !runs.some(r=>r.imported)) {
  runs.unshift({score:983,level:18,date:null,length:null,imported:true});
  best = Math.max(best,983);
  $('#best').textContent = best;
  saveRuns();
  try {localStorage.snakeBest = best;} catch {}
}
if (state === 'ready') previousBest = best;
if (location.hash === '#first-run-983') history.replaceState(null,'',location.pathname);
personal();
if (runs.length) offer(runs.at(-1));
if (endpoint) leaderboard();
else document.querySelector('#globalBoard').hidden = true;
