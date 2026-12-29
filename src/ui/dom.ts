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
  titleScreen: HTMLElement;
  lvlTitle: HTMLElement;
  lvlSub: HTMLElement;
  boardA11yStatus: HTMLElement;
  hintBox: HTMLElement;
  toastBox: HTMLElement;
  statMoves: HTMLElement;
  statCycles: HTMLElement;
  statRec: HTMLElement;
  statusBadge: HTMLElement;
  contextualControls: HTMLElement;
  btnMenu: HTMLButtonElement;
  btnHelp: HTMLButtonElement;
  btnMute: HTMLButtonElement;
  btnMotion: HTMLButtonElement;
  btnStartPlay: HTMLButtonElement;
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
  btnNextLevel: HTMLButtonElement;
  helpModal: HTMLElement;
  btnCloseHelp: HTMLButtonElement;
}

export function queryGameDOM(): GameDOM {
  return {
    canvas: requireElement<HTMLCanvasElement>('orreryCanvas'),
    levelPills: requireElement<HTMLElement>('levelPills'),
    titleLevelList: requireElement<HTMLElement>('titleLevelList'),
    titleScreen: requireElement<HTMLElement>('titleScreen'),
    lvlTitle: requireElement<HTMLElement>('lvlTitle'),
    lvlSub: requireElement<HTMLElement>('lvlSub'),
    boardA11yStatus: requireElement<HTMLElement>('boardA11yStatus'),
    hintBox: requireElement<HTMLElement>('hintBox'),
    toastBox: requireElement<HTMLElement>('toastBox'),
    statMoves: requireElement<HTMLElement>('statMoves'),
    statCycles: requireElement<HTMLElement>('statCycles'),
    statRec: requireElement<HTMLElement>('statRec'),
    statusBadge: requireElement<HTMLElement>('statusBadge'),
    contextualControls: requireElement<HTMLElement>('contextualControls'),
    btnMenu: requireElement<HTMLButtonElement>('btnMenu'),
    btnHelp: requireElement<HTMLButtonElement>('btnHelp'),
    btnMute: requireElement<HTMLButtonElement>('btnMute'),
    btnMotion: requireElement<HTMLButtonElement>('btnMotion'),
    btnStartPlay: requireElement<HTMLButtonElement>('btnStartPlay'),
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
    btnNextLevel: requireElement<HTMLButtonElement>('btnNextLevel'),
    helpModal: requireElement<HTMLElement>('helpModal'),
    btnCloseHelp: requireElement<HTMLButtonElement>('btnCloseHelp'),
  };
}
