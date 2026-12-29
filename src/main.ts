import './ui/styles.css';
import { computeStars } from './core/simulation';
import { GameController, type Snapshot } from './game/controller';
import { mapKeyToAction } from './game/input';
import { getLevelMeta, isLevelUnlocked } from './game/progression';
import { LEVELS } from './levels';
import { queryGameDOM } from './ui/dom';

const dom = queryGameDOM();
const controller = new GameController(dom.canvas);

let helpOpen = false;
let tutorialDismissed = false;

function syncHelpModal(): void {
  dom.helpModal.classList.toggle('hidden', !helpOpen);
  const playing = controller.getScreenState() === 'playing';
  controller.setInputEnabled(playing && !helpOpen);
}

function openHelp(): void {
  helpOpen = true;
  syncHelpModal();
  dom.btnCloseHelp.focus();
}

function closeHelp(): void {
  helpOpen = false;
  syncHelpModal();
  if (controller.getScreenState() === 'playing') {
    dom.canvas.focus();
  }
}

// Header & Navigation controls
dom.btnPause.addEventListener('click', () => {
  if (controller.getScreenState() === 'playing') controller.pauseGame();
  else if (controller.getScreenState() === 'paused') controller.resumeGame();
});
dom.btnLevels.addEventListener('click', () => controller.openLevelSelect());
dom.btnMenu.addEventListener('click', () => controller.openMainMenu());
dom.btnHelp.addEventListener('click', openHelp);
dom.btnCloseTutorial.addEventListener('click', () => {
  tutorialDismissed = true;
  dom.tutorialCard.classList.add('hidden');
});
dom.btnMute.addEventListener('click', () => controller.toggleMute());
dom.btnMotion.addEventListener('click', () => controller.toggleReducedMotion());

// Title Screen & Level Select controls
dom.btnStartPlay.addEventListener('click', () => controller.enterGame());
dom.btnOpenLevelSelect.addEventListener('click', () => controller.openLevelSelect());
dom.btnLevelSelectBack.addEventListener('click', () => controller.openMainMenu());
dom.btnResetProgress.addEventListener('click', () => {
  tutorialDismissed = false;
  controller.resetCampaignProgress();
});
dom.btnTitleHelp.addEventListener('click', openHelp);
dom.btnCloseHelp.addEventListener('click', closeHelp);

// Pause Modal controls
dom.btnResume.addEventListener('click', () => controller.resumeGame());
dom.btnPauseRestart.addEventListener('click', () => controller.resetLevel());
dom.btnPauseLevels.addEventListener('click', () => controller.openLevelSelect());
dom.btnPauseHelp.addEventListener('click', openHelp);
dom.btnPauseMenu.addEventListener('click', () => controller.openMainMenu());

// Gameplay Dock controls
dom.btnUndo.addEventListener('click', () => controller.undo());
dom.btnReset.addEventListener('click', () => controller.resetLevel());
dom.btnHint.addEventListener('click', () => controller.toggleHint());
dom.btnRun.addEventListener('click', () => controller.toggleAutoRun());
dom.btnStep.addEventListener('click', () => controller.doStepTick());
dom.btnRotCCW.addEventListener('click', () => controller.rotateSelected(-1));
dom.btnRotCW.addEventListener('click', () => controller.rotateSelected(1));

// Victory & Game Over Modal controls
dom.btnReplay.addEventListener('click', () => controller.resetLevel());
dom.btnVictoryLevels.addEventListener('click', () => controller.openLevelSelect());
dom.btnNextLevel.addEventListener('click', () => controller.nextLevel());
dom.btnFinalLevels.addEventListener('click', () => controller.openLevelSelect());
dom.btnFinalPlayAgain.addEventListener('click', () => controller.nextLevel());
dom.btnOverMenu.addEventListener('click', () => controller.openMainMenu());
dom.btnOverLevels.addEventListener('click', () => controller.openLevelSelect());
dom.btnOverRetry.addEventListener('click', () => controller.resetLevel());

