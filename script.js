/* ================================================
   TIC TAC TOE — PREMIUM EDITION  |  script.js
   ================================================ */

/* ── MOBILE BOARD SIZING ──
   Measures actual available height after header + player cards + buttons
   and sets the board to be a perfect square that fits without overflow.
*/
function fitBoardToScreen() {
  if (window.innerWidth > 820) return; // desktop: CSS handles it

  const header      = document.querySelector('header');
  const players     = document.getElementById('mobilePlayers');
  const buttons     = document.getElementById('startButtons');
  const boardSec    = document.querySelector('.board-section');
  const container   = document.getElementById('gameContainer');

  if (!header || !players || !buttons || !boardSec || !container) return;

  const mainStyle   = getComputedStyle(document.getElementById('mainArea'));
  const mainPadTop  = parseFloat(mainStyle.paddingTop)    || 0;
  const mainPadBot  = parseFloat(mainStyle.paddingBottom) || 0;
  const gap         = parseFloat(mainStyle.gap)           || 10;

  const headerH  = header.getBoundingClientRect().height;
  const playersH = players.getBoundingClientRect().height;
  const buttonsH = buttons.getBoundingClientRect().height;
  const viewH    = window.innerHeight;

  // Available height for the board square
  const available = viewH - headerH - mainPadTop - mainPadBot
                  - playersH - buttonsH - (gap * 2);

  // Board size = smaller of available height vs usable width
  const mainPadLeft  = parseFloat(mainStyle.paddingLeft)  || 12;
  const mainPadRight = parseFloat(mainStyle.paddingRight) || 12;
  const availableW   = window.innerWidth - mainPadLeft - mainPadRight;

  const size = Math.floor(Math.min(available, availableW));

  container.style.width  = size + 'px';
  container.style.height = size + 'px';
}

// Run on load and on resize/orientation change
window.addEventListener('DOMContentLoaded', () => {
  fitBoardToScreen();
  // Re-run after fonts/layout settle
  setTimeout(fitBoardToScreen, 100);
});
window.addEventListener('resize', fitBoardToScreen);
window.addEventListener('orientationchange', () => setTimeout(fitBoardToScreen, 200));

/* ── PARTICLES ── */
(function () {
  const c = document.getElementById('particles');
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const sz = Math.random() * 2.5 + 1;
    p.style.cssText = `left:${Math.random()*100}vw;width:${sz}px;height:${sz}px;
      animation-duration:${Math.random()*16+10}s;animation-delay:${Math.random()*14}s;`;
    c.appendChild(p);
  }
})();

/* ── WIN PATTERNS ── */
const WIN_PATTERNS = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6]
];

/* ── STATE ── */
let gameMode      = '';   // 'pvp' | 'ai'
let gameRunning   = false;
let filledBox     = [];
let filledCircle  = [];   // player 1 (circle) indices
let filledCross   = [];   // player 2 (cross) indices
let currentTurn   = 'circle'; // 'circle' (p1) | 'cross' (p2/AI)
let win           = false;
let aiEnabled     = false;
let resultTimeout = null;  // track pending result popup
let aiTimeout     = null;  // track pending AI move
let activeEditCard = 0;   // 0 = none, 1 = player1, 2 = player2
let ignoreDocumentClick = false; // skip the first bubbled click after AI start

/* ── DOM REFS ── */
const $ = id => document.getElementById(id);

const gameContainer = $('gameContainer');
const startButtons  = $('startButtons');
const btnPlayNow    = $('btnPlayNow');
const btnPlayAI    = $('btnPlayAI');
const turnNameEl    = $('turnName');
const overlay       = $('overlay');
const resultImg     = $('resultImg');
const resultLabel   = $('resultLabel');
const resultName    = $('resultName');
const btnPlayAgain  = $('btnPlayAgain');
const btnReset      = $('btnReset');

// Desktop player cards
const card1       = $('card1'), card2 = $('card2');
const avatar1     = $('avatar1'), avatar2 = $('avatar2');
const fields1     = $('fields1'), fields2 = $('fields2');
const locked1     = $('locked1'), locked2 = $('locked2');
const lockedName1 = $('lockedName1'), lockedName2 = $('lockedName2');
const lockedGender1= $('lockedGender1'),lockedGender2= $('lockedGender2');
const editBtn1    = $('editBtn1'), editBtn2 = $('editBtn2');
const p1Name     = $('p1Name'), p2Name = $('p2Name');
const p1Gender    = $('p1Gender'), p2Gender = $('p2Gender');

// Mobile cards
const mCard1 = $('mCard1'), mCard2 = $('mCard2');
const mName1 = $('mName1'), mName2 = $('mName2');
const mDot1  = $('mDot1'),  mDot2  = $('mDot2');

