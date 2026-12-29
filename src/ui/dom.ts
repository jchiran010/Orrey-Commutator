/** Typed DOM lookup helper ensuring required HTML5 foundation nodes exist. */
export function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Required HTML element #${id} is missing from index.html`);
  }
  return el as T;
}

export interface GameDOM {
  canvas: HTMLCanvasElement;
  levelPills: HTMLElement;
  titleLevelList: HTMLElement;
  campaignSummary: HTMLElement;
  levelGrid: HTMLElement;
  titleScreen: HTMLElement;
  levelSelectScreen: HTMLElement;
  pauseModal: HTMLElement;
  gameOverModal: HTMLElement;
  lvlTitle: HTMLElement;
  lvlSub: HTMLElement;
  tutorialCard: HTMLElement;
  tutorialSteps: HTMLElement;
  btnCloseTutorial: HTMLButtonElement;
  boardA11yStatus: HTMLElement;
  hintBox: HTMLElement;
  toastBox: HTMLElement;
  statMoves: HTMLElement;
  statCycles: HTMLElement;
  statRec: HTMLElement;
  statFuses: HTMLElement;
  statPressureWrap: HTMLElement;
  statPressure: HTMLElement;
  statDC: HTMLElement;
  statRotor: HTMLElement;
  statusBadge: HTMLElement;
  contextualControls: HTMLElement;
  btnPause: HTMLButtonElement;
  btnLevels: HTMLButtonElement;
  btnMenu: HTMLButtonElement;
  btnHelp: HTMLButtonElement;
  btnMute: HTMLButtonElement;
  btnMotion: HTMLButtonElement;
  btnStartPlay: HTMLButtonElement;
  btnOpenLevelSelect: HTMLButtonElement;
  btnLevelSelectBack: HTMLButtonElement;
  btnResetProgress: HTMLButtonElement;
  btnTitleHelp: HTMLButtonElement;
  btnUndo: HTMLButtonElement;
  btnReset: HTMLButtonElement;
  btnHint: HTMLButtonElement;
  btnRun: HTMLButtonElement;
  btnStep: HTMLButtonElement;
  btnRotCCW: HTMLButtonElement;
  btnRotCW: HTMLButtonElement;
  victoryModal: HTMLElement;
  winLevelName: HTMLElement;
  winStars: HTMLElement;
  winMoves: HTMLElement;
  winCycles: HTMLElement;
  winFaults: HTMLElement;
  btnReplay: HTMLButtonElement;
  btnVictoryLevels: HTMLButtonElement;
  btnNextLevel: HTMLButtonElement;
  pauseLevelName: HTMLElement;
  btnResume: HTMLButtonElement;
  btnPauseRestart: HTMLButtonElement;
  btnPauseLevels: HTMLButtonElement;
  btnPauseHelp: HTMLButtonElement;
  btnPauseMenu: HTMLButtonElement;
  gameOverLevelName: HTMLElement;
  overMoves: HTMLElement;
  overCycles: HTMLElement;
  btnOverMenu: HTMLButtonElement;
  btnOverLevels: HTMLButtonElement;
  btnOverRetry: HTMLButtonElement;
  helpModal: HTMLElement;
  btnCloseHelp: HTMLButtonElement;
}

