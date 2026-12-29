import './ui/styles.css';
import { computeStars } from './core/simulation';
import { GameController, type Snapshot } from './game/controller';
import { LEVELS } from './levels';
import { queryGameDOM } from './ui/dom';

const dom = queryGameDOM();
const controller = new GameController(dom.canvas);

let titleOpen = true;
let helpOpen = false;

function syncOverlayState(): void {
  const modalBlocking = titleOpen || helpOpen;
  controller.setInputEnabled(!modalBlocking);
  dom.titleScreen.classList.toggle('hidden', !titleOpen);
  dom.helpModal.classList.toggle('hidden', !helpOpen);
}

function enterGame(levelId?: number): void {
  if (levelId !== undefined) {
    controller.selectLevel(levelId);
  }
  titleOpen = false;
  helpOpen = false;
  syncOverlayState();
  dom.canvas.focus();
}

function openTitleMenu(): void {
  titleOpen = true;
  helpOpen = false;
  syncOverlayState();
  dom.btnStartPlay.focus();
}

function openHelp(): void {
  helpOpen = true;
  syncOverlayState();
  dom.btnCloseHelp.focus();
}

function closeHelp(): void {
  helpOpen = false;
  syncOverlayState();
  if (!titleOpen) dom.canvas.focus();
}

// Wire topbar & title screen controls
dom.btnMenu.addEventListener('click', openTitleMenu);
dom.btnHelp.addEventListener('click', openHelp);
dom.btnTitleHelp.addEventListener('click', openHelp);
dom.btnCloseHelp.addEventListener('click', closeHelp);
dom.btnStartPlay.addEventListener('click', () => enterGame());
dom.btnMute.addEventListener('click', () => controller.toggleMute());
dom.btnMotion.addEventListener('click', () => controller.toggleReducedMotion());

// Wire dock & modal gameplay controls
dom.btnUndo.addEventListener('click', () => controller.undo());
dom.btnReset.addEventListener('click', () => controller.resetLevel());
dom.btnHint.addEventListener('click', () => controller.toggleHint());
dom.btnRun.addEventListener('click', () => controller.toggleAutoRun());
dom.btnStep.addEventListener('click', () => controller.doStepTick());
dom.btnRotCCW.addEventListener('click', () => controller.rotateSelected(-1));
dom.btnRotCW.addEventListener('click', () => controller.rotateSelected(1));
dom.btnReplay.addEventListener('click', () => controller.resetLevel());
dom.btnNextLevel.addEventListener('click', () => controller.nextLevel());

// Global overlay keyboard shortcuts (Escape, ?, Enter to start from title)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (helpOpen) {
      closeHelp();
      e.preventDefault();
    } else if (!titleOpen) {
      openTitleMenu();
      e.preventDefault();
    }
  } else if (e.key === '?') {
    if (helpOpen) closeHelp();
    else openHelp();
    e.preventDefault();
  } else if (titleOpen && !helpOpen && e.key === 'Enter') {
    enterGame();
    e.preventDefault();
  }
});

function renderLevelPills(container: HTMLElement, snap: Snapshot, closeTitleOnClick: boolean): void {
  container.innerHTML = '';
  for (const lvl of LEVELS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `level-pill${lvl.id === snap.level.id ? ' active' : ''}`;
    const prog = snap.save.levels[lvl.id];
    const stars = prog ? '★'.repeat(prog.stars) + '☆'.repeat(3 - prog.stars) : '';
    btn.innerHTML = `<span>${lvl.id}</span>${stars ? `<span class="pill-stars">${stars}</span>` : ''}`;
    btn.title = `${lvl.id}. ${lvl.title}`;
    btn.setAttribute('aria-label', `Level ${lvl.id}: ${lvl.title}`);
    btn.addEventListener('click', () => {
      if (closeTitleOnClick) enterGame(lvl.id);
      else controller.selectLevel(lvl.id);
    });
    container.appendChild(btn);
  }
}