// Unified keyboard dispatch across all 6 screens (starting, navigation, beam adjustment, commutator flipping)
window.addEventListener('keydown', (e) => {
  // Never hijack OS or browser shortcuts (Ctrl+R, Cmd+L, Alt+Arrow, etc.)
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const action = mapKeyToAction(controller.getScreenState(), e.key, e.shiftKey, helpOpen);
  if (!action) return;

  e.preventDefault();
  switch (action.type) {
    case 'start_game':
      controller.enterGame();
      break;
    case 'open_level_select':
      controller.openLevelSelect();
      break;
    case 'open_main_menu':
      controller.openMainMenu();
      break;
    case 'select_level_delta':
      controller.previewLevelDelta(action.delta);
      break;
    case 'select_level_index':
      if (LEVELS[action.index]) controller.previewLevel(LEVELS[action.index].id);
      break;
    case 'pause':
      controller.pauseGame();
      break;
    case 'resume':
      controller.resumeGame();
      break;
    case 'next_level':
      controller.nextLevel();
      break;
    case 'retry_level':
    case 'reset':
      controller.resetLevel();
      break;
    case 'toggle_help':
      openHelp();
      break;
    case 'close_help':
      closeHelp();
      break;
    case 'toggle_mute':
      controller.toggleMute();
      break;
    case 'rotate':
      controller.rotateSelected(action.delta);
      break;
    case 'select_ring_index': {
      const ring = controller.getSnapshot().level.rings[action.index];
      if (ring) controller.selectRing(ring.id);
      break;
    }
    case 'cycle_ring':
      controller.cycleRingSelection(action.delta);
      break;
    case 'toggle_clutch':
      controller.toggleFirstClutch();
      break;
    case 'toggle_inverter':
      controller.toggleFirstInverter();
      break;
    case 'toggle_gate':
      controller.toggleFirstGate();
      break;
    case 'step_tick':
      controller.doStepTick();
      break;
    case 'toggle_autorun':
      controller.toggleAutoRun();
      break;
    case 'undo':
      controller.undo();
      break;
    case 'toggle_hint':
      controller.toggleHint();
      break;
  }
});