export function queryGameDOM(): GameDOM {
  return {
    canvas: requireElement<HTMLCanvasElement>('orreryCanvas'),
    levelPills: requireElement<HTMLElement>('levelPills'),
    titleLevelList: requireElement<HTMLElement>('titleLevelList'),
    campaignSummary: requireElement<HTMLElement>('campaignSummary'),
    levelGrid: requireElement<HTMLElement>('levelGrid'),
    titleScreen: requireElement<HTMLElement>('titleScreen'),
    levelSelectScreen: requireElement<HTMLElement>('levelSelectScreen'),
    pauseModal: requireElement<HTMLElement>('pauseModal'),
    gameOverModal: requireElement<HTMLElement>('gameOverModal'),
    lvlTitle: requireElement<HTMLElement>('lvlTitle'),
    lvlSub: requireElement<HTMLElement>('lvlSub'),
    tutorialCard: requireElement<HTMLElement>('tutorialCard'),
    tutorialSteps: requireElement<HTMLElement>('tutorialSteps'),
    btnCloseTutorial: requireElement<HTMLButtonElement>('btnCloseTutorial'),
    boardA11yStatus: requireElement<HTMLElement>('boardA11yStatus'),
    hintBox: requireElement<HTMLElement>('hintBox'),
    toastBox: requireElement<HTMLElement>('toastBox'),
    statMoves: requireElement<HTMLElement>('statMoves'),
    statCycles: requireElement<HTMLElement>('statCycles'),
    statRec: requireElement<HTMLElement>('statRec'),
    statFuses: requireElement<HTMLElement>('statFuses'),
    statPressureWrap: requireElement<HTMLElement>('statPressureWrap'),
    statPressure: requireElement<HTMLElement>('statPressure'),
    statDC: requireElement<HTMLElement>('statDC'),
    statRotor: requireElement<HTMLElement>('statRotor'),
    statusBadge: requireElement<HTMLElement>('statusBadge'),
    contextualControls: requireElement<HTMLElement>('contextualControls'),
    btnPause: requireElement<HTMLButtonElement>('btnPause'),
    btnLevels: requireElement<HTMLButtonElement>('btnLevels'),
    btnMenu: requireElement<HTMLButtonElement>('btnMenu'),
    btnHelp: requireElement<HTMLButtonElement>('btnHelp'),
    btnMute: requireElement<HTMLButtonElement>('btnMute'),
    btnMotion: requireElement<HTMLButtonElement>('btnMotion'),
    btnStartPlay: requireElement<HTMLButtonElement>('btnStartPlay'),
    btnOpenLevelSelect: requireElement<HTMLButtonElement>('btnOpenLevelSelect'),
    btnLevelSelectBack: requireElement<HTMLButtonElement>('btnLevelSelectBack'),
    btnResetProgress: requireElement<HTMLButtonElement>('btnResetProgress'),
    btnTitleHelp: requireElement<HTMLButtonElement>('btnTitleHelp'),
    btnUndo: requireElement<HTMLButtonElement>('btnUndo'),
    btnReset: requireElement<HTMLButtonElement>('btnReset'),
    btnHint: requireElement<HTMLButtonElement>('btnHint'),
    btnRun: requireElement<HTMLButtonElement>('btnRun'),
    btnStep: requireElement<HTMLButtonElement>('btnStep'),
    btnRotCCW: requireElement<HTMLButtonElement>('btnRotCCW'),
    btnRotCW: requireElement<HTMLButtonElement>('btnRotCW'),
    victoryModal: requireElement<HTMLElement>('victoryModal'),
    winLevelName: requireElement<HTMLElement>('winLevelName'),
    winStars: requireElement<HTMLElement>('winStars'),
    winMoves: requireElement<HTMLElement>('winMoves'),
    winCycles: requireElement<HTMLElement>('winCycles'),
    winFaults: requireElement<HTMLElement>('winFaults'),
    btnReplay: requireElement<HTMLButtonElement>('btnReplay'),
    btnVictoryLevels: requireElement<HTMLButtonElement>('btnVictoryLevels'),
    btnNextLevel: requireElement<HTMLButtonElement>('btnNextLevel'),
    pauseLevelName: requireElement<HTMLElement>('pauseLevelName'),
    btnResume: requireElement<HTMLButtonElement>('btnResume'),
    btnPauseRestart: requireElement<HTMLButtonElement>('btnPauseRestart'),
    btnPauseLevels: requireElement<HTMLButtonElement>('btnPauseLevels'),
    btnPauseHelp: requireElement<HTMLButtonElement>('btnPauseHelp'),
    btnPauseMenu: requireElement<HTMLButtonElement>('btnPauseMenu'),
    gameOverLevelName: requireElement<HTMLElement>('gameOverLevelName'),
    overMoves: requireElement<HTMLElement>('overMoves'),
    overCycles: requireElement<HTMLElement>('overCycles'),
    btnOverMenu: requireElement<HTMLButtonElement>('btnOverMenu'),
    btnOverLevels: requireElement<HTMLButtonElement>('btnOverLevels'),
    btnOverRetry: requireElement<HTMLButtonElement>('btnOverRetry'),
    helpModal: requireElement<HTMLElement>('helpModal'),
    btnCloseHelp: requireElement<HTMLButtonElement>('btnCloseHelp'),
  };
}