/* ── HELPERS ── */
function getP1Name() { return (p1Name.value.trim() || mName1.value.trim() || 'Player 1'); }
function getP2Name() { return (p2Name.value.trim() || mName2.value.trim() || 'Player 2'); }

// Sync desktop ↔ mobile name inputs
p1Name.addEventListener('input', () => { mName1.value = p1Name.value; });
p2Name.addEventListener('input', () => { mName2.value = p2Name.value; });
mName1.addEventListener('input', () => { p1Name.value = mName1.value; });
mName2.addEventListener('input', () => { p2Name.value = mName2.value; });

function setTurnBadge(text) { turnNameEl.textContent = text; }

function highlightCard(who) { // 'circle' | 'cross' | ''
  card1.classList.toggle('active-turn', who === 'circle');
  card2.classList.toggle('active-turn', who === 'cross');
  mCard1.classList.toggle('active-turn', who === 'circle');
  mCard2.classList.toggle('active-turn', who === 'cross');
  mDot1.classList.toggle('on', who === 'circle');
  mDot2.classList.toggle('on', who === 'cross');
}

/* Set avatar image based on gender */
function setAvatarPhoto(avatarEl, gender) {
  if (!gender) return;
  avatarEl.style.backgroundImage = gender === 'Male' ? "url('images/boy.png')" : "url('images/girl.png')";
  avatarEl.style.backgroundSize   = 'cover';
  avatarEl.style.backgroundPosition = 'center top';
  avatarEl.classList.add('has-photo');
}

/* Gender change → instant avatar update */
p1Gender.addEventListener('change', () => setAvatarPhoto(avatar1, p1Gender.value));
p2Gender.addEventListener('change', () => {
  if (!aiEnabled) setAvatarPhoto(avatar2, p2Gender.value);
});

/* Lock a card to display mode */
function lockCard(who) {
  if (who === 1) {
    const name   = getP1Name();
    const gender = p1Gender.value || '—';
    lockedName1.textContent   = name;
    lockedGender1.textContent = gender;
    fields1.style.display = 'none';
    locked1.style.display = 'flex';
    if (p1Gender.value) setAvatarPhoto(avatar1, p1Gender.value);
    // Also lock mobile input
    if (mName1) {
      mName1.value = name;
      mName1.disabled = true;
      mName1.style.opacity = '0.9';
    }
    if (activeEditCard === 1) activeEditCard = 0;
  } else {
    const name   = getP2Name();
    const gender = aiEnabled ? 'AI' : (p2Gender.value || '—');
    lockedName2.textContent   = name;
    lockedGender2.textContent = gender;
    fields2.style.display = 'none';
    locked2.style.display = 'flex';
    if (!aiEnabled && p2Gender.value) setAvatarPhoto(avatar2, p2Gender.value);
    // Also lock mobile input for player 2 (or show AI name)
    if (mName2) {
      mName2.value = name;
      mName2.disabled = aiEnabled ? true : true;
      mName2.style.opacity = '0.9';
    }
    if (activeEditCard === 2) activeEditCard = 0;
  }
}

/* Unlock a card for editing */
function unlockCard(who) {
  if (who === 1) {
    fields1.style.display = 'flex';
    locked1.style.display = 'none';
    if (mName1) {
      mName1.disabled = false;
      mName1.style.opacity = '';
    }
    activeEditCard = 1;
  } else {
    if (aiEnabled) return; // AI card can't be edited
    fields2.style.display = 'flex';
    locked2.style.display = 'none';
    if (mName2) {
      mName2.disabled = false;
      mName2.style.opacity = '';
    }
    activeEditCard = 2;
  }
}

editBtn1.addEventListener('click', event => {
  event.stopPropagation();
  unlockCard(1);
});
editBtn2.addEventListener('click', event => {
  event.stopPropagation();
  unlockCard(2);
});

function isClickInsideActiveCard(event) {
  if (!activeEditCard) return false;

  const activeCard = activeEditCard === 1 ? card1 : card2;
  const activeMobileCard = activeEditCard === 1 ? mCard1 : mCard2;

  if (activeCard && activeCard.contains(event.target)) return true;
  if (activeMobileCard && activeMobileCard.contains(event.target)) return true;
  return false;
}

document.addEventListener('click', event => {
  if (ignoreDocumentClick) return;
  if (!activeEditCard) return;
  if (isClickInsideActiveCard(event)) return;
  lockCard(activeEditCard);
});

