import './ui/styles.css';
import { ASSETS } from './assets';
import { computeStars } from './core/simulation';
import { GameController, type Snapshot } from './game/controller';
import { LEVELS } from './levels';

const app = document.getElementById('app');
if (!app) throw new Error('#app root missing');

app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <img class="brand-mark" src="${ASSETS.images.logo}" alt="" aria-hidden="true" />
      <h1 class="brand-title">Orrery Commutator</h1>
    </div>
    <nav class="level-pills" id="levelPills" aria-label="Levels"></nav>
    <div class="header-utils">
      <button class="btn btn-icon" id="btnMute" title="Toggle Audio">🔊</button>
      <button class="btn btn-icon" id="btnMotion" title="Toggle Reduced Motion">Motion</button>
    </div>
  </header>

  <main class="stage">
    <canvas id="orreryCanvas" aria-label="Orrery Commutator puzzle board"></canvas>
    <div class="level-banner">
      <h2 id="lvlTitle"></h2>
      <p id="lvlSub"></p>
    </div>
    <div class="legend-overlay" aria-label="Polarity legend">
      <div class="legend-item"><img class="legend-icon" src="${ASSETS.images.polarityPos}" alt="" /> Amber (+) Source / Receptor</div>
      <div class="legend-item"><img class="legend-icon" src="${ASSETS.images.polarityNeg}" alt="" /> Cyan (−) Inverted / Receptor</div>
      <div class="legend-item"><img class="legend-icon" src="${ASSETS.images.commutator}" alt="" /> Inverter Commutator (⇄)</div>
      <div class="legend-item"><img class="legend-icon" src="${ASSETS.images.capacitor}" alt="" /> Phase Capacitor (Hold)</div>
      <div class="legend-item"><img class="legend-icon" src="${ASSETS.images.clutch}" alt="" /> Gear Clutch (−1:1 / ×2)</div>
      <div class="legend-item"><span class="dot dot-short"></span> Short Circuit Clash</div>
      <div class="legend-item">Drag rings · Click dials · Space pulse</div>
    </div>
    <div class="hint-box hidden" id="hintBox"></div>
    <div class="toast hidden" id="toastBox" role="status" aria-live="polite"></div>
  </main>

  <footer class="dock">
    <div class="telemetry">
      <div class="stat">
        <span class="stat-label">Moves / Par</span>
        <span class="stat-val" id="statMoves">0 / 0</span>
      </div>
      <div class="stat">
        <span class="stat-label">Cycle / Par</span>
        <span class="stat-val" id="statCycles">0 / 0</span>
      </div>
      <div class="stat">
        <span class="stat-label">Receptors</span>
        <span class="stat-val" id="statRec">0 / 0</span>
      </div>
      <span class="status-badge" id="statusBadge">STANDBY</span>
    </div>

    <div class="controls">
      <button class="btn btn-icon" id="btnRotCCW" title="Rotate selected ring CCW (←)">↺</button>
      <button class="btn btn-icon" id="btnRotCW" title="Rotate selected ring CW (→)">↻</button>
      <span id="contextualControls" style="display:inline-flex;gap:6px;"></span>
      <button class="btn" id="btnUndo" title="Undo (Z)">Undo</button>
      <button class="btn" id="btnReset" title="Reset (R)">Reset</button>
      <button class="btn" id="btnHint" title="Hint (H)">Hint</button>
      <button class="btn" id="btnRun" title="Auto Run (P)">Run</button>
      <button class="btn btn-primary" id="btnStep" title="Step Clockwork (Space)">Pulse</button>
    </div>
  </footer>

  <div class="modal-backdrop hidden" id="victoryModal" role="dialog" aria-modal="true">
    <div class="modal-card">
      <h3>Resonance Lock</h3>
      <p class="modal-sub" id="winLevelName"></p>
      <div class="modal-stars" id="winStars"></div>
      <div class="modal-stats">
        <div class="stat"><span class="stat-label">Moves</span><span class="stat-val" id="winMoves"></span></div>
        <div class="stat"><span class="stat-label">Cycles</span><span class="stat-val" id="winCycles"></span></div>
        <div class="stat"><span class="stat-label">Faults</span><span class="stat-val" id="winFaults"></span></div>
      </div>
      <div class="modal-actions">
        <button class="btn" id="btnReplay">Replay</button>
        <button class="btn btn-primary" id="btnNextLevel">Next Level</button>
      </div>
    </div>
  </div>