function renderLevelPills(container: HTMLElement, snap: Snapshot): void {
  container.innerHTML = '';
  for (const lvl of LEVELS) {
    const unlocked = isLevelUnlocked(snap.save, lvl.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !unlocked;
    btn.className = `level-pill${lvl.id === snap.level.id ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    const prog = snap.save.levels[lvl.id];
    const stars = prog ? '★'.repeat(prog.stars) + '☆'.repeat(3 - prog.stars) : '';
    btn.innerHTML = unlocked
      ? `<span>${lvl.id}</span>${stars ? `<span class="pill-stars">${stars}</span>` : ''}`
      : `<span>${lvl.id}</span><span aria-hidden="true">🔒</span>`;
    btn.title = unlocked ? `${lvl.id}. ${lvl.title}` : `Clear Level ${lvl.id - 1} to unlock`;
    btn.setAttribute('aria-label', unlocked ? `Level ${lvl.id}: ${lvl.title}` : `Level ${lvl.id} locked`);
    if (unlocked) {
      btn.addEventListener('click', () => controller.selectLevel(lvl.id));
    }
    container.appendChild(btn);
  }
}

function renderLevelGrid(snap: Snapshot): void {
  const { campaign } = snap;
  dom.campaignSummary.textContent = `${campaign.completedCount} / ${campaign.totalLevels} Cleared · ${campaign.totalStars} / ${campaign.maxStars} ★ · ${campaign.completionPct}%`;
  dom.levelGrid.innerHTML = '';
  for (const lvl of LEVELS) {
    const unlocked = isLevelUnlocked(snap.save, lvl.id);
    const meta = getLevelMeta(lvl.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.disabled = !unlocked;
    card.className = `level-card${lvl.id === snap.level.id ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    const prog = snap.save.levels[lvl.id];
    const stars = unlocked
      ? prog
        ? '★'.repeat(prog.stars) + '☆'.repeat(3 - prog.stars)
        : '☆☆☆'
      : '🔒';
    const best = prog
      ? `Best: ${prog.bestMoves}m / ${prog.bestCycles}c`
      : `Par: ${lvl.parMoves}m / ${lvl.parCycles}c`;
    card.innerHTML = `
      <div class="level-card-top">
        <span class="level-card-num">ASTROLABE ${lvl.id}</span>
        <span class="level-card-stars">${stars}</span>
      </div>
      <div class="level-card-title">${lvl.title}</div>
      <div class="level-card-badge">${meta.difficultyLabel} · Tier ${meta.difficultyTier}/5</div>
      <div class="level-card-meta">${unlocked ? `${lvl.rings.length} Rings · ${lvl.detents} Detents · ${best}` : `Clear Level ${lvl.id - 1} to unlock`}</div>
    `;
    if (unlocked) {
      card.addEventListener('click', () => controller.selectLevel(lvl.id));
    }
    dom.levelGrid.appendChild(card);
  }
}

function renderRewardStrip(container: HTMLElement, snap: Snapshot): void {
  container.innerHTML = '';
  const { rewards } = snap;
  if (!rewards) return;
  const shardChip = document.createElement('span');
  shardChip.className = 'reward-chip shards';
  shardChip.textContent = `◆ +${rewards.shardsEarned} Shards`;
  container.appendChild(shardChip);

  for (const badge of rewards.badges) {
    const chip = document.createElement('span');
    chip.className = 'reward-chip';
    chip.textContent = `${badge.icon} ${badge.label}`;
    container.appendChild(chip);
  }
}

function renderUI(snap: Snapshot): void {
  const { screen, level, state, circuit, dcFlow, score, rewards, failure, campaign, tutorial, save, fusesRemaining, maxFuses, pressureRemainingSec } = snap;

  // Screen overlay visibility strictly driven by the 6-state FSM
  const showFinalVictory = screen === 'victory' && Boolean(rewards?.isCampaignVictory);
  dom.titleScreen.classList.toggle('hidden', screen !== 'main_menu');
  dom.levelSelectScreen.classList.toggle('hidden', screen !== 'level_select');
  dom.pauseModal.classList.toggle('hidden', screen !== 'paused');
  dom.victoryModal.classList.toggle('hidden', screen !== 'victory' || showFinalVictory);
  dom.finalVictoryModal.classList.toggle('hidden', !showFinalVictory);
  dom.gameOverModal.classList.toggle('hidden', screen !== 'game_over');
  dom.btnPause.disabled = screen !== 'playing' && screen !== 'paused';
  dom.btnPause.textContent = screen === 'paused' ? 'Resume' : 'Pause';

  if (helpOpen) {
    controller.setInputEnabled(false);
  }

  renderLevelPills(dom.levelPills, snap);
  renderLevelPills(dom.titleLevelList, snap);
  if (screen === 'level_select') {
    renderLevelGrid(snap);
  }

  dom.btnStartPlay.textContent =
    state.moves > 0 || state.cycles > 0 ? 'Resume Orrery' : `Play Level ${level.id}`;

  dom.lvlTitle.textContent = `${level.id}. ${level.title}`;
  dom.lvlSub.textContent = level.subtitle;

  // Level 1 Controlled Tutorial Room checklist card
  if (tutorial.applicable && screen === 'playing' && !tutorialDismissed) {
    dom.tutorialSteps.innerHTML = '';
    for (const step of tutorial.steps) {
      const li = document.createElement('li');
      li.className = `tutorial-step${step.done ? ' done' : step.active ? ' active' : ''}`;
      const mark = step.done ? '✓ ' : step.active ? '▸ ' : '○ ';
      li.innerHTML = `<strong>${mark}${step.title}</strong><span>${step.instruction}</span>`;
      dom.tutorialSteps.appendChild(li);
    }
    dom.tutorialCard.classList.remove('hidden');
  } else {
    dom.tutorialCard.classList.add('hidden');
  }
  dom.pauseLevelName.textContent = `${level.id}. ${level.title} — Clockwork halted`;

  dom.statLevel.textContent = `${level.id} / ${LEVELS.length}`;
  dom.statScore.textContent = score.total.toLocaleString();
  dom.statMoves.textContent = `${state.moves} / ${level.parMoves}`;
  dom.statCycles.textContent = `${state.cycles} / ${level.parCycles}`;

  dom.statFuses.textContent = '●'.repeat(fusesRemaining) + '○'.repeat(maxFuses - fusesRemaining);
  dom.statFuses.className = `stat-val fuse-pips${fusesRemaining <= 1 ? ' low' : ''}`;
  dom.statFuses.setAttribute('aria-label', `${fusesRemaining} of ${maxFuses} fuses intact`);

  if (pressureRemainingSec !== null) {
    const secs = Math.ceil(pressureRemainingSec);
    dom.statPressureWrap.classList.remove('hidden', 'warn', 'crit');
    if (secs <= 10) dom.statPressureWrap.classList.add('crit');
    else if (secs <= 20) dom.statPressureWrap.classList.add('warn');
    dom.statPressure.textContent = `${secs}s`;
  } else {
    dom.statPressureWrap.classList.add('hidden');
  }

  if (dcFlow.status === 'short') {
    dom.statDC.textContent = `${dcFlow.totalCurrentA.toFixed(1)}A SURGE`;
    dom.statDC.className = 'stat-val dc-short';
  } else if (dcFlow.status === 'flowing' || dcFlow.status === 'overload') {
    dom.statDC.textContent = `${dcFlow.totalCurrentA.toFixed(1)}A · ${Math.round(dcFlow.totalPowerW)}W`;
    dom.statDC.className = 'stat-val dc-flow';
  } else {
    dom.statDC.textContent = '0.0A · 0W';
    dom.statDC.className = 'stat-val';
  }

  const statuses = Object.values(circuit.receptorStatus);
  const alignedCount = statuses.filter((s) => s === 'locked').length;
  dom.statRec.textContent = `${alignedCount} / ${statuses.length}`;
  const pctAligned = statuses.length > 0 ? Math.round((alignedCount / statuses.length) * 100) : 0;
  dom.hudProgressFill.style.width = `${pctAligned}%`;

  let badgeText = 'ALIGNING';
  if (screen === 'game_over') {
    badgeText = 'BREAKER TRIPPED';
    dom.statusBadge.className = 'status-badge short';
  } else if (circuit.hasShort) {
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
  dom.boardA11yStatus.textContent = `State ${screen}. Level ${level.id} ${level.title}. ${alignedCount} of ${statuses.length} receptors aligned. ${fusesRemaining} of ${maxFuses} fuses intact. Status: ${badgeText}.`;

  // Contextual Clutch & Commutator buttons
  dom.contextualControls.innerHTML = '';
  for (const link of level.gearLinks) {
    if (!link.clutchable) continue;
    const engaged = state.clutches[link.id] ?? false;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-toggle${engaged ? ' on' : ''}`;
    b.textContent = engaged ? `${link.label}: ON` : `${link.label}: OFF`;
    b.title = 'Toggle clutch (C)';
    b.disabled = screen !== 'playing';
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
    b.disabled = screen !== 'playing';
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', () => controller.doToggleCommutator(comm.id));
    dom.contextualControls.appendChild(b);
  }

  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
  dom.btnMute.setAttribute('aria-pressed', String(save.muted));
  dom.btnMotion.textContent = save.reducedMotion ? 'Still' : 'Motion';
  dom.btnMotion.setAttribute('aria-pressed', String(save.reducedMotion));
  document.body.classList.toggle('reduced-motion', save.reducedMotion);

  const controlsDisabled = screen !== 'playing';
  dom.btnRotCCW.disabled = controlsDisabled;
  dom.btnRotCW.disabled = controlsDisabled;
  dom.btnUndo.disabled = !snap.canUndo;
  dom.btnRun.disabled = controlsDisabled;
  dom.btnRun.textContent = snap.autoRunning ? 'Pause' : 'Run';
  dom.btnStep.disabled = controlsDisabled || state.won;

  if (snap.hintVisible && screen === 'playing') {
    dom.hintBox.textContent = `Hint: ${level.hint}`;
    dom.hintBox.classList.remove('hidden');
  } else {
    dom.hintBox.classList.add('hidden');
  }

  if (snap.toast && screen === 'playing') {
    dom.toastBox.textContent = snap.toast;
    dom.toastBox.className = `toast ${snap.toastKind}`;
  } else {
    dom.toastBox.className = 'toast hidden';
  }

  if (screen === 'victory') {
    const stars = computeStars(level, state);
    if (showFinalVictory) {
      dom.finalWinStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      dom.finalWinLevels.textContent = `${campaign.completedCount} / ${campaign.totalLevels}`;
      dom.finalWinTotalStars.textContent = `${campaign.totalStars} / ${campaign.maxStars}`;
      dom.finalWinShards.textContent = (save.totalShards || 0).toLocaleString();
      renderRewardStrip(dom.finalWinRewards, snap);
    } else {
      dom.winLevelName.textContent = `${level.id}. ${level.title}`;
      dom.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      dom.winScore.textContent = score.total.toLocaleString();
      dom.winMoves.textContent = `${state.moves} / ${level.parMoves}`;
      dom.winCycles.textContent = `${state.cycles} / ${level.parCycles}`;
      dom.winFaults.textContent = String(state.faults);
      renderRewardStrip(dom.winRewards, snap);
      dom.btnNextLevel.textContent = level.id < LEVELS.length ? 'Next Level' : 'Play Again';
    }
  }

  if (screen === 'game_over') {
    dom.gameOverTitle.textContent = failure?.title ?? 'Circuit Breaker Tripped';
    dom.gameOverLevelName.textContent = `${level.id}. ${level.title} — ${failure?.message ?? 'Chamber fault detected.'}`;
    dom.gameOverTip.textContent = failure ? `Tip: ${failure.tip}` : '';
    dom.overMoves.textContent = String(state.moves);
    dom.overCycles.textContent = String(state.cycles);
    dom.overFuses.textContent = `${fusesRemaining} / ${maxFuses}`;
  }
}

controller.subscribe(renderUI);
controller.subscribeRotorReadout((label) => {
  dom.statRotor.textContent = label;
});
controller.subscribeCrystalReadout((label, zone) => {
  dom.statCrystal.textContent = label;
  dom.statCrystal.className = `stat-val ${
    label === 'SHATTERED' || zone === 'danger'
      ? 'crystal-crit'
      : zone === 'caution'
      ? 'crystal-warn'
      : 'crystal-safe'
  }`;
});