/* ── SETUP AI PLAYER 2 ── */
function setupAIPlayer() {
  aiEnabled = true;
  p2Name.value  = 'Player AI';
  mName2.value  = 'Player AI';

  // Hide gender select for AI
  p2Gender.style.display  = 'none';
  p2Gender.style.display = 'none';

  // Set AI avatar
  avatar2.innerHTML = `<img src="images/ai.png" style="width:100%;height:100%;object-fit:cover;border-radius:9px;" alt="AI">`;
  avatar2.classList.add('ai-avatar');
  avatar2.classList.add('has-photo');
  editBtn2.style.display = 'none';

  // AI thinking indicator
  let thinking = document.querySelector('.ai-thinking');
  if (!thinking) {
    thinking = document.createElement('div');
    thinking.className = 'ai-thinking';
    thinking.id = 'aiThinking';
    thinking.textContent = '🤖 AI is thinking…';
    gameContainer.parentElement.style.position = 'relative';
    gameContainer.parentElement.appendChild(thinking);
  }
}

/* ── PLAY NOW ── */
btnPlayNow.addEventListener('click', () => {
  gameMode = 'pvp';
  aiEnabled = false;
  startGame();
});

btnPlayAI.addEventListener('click', () => {
  gameMode = 'ai';
  setupAIPlayer();
  startGame();
});

function startGame() {
  // Hide the start buttons
  startButtons.style.display = 'none';

  // Lock player 2 card on all modes, but keep player 1 editable in AI mode
  if (aiEnabled) {
    lockCard(2);
    unlockCard(1);
    ignoreDocumentClick = true;
    setTimeout(() => { ignoreDocumentClick = false; }, 0);
  } else {
    lockCard(1);
    lockCard(2);
  }

  gameRunning = true;
  runGame();
}

/* ══════════════════════════════════════════
   CORE GAME LOGIC
   ══════════════════════════════════════════ */
function runGame() {
  // Cancel any pending result/AI timeouts from previous game
  clearTimeout(resultTimeout);
  clearTimeout(aiTimeout);
  resultTimeout = null;
  aiTimeout = null;

  filledBox    = [];
  filledCircle = [];
  filledCross  = [];
  win          = false;
  currentTurn  = 'circle'; // P1 (circle) always goes first

  // Hide overlay completely
  overlay.classList.remove('show');
  overlay.style.display = 'none';
  overlay.style.pointerEvents = 'none';  // Ensure buttons don't receive clicks

  // Activate board with small delay to ensure overlay is hidden
  setTimeout(() => {
    gameContainer.classList.add('active');
  }, 50);

  // Update turn badge
  setTurnBadge(`${getP1Name()}'s turn`);
  highlightCard('circle');

  // Reset all box visuals
  document.querySelectorAll('.box').forEach(b => {
    b.style.background  = '';
    b.style.borderColor = '';
    b.style.boxShadow   = '';
    b.classList.remove('filled', 'win-cell');
    // Reset inner image state (remove placed animation and reset opacity/src)
    const img = b.querySelector && b.querySelector('.boxTool');
    if (img) {
      img.classList.remove('placed');
      img.style.opacity = '0.18';
      img.src = currentTool();
    }
  });

  // Clone all boxes to remove old listeners
  document.querySelectorAll('.box').forEach(b => {
    const fresh = b.cloneNode(true);
    b.parentNode.replaceChild(fresh, b);
  });

  // Set all boxes to show the CURRENT player's tool (faint)
  updateBoardPreview();

  // Attach fresh click listeners
  document.querySelectorAll('.box').forEach((box, idx) => {
    const img = box.querySelector('.boxTool');

    box.addEventListener('mouseenter', () => {
      if (!filledBox.includes(idx) && !win) {
        img.src     = currentTool();
        img.style.opacity = '0.45';
      }
    });
    box.addEventListener('mouseleave', () => {
      if (!filledBox.includes(idx) && !win) {
        img.src     = currentTool();
        img.style.opacity = '0.18';
      }
    });
    box.addEventListener('click', () => handleBoxClick(idx));
  });
}

function currentTool() {
  return currentTurn === 'circle' ? 'images/circle.svg' : 'images/cross.svg';
}

function updateBoardPreview() {
  const tool = currentTool();
  document.querySelectorAll('.box').forEach((box, idx) => {
    if (!filledBox.includes(idx)) {
      const img = box.querySelector('.boxTool');
      img.src = tool;
      img.style.opacity = '0.18';
    }
  });
}

function handleBoxClick(idx) {
  if (filledBox.includes(idx) || win) return;
  // Block human input during AI turn
  if (aiEnabled && currentTurn === 'cross') return;
  placeMove(idx);
}