`;

const canvas = document.getElementById('orreryCanvas') as HTMLCanvasElement;
const controller = new GameController(canvas);

const levelPills = document.getElementById('levelPills')!;
const lvlTitle = document.getElementById('lvlTitle')!;
const lvlSub = document.getElementById('lvlSub')!;
const hintBox = document.getElementById('hintBox')!;
const toastBox = document.getElementById('toastBox')!;
const statMoves = document.getElementById('statMoves')!;
const statCycles = document.getElementById('statCycles')!;
const statRec = document.getElementById('statRec')!;
const statusBadge = document.getElementById('statusBadge')!;
const contextualControls = document.getElementById('contextualControls')!;
const btnMute = document.getElementById('btnMute')!;
const btnMotion = document.getElementById('btnMotion')!;
const btnUndo = document.getElementById('btnUndo') as HTMLButtonElement;
const btnReset = document.getElementById('btnReset')!;
const btnHint = document.getElementById('btnHint')!;
const btnRun = document.getElementById('btnRun')!;
const btnStep = document.getElementById('btnStep') as HTMLButtonElement;
const btnRotCCW = document.getElementById('btnRotCCW')!;
const btnRotCW = document.getElementById('btnRotCW')!;
const victoryModal = document.getElementById('victoryModal')!;
const winLevelName = document.getElementById('winLevelName')!;
const winStars = document.getElementById('winStars')!;
const winMoves = document.getElementById('winMoves')!;
const winCycles = document.getElementById('winCycles')!;
const winFaults = document.getElementById('winFaults')!;
const btnReplay = document.getElementById('btnReplay')!;
const btnNextLevel = document.getElementById('btnNextLevel')!;

btnMute.addEventListener('click', () => controller.toggleMute());
btnMotion.addEventListener('click', () => controller.toggleReducedMotion());
btnUndo.addEventListener('click', () => controller.undo());
btnReset.addEventListener('click', () => controller.resetLevel());
btnHint.addEventListener('click', () => controller.toggleHint());
btnRun.addEventListener('click', () => controller.toggleAutoRun());
btnStep.addEventListener('click', () => controller.doStepTick());
btnRotCCW.addEventListener('click', () => controller.rotateSelected(-1));
btnRotCW.addEventListener('click', () => controller.rotateSelected(1));
btnReplay.addEventListener('click', () => controller.resetLevel());
btnNextLevel.addEventListener('click', () => controller.nextLevel());

function renderUI(snap: Snapshot): void {
  const { level, state, circuit, save } = snap;

  // Level selector pills
  levelPills.innerHTML = '';
  for (const lvl of LEVELS) {
    const btn = document.createElement('button');
    btn.className = `level-pill${lvl.id === level.id ? ' active' : ''}`;
    const prog = save.levels[lvl.id];
    const stars = prog ? '★'.repeat(prog.stars) + '☆'.repeat(3 - prog.stars) : '';
    btn.innerHTML = `<span>${lvl.id}</span>${stars ? `<span class="pill-stars">${stars}</span>` : ''}`;
    btn.title = `${lvl.id}. ${lvl.title}`;
    btn.addEventListener('click', () => controller.selectLevel(lvl.id));
    levelPills.appendChild(btn);
  }

  lvlTitle.textContent = `${level.id}. ${level.title}`;
  lvlSub.textContent = level.subtitle;

  statMoves.textContent = `${state.moves} / ${level.parMoves}`;
  statCycles.textContent = `${state.cycles} / ${level.parCycles}`;

  const statuses = Object.values(circuit.receptorStatus);
  const alignedCount = statuses.filter((s) => s === 'locked').length;
  statRec.textContent = `${alignedCount} / ${statuses.length}`;

  if (circuit.hasShort) {
    statusBadge.textContent = 'SHORT CLASH';
    statusBadge.className = 'status-badge short';
  } else if (statuses.some((s) => s === 'wrong_polarity')) {
    statusBadge.textContent = 'WRONG POLARITY';
    statusBadge.className = 'status-badge wrong';
  } else if (circuit.allReceptorsSatisfied) {
    statusBadge.textContent = state.won ? 'LOCKED' : 'READY — PULSE!';
    statusBadge.className = 'status-badge ready';
  } else {
    statusBadge.textContent = 'ALIGNING';
    statusBadge.className = 'status-badge';
  }

  // Contextual Clutch & Commutator buttons (mirrored from on-canvas controls for accessibility)
  contextualControls.innerHTML = '';
  for (const link of level.gearLinks) {
    if (!link.clutchable) continue;
    const engaged = state.clutches[link.id] ?? false;
    const b = document.createElement('button');
    b.className = `btn btn-toggle${engaged ? ' on' : ''}`;
    b.textContent = engaged ? `${link.label}: ON` : `${link.label}: OFF`;
    b.title = 'Toggle clutch (C)';
    b.addEventListener('click', () => controller.doToggleClutch(link.id));
    contextualControls.appendChild(b);
  }
  for (const comm of level.commutators) {
    if (comm.locked || comm.mode === 'hub') continue;
    const on = state.commutators[comm.id] ?? false;
    const b = document.createElement('button');
    b.className = `btn btn-toggle${on ? ' on' : ''}`;
    const shortLabel = comm.mode === 'invert' ? 'Invert ⇄' : 'Gate';
    b.textContent = `${shortLabel}: ${on ? 'ON' : 'OFF'}`;
    b.title = comm.mode === 'invert' ? 'Toggle Inverter (F)' : 'Toggle Gate (G)';
    b.addEventListener('click', () => controller.doToggleCommutator(comm.id));
    contextualControls.appendChild(b);
  }

  btnMute.textContent = save.muted ? '🔇' : '🔊';
  btnMotion.textContent = save.reducedMotion ? 'Still' : 'Motion';
  btnUndo.disabled = !snap.canUndo;
  btnRun.textContent = snap.autoRunning ? 'Pause' : 'Run';
  btnStep.disabled = state.won;

  if (snap.hintVisible) {
    hintBox.textContent = `Hint: ${level.hint}`;
    hintBox.classList.remove('hidden');
  } else {
    hintBox.classList.add('hidden');
  }

  if (snap.toast) {
    toastBox.textContent = snap.toast;
    toastBox.className = `toast ${snap.toastKind}`;
  } else {
    toastBox.className = 'toast hidden';
  }

  if (state.won) {
    const stars = computeStars(level, state);
    winLevelName.textContent = `${level.id}. ${level.title}`;
    winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    winMoves.textContent = `${state.moves} / ${level.parMoves}`;
    winCycles.textContent = `${state.cycles} / ${level.parCycles}`;
    winFaults.textContent = String(state.faults);
    btnNextLevel.textContent = level.id < LEVELS.length ? 'Next Level' : 'Play Again';
    victoryModal.classList.remove('hidden');
  } else {
    victoryModal.classList.add('hidden');
  }
}

controller.subscribe(renderUI);