function renderUI(snap: Snapshot): void {
  const { level, state, circuit, save } = snap;

  renderLevelPills(dom.levelPills, snap, false);
  renderLevelPills(dom.titleLevelList, snap, true);

  dom.btnStartPlay.textContent =
    state.moves > 0 || state.cycles > 0 ? 'Resume Orrery' : `Play Level ${level.id}`;

  dom.lvlTitle.textContent = `${level.id}. ${level.title}`;
  dom.lvlSub.textContent = level.subtitle;

  dom.statMoves.textContent = `${state.moves} / ${level.parMoves}`;
  dom.statCycles.textContent = `${state.cycles} / ${level.parCycles}`;

  const statuses = Object.values(circuit.receptorStatus);
  const alignedCount = statuses.filter((s) => s === 'locked').length;
  dom.statRec.textContent = `${alignedCount} / ${statuses.length}`;

  let badgeText = 'ALIGNING';
  if (circuit.hasShort) {
    badgeText = 'SHORT CLASH';
    dom.statusBadge.className = 'status-badge short';
  } else if (statuses.some((s) => s === 'wrong_polarity')) {
    badgeText = 'WRONG POLARITY';
    dom.statusBadge.className = 'status-badge wrong';
  } else if (circuit.allReceptorsSatisfied) {
    badgeText = state.won ? 'LOCKED' : 'READY — PULSE!';
    dom.statusBadge.className = 'status-badge ready';
  } else {
    dom.statusBadge.className = 'status-badge';
  }
  dom.statusBadge.textContent = badgeText;
  dom.boardA11yStatus.textContent = `Level ${level.id} ${level.title}. ${alignedCount} of ${statuses.length} receptors aligned. Status: ${badgeText}.`;

  // Contextual Clutch & Commutator controls mirrored from canvas
  dom.contextualControls.innerHTML = '';
  for (const link of level.gearLinks) {
    if (!link.clutchable) continue;
    const engaged = state.clutches[link.id] ?? false;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-toggle${engaged ? ' on' : ''}`;
    b.textContent = engaged ? `${link.label}: ON` : `${link.label}: OFF`;
    b.title = 'Toggle clutch (C)';
    b.setAttribute('aria-pressed', String(engaged));
    b.addEventListener('click', () => controller.doToggleClutch(link.id));
    dom.contextualControls.appendChild(b);
  }
  for (const comm of level.commutators) {
    if (comm.locked || comm.mode === 'hub') continue;
    const on = state.commutators[comm.id] ?? false;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-toggle${on ? ' on' : ''}`;
    const shortLabel = comm.mode === 'invert' ? 'Invert ⇄' : 'Gate';
    b.textContent = `${shortLabel}: ${on ? 'ON' : 'OFF'}`;
    b.title = comm.mode === 'invert' ? 'Toggle Inverter (F)' : 'Toggle Gate (G)';
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => controller.doToggleCommutator(comm.id));
    dom.contextualControls.appendChild(b);
  }

  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
  dom.btnMute.setAttribute('aria-pressed', String(save.muted));
  dom.btnMotion.textContent = save.reducedMotion ? 'Still' : 'Motion';
  dom.btnMotion.setAttribute('aria-pressed', String(save.reducedMotion));
  document.body.classList.toggle('reduced-motion', save.reducedMotion);
  dom.btnUndo.disabled = !snap.canUndo;
  dom.btnRun.textContent = snap.autoRunning ? 'Pause' : 'Run';
  dom.btnStep.disabled = state.won;

  if (snap.hintVisible) {
    dom.hintBox.textContent = `Hint: ${level.hint}`;
    dom.hintBox.classList.remove('hidden');
  } else {
    dom.hintBox.classList.add('hidden');
  }

  if (snap.toast) {
    dom.toastBox.textContent = snap.toast;
    dom.toastBox.className = `toast ${snap.toastKind}`;
  } else {
    dom.toastBox.className = 'toast hidden';
  }

  if (state.won) {
    const stars = computeStars(level, state);
    dom.winLevelName.textContent = `${level.id}. ${level.title}`;
    dom.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    dom.winMoves.textContent = `${state.moves} / ${level.parMoves}`;
    dom.winCycles.textContent = `${state.cycles} / ${level.parCycles}`;
    dom.winFaults.textContent = String(state.faults);
    dom.btnNextLevel.textContent = level.id < LEVELS.length ? 'Next Level' : 'Play Again';
    dom.victoryModal.classList.remove('hidden');
  } else {
    dom.victoryModal.classList.add('hidden');
  }
}

syncOverlayState();
controller.subscribe(renderUI);