function placeMove(idx) {
  const boxes = document.querySelectorAll('.box');
  const box   = boxes[idx];
  const img   = box.querySelector('.boxTool');
  const tool  = currentTool();

  // Place visually
  filledBox.push(idx);
  img.src           = tool;
  img.style.opacity = '1';
  img.classList.add('placed');
  box.classList.add('filled');

  // Track
  if (currentTurn === 'circle') filledCircle.push(idx);
  else                           filledCross.push(idx);

  // Check result BEFORE switching turn
  if (checkWin()) return;
  if (checkDraw()) return;

  // Switch turn
  currentTurn = currentTurn === 'circle' ? 'cross' : 'circle';
  const nextName = currentTurn === 'circle' ? getP1Name() : getP2Name();
  setTurnBadge(`${nextName}'s turn`);
  highlightCard(currentTurn);
  updateBoardPreview();

  // AI move
  if (aiEnabled && currentTurn === 'cross') {
    scheduleAIMove();
  }
}

/* ── WIN / DRAW ── */
function checkWin() {
  for (const pat of WIN_PATTERNS) {
    const circleWin = pat.every(i => filledCircle.includes(i));
    const crossWin  = pat.every(i => filledCross.includes(i));
    if (circleWin || crossWin) {
      win = true;
      // Highlight winning cells
      pat.forEach(i => document.querySelectorAll('.box')[i].classList.add('win-cell'));
      const winner = circleWin ? getP1Name() : getP2Name();
      // Delay overlay for dramatic effect
      clearTimeout(resultTimeout);
      resultTimeout = setTimeout(() => showResult(winner, false), 1200);
      // Lock board immediately
      filledBox = [0,1,2,3,4,5,6,7,8];
      highlightCard('');
      setTurnBadge(winner + ' wins! 🏆');
      return true;
    }
  }
  return false;
}

function checkDraw() {
  if (!win && filledBox.length === 9) {
    win = true;
    clearTimeout(resultTimeout);
    resultTimeout = setTimeout(() => showResult('', true), 1000);
    highlightCard('');
    setTurnBadge("It's a draw! 🤝");
    return true;
  }
  return false;
}

function showResult(name, isDraw) {
  if (isDraw) {
    resultImg.src           = 'images/draw.png';
    resultLabel.textContent = "🤝  It's a Draw!";
    resultName.textContent  = 'Well played, both!';
  } else {
    resultImg.src           = 'images/trophy.png';
    resultLabel.textContent = '🏆  Winner!';
    resultName.textContent  = name;
  }
  
  // Ensure overlay is visible and clickable
  overlay.style.pointerEvents = 'auto';
  overlay.style.display = 'flex';
  overlay.offsetWidth; // force reflow
  overlay.classList.add('show');
}

/* ── AI LOGIC ── */
function scheduleAIMove() {
  const thinking = $('aiThinking');
  if (thinking) thinking.classList.add('visible');

  // 1–2 second thinking delay
  const delay = 900 + Math.random() * 900;
  clearTimeout(aiTimeout);
  aiTimeout = setTimeout(() => {
    if (thinking) thinking.classList.remove('visible');
    if (!win) {
      const idx = getBestAIMove();
      if (idx !== -1) placeMove(idx);
    }
  }, delay);
}

function getBestAIMove() {
  const empty = [];
  for (let i = 0; i < 9; i++) {
    if (!filledBox.includes(i)) empty.push(i);
  }
  if (empty.length === 0) return -1;

  // 1. Win if possible
  for (const idx of empty) {
    const test = [...filledCross, idx];
    if (WIN_PATTERNS.some(p => p.every(i => test.includes(i)))) return idx;
  }
  // 2. Block player from winning
  for (const idx of empty) {
    const test = [...filledCircle, idx];
    if (WIN_PATTERNS.some(p => p.every(i => test.includes(i)))) return idx;
  }
  // 3. Prefer center
  if (empty.includes(4)) return 4;
  // 4. Prefer corners
  const corners = [0,2,6,8].filter(c => empty.includes(c));
  if (corners.length) return corners[Math.floor(Math.random()*corners.length)];
  // 5. Random remaining
  return empty[Math.floor(Math.random()*empty.length)];
}

/* ── OVERLAY BUTTONS ── */
if (btnPlayAgain) {
  btnPlayAgain.addEventListener('click', () => {
    clearTimeout(resultTimeout);
    clearTimeout(aiTimeout);
    resultTimeout = null;
    aiTimeout = null;
    overlay.classList.remove('show');
    overlay.style.display = 'none';
    setTimeout(() => {
      runGame();
    }, 100);
  });
}

if (btnReset) {
  btnReset.addEventListener('click', () => {
    clearTimeout(resultTimeout);
    clearTimeout(aiTimeout);
    resultTimeout = null;
    aiTimeout = null;
    location.reload();
  });
}
