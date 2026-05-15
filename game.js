'use strict';

// ============================================================
// FACTIONS
// All 13 factions with their passive ability and roll-triggered
// ability. Referenced by setup dropdowns and gameplay logic.
// ============================================================
const FACTIONS = {
  'Raiders': {
    passive: '+1 damage vs. the player who currently has the most units.',
    rollAbility: 'Roll 6: attack again immediately (full second attack).'
  },
  'Medics': {
    passive: '+1 extra unit on all heals.',
    rollAbility: 'Roll 5–6 on attack: restore 2 units.'
  },
  'Berserkers': {
    passive: '+1 damage on all attacks while below 10 units.',
    rollAbility: 'Roll 6: this attack is unblockable (bypasses all defense cards).'
  },
  'Tanks': {
    passive: 'First damage taken each round is reduced by 1.',
    rollAbility: 'Roll 4: gain a free Heavy Cover card for this turn.'
  },
  'Assassins': {
    passive: '+2 damage when attacking the same target as your previous turn.',
    rollAbility: 'Roll 6: +2 bonus damage added to this attack.'
  },
  'Necromancers': {
    passive: 'Gain 2 units whenever any player is permanently eliminated.',
    rollAbility: 'Roll 5–6: lifesteal — gain units equal to half damage dealt (rounded down).'
  },
  'Chaos Cult': {
    passive: 'Draw a card whenever anyone plays Fog of War (including yourself).',
    rollAbility: 'Roll 1 or 6: a random living player takes 1d4 damage.'
  },
  'Commanders': {
    passive: 'Hand size is 4 instead of 3.',
    rollAbility: 'Roll 5: draw an extra card immediately.'
  },
  'Scavengers': {
    passive: 'Incoming damage reduced by 1 when you are below 5 units.',
    rollAbility: 'Roll 4–6: move a random card from the discard pile to your hand.'
  },
  'Demolitionists': {
    passive: 'Your Bunker Buster rolls d4 instead of d3.',
    rollAbility: 'Roll 6: your next attack gains +2 bonus damage.'
  },
  'Sushi (Super Soldier)': {
    passive: '+1 damage when your attack roll is even (2, 4, or 6).',
    rollAbility: 'Roll 6: additional +1 damage on top of the even-roll bonus.'
  },
  'Suvi (Rogue)': {
    passive: 'When attacked, secretly roll 1d6 — on 1–2 you take zero damage.',
    rollAbility: 'If you dodge (roll 1–2) and the dodge die shows 6: steal 2 units from the attacker.'
  },
  'Sunny (Gambit)': {
    passive: 'Once per turn: give 2 units to any player to peek the top 2 cards of the deck.',
    rollAbility: 'Roll 6 on attack: replenish units from your gambit pool (units you\'ve given away).'
  }
};

// ============================================================
// CARD DEFINITIONS
// Single source of truth for card display text and type.
// Types: 'offense' | 'defense' | 'utility' | 'reactive' | 'special'
// ============================================================
const CARD_DEFS = {
  'Sabotage': {
    type: 'offense',
    effect: "Play on your turn. Target player's next attack rolls d4 instead of d6."
  },
  'Ambush': {
    type: 'defense',
    effect: 'Play when attacked. Negate half incoming damage (rounded up). Attacker takes 1d6 damage.'
  },
  'Return Fire': {
    type: 'defense',
    effect: 'Play when attacked. Roll d6 — reduce incoming damage by that result. Any excess reflects to the attacker.'
  },
  'Heavy Cover': {
    type: 'defense',
    effect: 'Play when attacked. Ignore all blockable damage this attack. Unblockable damage still applies.'
  },
  'Light Cover': {
    type: 'defense',
    effect: 'Play when attacked. Roll d4 — reduce incoming damage by that result.'
  },
  'Reinforcements': {
    type: 'utility',
    effect: 'Play on your turn. If below 5 units: gain 6. Otherwise: gain 3. Maximum 20 units.'
  },
  'Fog of War': {
    type: 'utility',
    effect: "Until your next turn, all players' attacks hit a random living player. Friendly fire possible."
  },
  'Love Tap': {
    type: 'offense',
    effect: 'Queue before attacking. Roll 1–3 → +1 bonus damage. Roll 4–6 → +2 bonus damage.'
  },
  'Duel of Fates': {
    type: 'special',
    effect: 'Only playable when exactly 2 players remain. Both roll d6 five times. Highest total wins instantly.'
  },
  'Counter': {
    type: 'reactive',
    effect: 'Cancel a Reinforcements or Fog of War card immediately after it is played. Cannot counter Counter.'
  },
  'Kamikaze': {
    type: 'offense',
    effect: 'Queue before attacking. Sacrifice 1 or 2 of your own units as unblockable bonus damage.'
  },
  'Bunker Buster': {
    type: 'offense',
    effect: 'Queue before attacking. After normal attack resolves, roll 1d3 (1d4 for Demolitionists) as unblockable damage.'
  }
};

// Type icons for card display
const TYPE_ICONS = {
  offense:  '⚔️',
  defense:  '🛡️',
  utility:  '⚙️',
  reactive: '🔄',
  special:  '⭐',
};

// Pip positions (0-8 in a 3x3 grid) for each die face value
const PIP_LAYOUTS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Tracks previous unit counts per player for soldier dying animations
const _prevUnits = {};

// Deck composition — how many copies of each card in the shared deck
const DECK_COMPOSITION = [
  { name: 'Sabotage',       count: 3 },
  { name: 'Ambush',         count: 2 },
  { name: 'Return Fire',    count: 2 },
  { name: 'Heavy Cover',    count: 2 },
  { name: 'Light Cover',    count: 3 },
  { name: 'Reinforcements', count: 3 },
  { name: 'Fog of War',     count: 2 },
  { name: 'Love Tap',       count: 3 },
  { name: 'Duel of Fates',  count: 1 },
  { name: 'Counter',        count: 2 },
  { name: 'Kamikaze',       count: 2 },
  { name: 'Bunker Buster',  count: 2 }
  // Total: 27 cards
];

// ============================================================
// RENDER HELPERS
// ============================================================

// Returns pip-grid HTML for a given die face value (1–6).
function renderPips(value) {
  const active = PIP_LAYOUTS[value] || [];
  const cells = Array.from({ length: 9 }, (_, i) =>
    `<div class="pip${active.includes(i) ? ' pip-on' : ''}"></div>`
  ).join('');
  return `<div class="pip-grid">${cells}</div>`;
}

// Returns soldier-emoji grid HTML for a player.
// Each 🪖 = 2 units (odd units round up). Eliminated = 💀.
// Detects unit decrease vs last render and marks dying soldiers.
function renderSoldiers(player, small = false) {
  const cls = `soldier-grid${small ? ' soldier-grid-sm' : ''}`;

  if (player.isEliminated) {
    return `<div class="${cls}"><span class="soldier">💀</span></div>`;
  }

  const curr      = player.units;
  const prev      = _prevUnits[player.id] !== undefined ? _prevUnits[player.id] : curr;
  const currCount = Math.ceil(curr / 2);
  const prevCount = Math.ceil(prev / 2);
  const dying     = Math.max(0, prevCount - currCount);

  _prevUnits[player.id] = curr;

  const icons = Array.from({ length: currCount }, () =>
    `<span class="soldier">🪖</span>`
  );
  for (let i = 0; i < dying; i++) {
    icons.push(`<span class="soldier soldier-dying">🪖</span>`);
  }

  return `<div class="${cls}">${icons.join('')}</div>`;
}

// ============================================================
// GAME STATE
// Single source of truth for all game data. Rebuilt from
// scratch on each new game via initGame(). Never partially
// reset — always replace entirely to avoid stale sub-state.
// ============================================================
let GAME_STATE = {

  // Current phase of the game. All screen transitions are
  // driven by this value. Valid transitions are documented
  // per-function in the turn flow section below.
  //
  // 'setup' | 'pass' | 'turn' | 'defensePass' | 'defense'
  // | 'finalStandPass' | 'finalStand' | 'duelOfFates' | 'winner'
  phase: 'setup',

  round: 0,      // Increments each time all living players complete a turn
  turnIndex: 0,  // Index into players[] for the current player

  // ── Players ────────────────────────────────────────────────
  players: [],
  // Shape of each player object:
  // {
  //   id:                     string,   — 'p0', 'p1', …
  //   name:                   string,
  //   faction:                string,   — must be a key in FACTIONS
  //   units:                  number,   — 0–20
  //   hand:                   Card[],   — cards currently held
  //   queuedCards:            Card[],   — offense cards staged for this attack
  //   isEliminated:           boolean,
  //
  //   // Per-round trackers (reset at start of each round)
  //   hasActedThisRound:      boolean,  — used to detect full-round completion
  //   firstDamageTakenThisRound: boolean, — Tanks passive: first hit reduced by 1
  //
  //   // Cross-turn trackers (persist between turns)
  //   lastAttackTargetId:     string|null, — Assassins: +2 if same target as last turn
  //   nextAttackBonus:        number,      — Demolitionists roll-6 carry-over
  //   gambitPool:             number,      — Sunny: cumulative units given away
  // }

  // ── Deck & Discard ─────────────────────────────────────────
  deck: [],     // Card[]; index 0 = top of deck
  discard: [],  // Card[]; cards played or discarded

  // ── Active Global Effects ──────────────────────────────────
  fog: {
    active: false,
    ownerId: null,            // Who played Fog of War
    expiresOnTurnOf: null,    // Clears at the start of this player's next turn
  },

  // Players whose next attack rolls d4 instead of d6 (from Sabotage)
  // { [playerId]: true }
  sabotagedPlayers: {},

  // ── Current Turn Context (reset each turn) ─────────────────
  turn: {
    currentPlayerId: null,
    hasAttacked: false,
    hasHealed: false,
    selectedTargetId: null,
  },

  // ── Attack Resolution Context ──────────────────────────────
  // Built up progressively during the combat pipeline.
  // Consumed by defense phase and post-attack effects.
  attackContext: {
    attackerId: null,
    targetId: null,           // After fog redirect
    intendedTargetId: null,   // Before fog redirect
    dieRoll: 0,
    dieSides: 6,              // 4 if attacker is sabotaged
    bonusDamage: 0,           // From offense cards + faction passives
    unblockableDamage: 0,     // Kamikaze, Bunker Buster, Berserkers roll-6
    defenseReduction: 0,      // Set by the defender's chosen card
    finalDamage: 0,           // Resolved total after all modifiers
    queuedOffenseCards: [],   // Copies of cards applied this attack
    defenseCardPlayed: null,  // Name of card defender played, or null
    berserkersUnblockable: false, // All damage unblockable this attack
    raidersReattack: false,       // Triggers a second attack after this one
    bunkerBusterPending: false,   // Bunker Buster follow-up roll not yet applied
    necroLifestealPending: false, // Necromancer lifesteal to apply after damage
    suviDodged: false,            // Suvi rolled 1–2, damage set to 0
  },

  // ── Final Stand State Machine ──────────────────────────────
  finalStand: {
    active: false,
    challengerId: null,       // The player who hit 0 units
    pendingOpponents: [],     // Queue of player IDs to face in clockwise order
    currentOpponentId: null,
    challengerRoll: 0,
    opponentRoll: 0,
  },

  // ── Duel of Fates Auto-Trigger Tracking ───────────────────
  stalemate: {
    noElimRoundsCount: 0,     // Rounds elapsed with 2 players and no elimination
    lastEliminationRound: 0,
  },

  // ── Duel of Fates Resolution ──────────────────────────────
  duelOfFates: {
    active: false,
    player1Id: null,
    player2Id: null,
    rolls: { p1: [], p2: [] }, // 5 rolls each
    currentRollIndex: 0,
    pendingRolls: { p1: null, p2: null }, // MP: each player's roll for the current round before reveal
  },

  // ── Pass Screen Context ────────────────────────────────────
  // Set before every call to showScreen('screen-pass') so the
  // pass screen knows who to address and what to do on confirm.
  passContext: {
    toPlayerName: '',
    subtitle: '',
    onConfirm: null,  // Function called when player taps "I'M READY"
  },

  // ── Battle Log ─────────────────────────────────────────────
  battleLog: [],  // string[]; capped at 10 entries; newest first

  winnerId: null,
};

// ============================================================
// DECK UTILITIES
// ============================================================

// Builds a fresh unshuffled deck from DECK_COMPOSITION.
// Each card gets a unique id for stable identity during play.
function buildDeck() {
  const deck = [];
  let uid = 0;
  for (const entry of DECK_COMPOSITION) {
    const def = CARD_DEFS[entry.name];
    for (let i = 0; i < entry.count; i++) {
      deck.push({
        id: `card-${uid++}`,
        name: entry.name,
        type: def.type,
        effectText: def.effect,
      });
    }
  }
  return deck;
}

// Fisher-Yates in-place shuffle. Mutates and returns the array.
function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============================================================
// GAME INIT
// ============================================================

// Builds a complete fresh GAME_STATE from validated setup data.
// Shuffles the deck and deals 2 starting cards to each player.
// Called once per game; the old GAME_STATE is discarded entirely.
function initGame(setupPlayers) {
  const deck = shuffleArray(buildDeck());

  const players = setupPlayers.map((p, i) => ({
    id: `p${i}`,
    name: p.name,
    faction: p.faction,
    units: 20,
    hand: [],
    queuedCards: [],
    isEliminated: false,
    isInFinalStand: false,
    hasActedThisRound: false,
    firstDamageTakenThisRound: false,
    lastAttackTargetId: null,
    nextAttackBonus: 0,
    gambitPool: 0,
    turnOrder: 0,   // set after the pre-game turn-order roll
  }));

  GAME_STATE = {
    phase: 'setup',
    round: 1,
    turnIndex: 0,
    players,
    deck,
    discard: [],
    fog: {
      active: false,
      ownerId: null,
      expiresOnTurnOf: null,
    },
    sabotagedPlayers: {},
    turn: {
      currentPlayerId: null,
      hasAttacked: false,
      hasHealed: false,
      selectedTargetId: null,
    },
    attackContext: {
      attackerId: null,
      targetId: null,
      intendedTargetId: null,
      dieRoll: 0,
      dieSides: 6,
      bonusDamage: 0,
      unblockableDamage: 0,
      defenseReduction: 0,
      finalDamage: 0,
      queuedOffenseCards: [],
      defenseCardPlayed: null,
      berserkersUnblockable: false,
      raidersReattack: false,
      bunkerBusterPending: false,
      necroLifestealPending: false,
      suviDodged: false,
    },
    finalStand: {
      active: false,
      challengerId: null,
      pendingOpponents: [],
      currentOpponentId: null,
      challengerRoll: 0,
      opponentRoll: 0,
    },
    stalemate: {
      noElimRoundsCount: 0,
      lastEliminationRound: 0,
    },
    duelOfFates: {
      active: false,
      player1Id: null,
      player2Id: null,
      rolls: { p1: [], p2: [] },
      currentRollIndex: 0,
      pendingRolls: { p1: null, p2: null },
    },
    passContext: {
      toPlayerName: '',
      subtitle: '',
      onConfirm: null,
    },
    battleLog: [],
    winnerId: null,
    turnOrderRolls: null,   // { [playerId]: roll } during pre-game roll; null otherwise
    torRollingIds:  null,   // player IDs currently rolling this TOR round
  };

  // Deal 2 starting cards to each player
  for (const player of GAME_STATE.players) {
    for (let i = 0; i < 2; i++) {
      if (GAME_STATE.deck.length > 0) {
        player.hand.push(GAME_STATE.deck.shift());
      }
    }
  }
}

// Tears down the current game and returns to the setup screen.
// Resets only the fields that setup cares about; initGame()
// will rebuild everything on next Start.
function resetToSetup() {
  GAME_STATE.phase = 'setup';
  GAME_STATE.players = [];
  GAME_STATE.winnerId = null;
  renderSetupScreen();
  showScreen('screen-setup');
}

// ============================================================
// SCREEN MANAGEMENT
// ============================================================

// Hides all screens and activates the target one.
// All visual transitions are handled by the .active CSS class.
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

// ============================================================
// SETUP SCREEN
// ============================================================

// Monotonic counter for generating unique player row IDs.
// Never reset — avoids ID collisions if rows are removed and re-added.
let _setupRowCounter = 0;

// Clears the player list and seeds two default rows.
// Called on page load and when returning from a finished game.
function renderSetupScreen() {
  const list = document.getElementById('player-list');
  list.innerHTML = '';
  _setupRowCounter = 0;
  addPlayerRow();
  addPlayerRow();
  _updateAddButton();
  _clearSetupError();
}

// Appends a new player input row to the setup list.
// Enforces the 8-player maximum. Updates numbering and Add button state.
function addPlayerRow() {
  const list = document.getElementById('player-list');
  if (list.querySelectorAll('.player-row').length >= 8) return;

  _setupRowCounter++;
  const rowId = `prow-${_setupRowCounter}`;

  const div = document.createElement('div');
  div.className = 'player-row';
  div.id = rowId;
  div.innerHTML = `
    <div class="player-row-top">
      <span class="player-num"></span>
      <input
        type="text"
        class="player-name-input"
        placeholder="Player name"
        maxlength="14"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="words"
        spellcheck="false"
      >
      <button
        class="btn-remove-player"
        onclick="removePlayerRow('${rowId}')"
        aria-label="Remove player"
      >✕</button>
    </div>
    <div class="faction-select-wrap">
      <select class="faction-select" onchange="onFactionChange(this, '${rowId}')">
        <option value="">— Choose faction —</option>
        ${_createFactionOptions()}
      </select>
    </div>
    <div class="faction-info" id="finfo-${rowId}"></div>
  `;

  list.appendChild(div);
  _renumberRows();
  _updateAddButton();
  _updateRemoveButtons();

  // Focus the name input in the new row for faster entry
  div.querySelector('.player-name-input').focus();
}

// Removes the player row with the given element ID.
// Enforces the 2-player minimum. Renumbers remaining rows.
function removePlayerRow(rowId) {
  const list = document.getElementById('player-list');
  if (list.querySelectorAll('.player-row').length <= 2) return;

  const row = document.getElementById(rowId);
  if (row) row.remove();

  _renumberRows();
  _updateAddButton();
  _updateRemoveButtons();
  _clearSetupError();
}

// Handles faction dropdown changes. Renders the faction's
// passive and roll ability below the select for quick reference.
function onFactionChange(selectEl, rowId) {
  const faction = selectEl.value;
  const infoEl = document.getElementById(`finfo-${rowId}`);

  if (!faction || !FACTIONS[faction]) {
    infoEl.innerHTML = '';
    infoEl.classList.remove('visible');
    return;
  }

  const f = FACTIONS[faction];
  infoEl.innerHTML = `
    <div class="faction-passive"><span class="fi-label">Passive</span>${f.passive}</div>
    <div class="faction-roll"><span class="fi-label">Roll</span>${f.rollAbility}</div>
  `;
  infoEl.classList.add('visible');
}

// Reads all current player rows and returns an array of
// { name, faction } objects for validation and initGame().
function collectSetupData() {
  const rows = document.querySelectorAll('.player-row');
  return Array.from(rows).map(row => ({
    name: row.querySelector('.player-name-input').value.trim(),
    faction: row.querySelector('.faction-select').value,
  }));
}

// Returns an error string if setup data is invalid, or null if valid.
// Checks: player count range, no blank names, no blank factions,
// no duplicate names (case-insensitive).
function validateSetup(data) {
  if (data.length < 2) return 'Add at least 2 players to start.';
  if (data.length > 8) return 'Maximum 8 players allowed.';

  const seen = [];
  for (let i = 0; i < data.length; i++) {
    const { name, faction } = data[i];
    if (!name) return `Player ${i + 1} needs a name.`;
    if (!faction) return `Player ${i + 1} needs a faction.`;
    const lower = name.toLowerCase();
    if (seen.includes(lower)) return `"${name}" is already taken — each player needs a unique name.`;
    seen.push(lower);
  }

  return null;
}

// Validates setup, initializes GAME_STATE, and hands off to the
// first turn. Stage 2 will call startTurn() here; for now the
// call is logged so the initialized state can be inspected.
function handleStartGame() {
  const data = collectSetupData();
  const error = validateSetup(data);

  if (error) {
    _showSetupError(error);
    return;
  }

  _clearSetupError();
  initGame(data);

  _startTurnOrderRoll();
}

// ============================================================
// SETUP — INTERNAL HELPERS
// Prefixed with _ to signal these are not called from HTML.
// ============================================================

// Updates the player number badge on every remaining row.
// Called after any add or remove operation.
function _renumberRows() {
  document.querySelectorAll('.player-row').forEach((row, i) => {
    const badge = row.querySelector('.player-num');
    if (badge) badge.textContent = i + 1;
  });
}

// Shows or hides the Add Player button based on current count.
function _updateAddButton() {
  const list = document.getElementById('player-list');
  const btn = document.getElementById('btn-add-player');
  const count = list.querySelectorAll('.player-row').length;
  btn.disabled = count >= 8;
  btn.textContent = count >= 8 ? 'MAX 8 PLAYERS' : '+ ADD PLAYER';
}

// Hides remove buttons when only 2 rows remain (minimum enforced).
// Uses visibility:hidden so layout doesn't shift.
function _updateRemoveButtons() {
  const rows = document.querySelectorAll('.player-row');
  const canRemove = rows.length > 2;
  rows.forEach(row => {
    const btn = row.querySelector('.btn-remove-player');
    if (btn) btn.style.visibility = canRemove ? 'visible' : 'hidden';
  });
}

// Displays an error message in the setup footer area.
function _showSetupError(msg) {
  const el = document.getElementById('setup-error');
  el.textContent = msg;
  el.classList.add('visible');
}

// Clears any visible setup error message.
function _clearSetupError() {
  const el = document.getElementById('setup-error');
  el.textContent = '';
  el.classList.remove('visible');
}

// Returns HTML <option> elements for all 13 factions.
function _createFactionOptions() {
  return Object.keys(FACTIONS)
    .map(name => `<option value="${name}">${name}</option>`)
    .join('');
}

// ============================================================
// TURN ORDER ROLL
// Shown once at game start. All players roll d6 simultaneously;
// highest goes first. Tied-for-first players re-roll until clear.
// ============================================================

function _startTurnOrderRoll() {
  GAME_STATE.phase         = 'turnOrderRoll';
  GAME_STATE.turnOrderRolls = {};
  _runTorRound(GAME_STATE.players.map(p => p.id));
}

// Pre-rolls dice for rollingIds, stores in state, then animates.
function _runTorRound(rollingIds) {
  const newRolls = {};
  rollingIds.forEach(id => { newRolls[id] = rollDie(6); });
  Object.assign(GAME_STATE.turnOrderRolls, newRolls);
  GAME_STATE.torRollingIds = rollingIds;
  _showTorOverlay(rollingIds, newRolls);
}

// Creates / re-creates the turn-order overlay and animates dice.
function _showTorOverlay(rollingIds, newRolls) {
  const existing = document.getElementById('tor-overlay');
  if (existing) existing.remove();

  const isTie = rollingIds.length < GAME_STATE.players.length;

  const playerCards = GAME_STATE.players.map(p => {
    const rolling = rollingIds.includes(p.id);
    const prev    = GAME_STATE.turnOrderRolls[p.id];
    return `
      <div style="display:flex;flex-direction:column;align-items:center;gap:4px;min-width:64px">
        <div class="fs-player-name" style="font-size:0.75rem">${p.name}</div>
        <div id="tor-die-${p.id}" class="dice-face">${!rolling && prev ? renderPips(prev) : ''}</div>
        <div id="tor-val-${p.id}" style="font-size:1.3rem;font-family:var(--font-title);color:var(--amber)">${!rolling && prev ? prev : '—'}</div>
      </div>`;
  }).join('');

  const div = document.createElement('div');
  div.id        = 'tor-overlay';
  div.className = 'screen screen-dramatic active';
  div.style.cssText = 'position:fixed;inset:0;z-index:250';
  div.innerHTML = `
    <div class="final-stand-content">
      <div class="dramatic-title">${isTie ? 'TIEBREAKER' : 'TURN ORDER ROLL'}</div>
      <div style="font-size:0.72rem;color:var(--text-muted);letter-spacing:0.1em;margin-bottom:16px">
        ${isTie ? 'Tied players roll again!' : 'Highest roll goes first'}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:16px;justify-content:center;margin-bottom:16px">
        ${playerCards}
      </div>
      <div id="tor-result" class="final-stand-result" style="min-height:2.2em"></div>
      <button id="btn-tor-continue" class="btn-primary btn-large" style="display:none"
              onclick="_finalizeTurnOrder()">LET'S PLAY</button>
    </div>
  `;
  document.body.appendChild(div);

  // Animate dice for rolling players
  let settled = 0;
  rollingIds.forEach(id => {
    const dieEl = document.getElementById(`tor-die-${id}`);
    animateDice(dieEl, newRolls[id], 6, () => {
      document.getElementById(`tor-val-${id}`).textContent = newRolls[id];
      settled++;
      if (settled === rollingIds.length) _onTorRoundComplete();
    }, 'left');
  });
}

function _onTorRoundComplete() {
  const rolls    = GAME_STATE.turnOrderRolls;
  const maxRoll  = Math.max(...Object.values(rolls));
  const tiedIds  = Object.keys(rolls).filter(id => rolls[id] === maxRoll);
  const resultEl = document.getElementById('tor-result');

  if (tiedIds.length > 1) {
    const names = tiedIds.map(id => getPlayerById(id).name).join(' & ');
    if (resultEl) resultEl.textContent = `${names} tied at ${maxRoll}! Rolling again…`;
    setTimeout(() => _runTorRound(tiedIds), 1800);
  } else {
    _showTurnOrderResult(tiedIds[0]);
  }
}

// Reorders GAME_STATE.players so firstPlayerId is index 0 (wraps original order),
// assigns turnOrder 1–N, then shows the final order and CONTINUE button.
function _showTurnOrderResult(firstPlayerId) {
  const winIdx   = GAME_STATE.players.findIndex(p => p.id === firstPlayerId);
  const reordered = GAME_STATE.players.map(
    (_, i) => GAME_STATE.players[(winIdx + i) % GAME_STATE.players.length]
  );
  GAME_STATE.players  = reordered;
  GAME_STATE.turnIndex = 0;
  GAME_STATE.players.forEach((p, i) => { p.turnOrder = i + 1; });

  const orderText = GAME_STATE.players.map(p => `#${p.turnOrder} ${p.name}`).join(' → ');
  const resultEl  = document.getElementById('tor-result');
  if (resultEl) resultEl.textContent = `Turn Order: ${orderText}`;

  const btn = document.getElementById('btn-tor-continue');
  if (btn) btn.style.display = '';
}

// Called when the CONTINUE button is tapped on the TOR overlay.
function _finalizeTurnOrder() {
  const overlay = document.getElementById('tor-overlay');
  if (overlay) overlay.remove();
  GAME_STATE.phase         = 'pass';
  GAME_STATE.turnOrderRolls = null;
  GAME_STATE.torRollingIds  = null;
  startTurn();
}

// ============================================================
// SCREEN: PASS
// ============================================================

// Populates the pass screen text from GAME_STATE.passContext.
function setPassScreen() {
  const ctx = GAME_STATE.passContext;
  document.getElementById('pass-player-name').textContent = ctx.toPlayerName;
  document.getElementById('pass-subtitle').textContent = ctx.subtitle;
}

// Called when the player taps "I'M READY" on the pass screen.
// Delegates to whichever function is stored in passContext.onConfirm.
function confirmPass() {
  if (GAME_STATE.passContext.onConfirm) {
    GAME_STATE.passContext.onConfirm();
  }
}

// ============================================================
// TURN FLOW
// ============================================================

// Begins a new turn for the player at GAME_STATE.turnIndex.
// Resets all per-turn state, checks fog expiry, shows the pass screen.
function startTurn() {
  const player = GAME_STATE.players[GAME_STATE.turnIndex];

  if (player.isEliminated) {
    advanceTurnIndex();
    startTurn();
    return;
  }

  // Duel of Fates: triggers when 2 players remain and 5 stalemate rounds pass.
  // Never auto-triggers in a 2-player game (started with 2 players).
  if (GAME_STATE.players.length > 2 && getLivingPlayers().length === 2 && GAME_STATE.stalemate.noElimRoundsCount >= 5) {
    _triggerDuelOfFates();
    return;
  }

  GAME_STATE.phase = 'pass';
  GAME_STATE.turn = {
    currentPlayerId: player.id,
    hasAttacked: false,
    hasHealed: false,
    selectedTargetId: null,
    gambitUsed: false,
  };

  checkFogExpiry(player.id);

  GAME_STATE.passContext = {
    toPlayerName: player.name,
    subtitle: `Round ${GAME_STATE.round} · ${player.faction}`,
    onConfirm: beginActualTurn,
  };

  setPassScreen();
  showScreen('screen-pass');
}

// Called when the player taps "I'M READY" on the pass screen.
// Sets phase, renders the full turn screen, and shows it.
function beginActualTurn() {
  GAME_STATE.phase = 'turn';
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  player.queuedCards = [];
  renderTurnScreen();
  showScreen('screen-turn');
}

// Closes the current turn: records that the player acted, draws a card,
// checks for round completion, advances the turn index, starts next turn.
function endTurn() {
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  player.hasActedThisRound = true;

  // Track last attack target for Assassins passive (Stage 3)
  if (GAME_STATE.turn.selectedTargetId) {
    player.lastAttackTargetId = GAME_STATE.turn.selectedTargetId;
  }

  drawCard(player.id);
  incrementRoundIfNeeded();
  advanceTurnIndex();

  if (checkWinCondition()) return;

  startTurn();
}

// Advances GAME_STATE.turnIndex to the next non-eliminated player.
// Wraps around. Guard prevents infinite loop if all players somehow eliminated.
function advanceTurnIndex() {
  const total = GAME_STATE.players.length;
  let next = (GAME_STATE.turnIndex + 1) % total;
  let guard = 0;

  while (GAME_STATE.players[next].isEliminated && guard < total) {
    next = (next + 1) % total;
    guard++;
  }

  GAME_STATE.turnIndex = next;
}

// Checks if every living player has acted this round.
// If so, increments the round counter and resets per-round trackers.
function incrementRoundIfNeeded() {
  const living = getLivingPlayers();
  const allActed = living.every(p => p.hasActedThisRound);

  if (allActed) {
    GAME_STATE.round++;
    GAME_STATE.players.forEach(p => {
      p.hasActedThisRound = false;
      p.firstDamageTakenThisRound = false;
    });
    const livingNow = getLivingPlayers();
    if (GAME_STATE.players.length > 2 && livingNow.length === 2) {
      GAME_STATE.stalemate.noElimRoundsCount++;
    } else if (GAME_STATE.players.length > 2) {
      GAME_STATE.stalemate.noElimRoundsCount = 0;
    }
  }
}

// Clears fog if it was scheduled to expire on this player's turn.
function checkFogExpiry(currentPlayerId) {
  if (GAME_STATE.fog.active && GAME_STATE.fog.expiresOnTurnOf === currentPlayerId) {
    GAME_STATE.fog = { active: false, ownerId: null, expiresOnTurnOf: null };
    logEvent('The Fog of War has lifted.');
  }
}

// ============================================================
// SCREEN: TURN — RENDERING
// ============================================================

// Full render of the turn screen for the current player.
// Called by beginActualTurn() and after any state change that
// needs the turn UI refreshed mid-turn.
function renderTurnScreen() {
  const player  = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const isEven  = GAME_STATE.round % 2 === 0;

  // ── Restore elements that waiting view may have suppressed ──
  const _actionBtnsEl = document.querySelector('#screen-turn .action-buttons');
  if (_actionBtnsEl) _actionBtnsEl.style.display = '';
  const _handEl = document.getElementById('player-hand');
  if (_handEl) { _handEl.style.pointerEvents = ''; _handEl.style.opacity = ''; }

  // ── Topbar: current player name, faction, soldiers, HP ───
  const numTag = player.turnOrder ? `<span class="tp-num">#${player.turnOrder}</span>` : '';
  document.getElementById('turn-player-info').innerHTML = `
    <div class="tp-row">
      ${numTag}<span class="tp-name">${player.name}</span>
      <span class="tp-faction">${player.faction}</span>
    </div>
    ${renderSoldiers(player, false)}
    <div class="tp-hp">
      ${renderHPBar(player.units, 20)}
      <span class="tp-units">${player.units}/20</span>
    </div>
  `;

  // ── Status badges ─────────────────────────────────────────
  renderStatusBadges();

  // ── Other players (compact row, no hands) ─────────────────
  const others = GAME_STATE.players.filter(p => p.id !== player.id);
  document.getElementById('other-players').innerHTML =
    others.map(renderPlayerSummaryRow).join('');

  // ── Battle log ────────────────────────────────────────────
  renderBattleLog();

  // ── Current player's hand ─────────────────────────────────
  document.getElementById('player-hand').innerHTML =
    player.hand.length > 0
      ? player.hand.map((card, i) => renderCardComponent(card, i, 'hand')).join('')
      : '<p class="hand-empty">No cards in hand</p>';

  // ── Queued offense cards ──────────────────────────────────
  document.getElementById('queued-cards').innerHTML = _renderQueuedCardsSection(player);

  // ── Target selector ───────────────────────────────────────
  renderTargetSelector();

  // ── Heal button: only visible on even rounds ──────────────
  document.getElementById('btn-heal').style.display = isEven ? '' : 'none';

  _clearTurnError();
  _setActionsEnabled(true);
  _updateGambitButton(player);
}

// Renders round number and active-effect badges in the topbar.
function renderStatusBadges() {
  const isEven = GAME_STATE.round % 2 === 0;
  const parts  = [];

  parts.push(`<span class="badge">Round ${GAME_STATE.round}</span>`);

  if (isEven) {
    parts.push(`<span class="badge badge-even">Heal available</span>`);
  }

  if (GAME_STATE.fog.active) {
    const owner = getPlayerById(GAME_STATE.fog.ownerId);
    parts.push(`<span class="badge badge-fog">☁ Fog (${owner ? owner.name : '?'})</span>`);
  }

  if (GAME_STATE.players.length > 2 && getLivingPlayers().length === 2 && GAME_STATE.stalemate.noElimRoundsCount >= 4) {
    parts.push(`<span class="badge badge-duel-warn">⚔ Duel of Fates next round!</span>`);
  }

  document.getElementById('status-badges').innerHTML = parts.join('');
}

// Renders portrait-card target buttons for all living non-self players.
// When Fog of War is active the selector is hidden and replaced with a notice.
function renderTargetSelector() {
  const selectorEl = document.getElementById('target-selector');

  if (GAME_STATE.fog.active) {
    selectorEl.innerHTML = `
      <div style="text-align:center;padding:10px 14px;color:var(--text-muted);
                  font-size:0.82rem;letter-spacing:0.06em;border:1px dashed var(--border);
                  border-radius:8px;margin:4px 0">
        🌫️ FOG OF WAR ACTIVE — target is random
      </div>`;
    return;
  }

  const selectedId = GAME_STATE.turn.selectedTargetId;
  const targets    = getLivingPlayers().filter(
    p => p.id !== GAME_STATE.turn.currentPlayerId
  );

  selectorEl.innerHTML = targets
    .map(p => {
      const pct    = Math.round((p.units / 20) * 100);
      const barCls = pct <= 20 ? 'danger' : pct <= 50 ? 'low' : '';
      const sel    = selectedId === p.id;
      const numTag = p.turnOrder ? `<span style="opacity:0.6;font-size:0.7em">#${p.turnOrder} </span>` : '';
      return `
        <button
          class="target-btn portrait-card${sel ? ' selected' : ''}"
          onclick="selectTarget('${p.id}')"
        >
          <div class="portrait-name">${numTag}${p.name}</div>
          <div class="portrait-faction">${p.faction}</div>
          ${renderSoldiers(p, true)}
          <div class="hp-bar-wrap">
            <div class="hp-bar-fill ${barCls}" style="width:${pct}%"></div>
          </div>
          ${sel ? '<div class="portrait-target-label">TARGET</div>' : ''}
        </button>
      `;
    })
    .join('');
}

// Records the chosen attack target and re-renders the selector.
function selectTarget(playerId) {
  GAME_STATE.turn.selectedTargetId = playerId;
  renderTargetSelector();
  _clearTurnError();
}

// ============================================================
// SCREEN: TURN — COMPONENT RENDERERS
// ============================================================

// Returns HTML for a single card component.
// context: 'hand' (in player's hand) | 'queue' (staged for attack)
function renderCardComponent(card, handIndex, context) {
  const isQueued = context === 'queue';
  const icon     = TYPE_ICONS[card.type] || '🃏';

  let onclick = '';
  if (isQueued) {
    onclick = `onclick="dequeueOffenseCard(${handIndex})"`;
  } else if (card.type === 'offense') {
    onclick = `onclick="queueOffenseCard(${handIndex})"`;
  } else if (card.type === 'defense') {
    onclick = `onclick="showDefenseCardHint()"`;
  } else if (card.type === 'utility') {
    onclick = `onclick="playInstantCard(${handIndex})"`;
  }

  if (isQueued) {
    return `
      <div class="card-back" data-hand-index="${handIndex}" ${onclick}>
        <div class="card-back-label">QUEUED</div>
        <div class="card-back-name">${card.name}</div>
      </div>
    `;
  }

  return `
    <div class="card card-${card.type}" data-hand-index="${handIndex}" ${onclick}>
      <div class="card-type-icon">${icon}</div>
      <div class="card-name">${card.name}</div>
      <p class="card-effect">${card.effectText}</p>
    </div>
  `;
}

// Returns HTML for a colour-coded HP bar.
// Bar turns amber below 50 %, red below 20 %.
function renderHPBar(current, max) {
  const pct = max > 0 ? Math.round((current / max) * 100) : 0;
  const cls = pct <= 20 ? 'danger' : pct <= 50 ? 'low' : '';
  return `
    <div class="hp-bar-wrap">
      <div class="hp-bar-fill ${cls}" style="width:${pct}%"></div>
    </div>
  `;
}

// Returns HTML for a compact player summary card (used in the other-players row).
// Shows name, faction, soldier icons, HP bar — NO hand information.
function renderPlayerSummaryRow(player) {
  const pct     = Math.round((player.units / 20) * 100);
  const barCls  = pct <= 20 ? 'danger' : pct <= 50 ? 'low' : '';
  const elimCls = player.isEliminated ? 'ps-eliminated' : '';

  const psNum = player.turnOrder ? `<span class="ps-num">#${player.turnOrder}</span>` : '';
  return `
    <div class="player-summary ${elimCls}">
      <div class="ps-name">${psNum}${player.name}</div>
      <div class="ps-faction">${player.faction}</div>
      ${renderSoldiers(player, true)}
      ${!player.isEliminated ? `
        <div class="hp-bar-wrap">
          <div class="hp-bar-fill ${barCls}" style="width:${pct}%"></div>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================================
// ACTIONS: ATTACK
// ============================================================

// Validates a target is selected, then rolls 1d6 with animation.
// Applies raw damage (no cards, no faction modifiers in Stage 2).
// Ends the turn after the overlay closes.
function handleAttack() {
  if (GAME_STATE.turn.hasAttacked || GAME_STATE.turn.hasHealed) return;

  const attacker = getPlayerById(GAME_STATE.turn.currentPlayerId);
  let target;
  let intendedTargetId;

  if (GAME_STATE.fog.active) {
    // Fog of War: auto-pick a random living non-self target — no manual selection
    const fogPool = getLivingPlayers().filter(p => p.id !== attacker.id);
    target = fogPool[Math.floor(Math.random() * fogPool.length)];
    intendedTargetId = target.id;
    logEvent(`🌫️ Fog of War — random target: ${target.name}!`);
  } else {
    intendedTargetId = GAME_STATE.turn.selectedTargetId;
    if (!intendedTargetId) {
      _showTurnError('Select a target first.');
      return;
    }
    target = getPlayerById(intendedTargetId);
  }

  _setActionsEnabled(false);

  // Initialize attackContext early so Kamikaze callbacks can write into it.
  GAME_STATE.attackContext = {
    attackerId: attacker.id,
    targetId: target.id,
    intendedTargetId,
    fogAttack: GAME_STATE.fog.active,  // flag for overlay label
    dieRoll: 0,
    dieSides: 6,
    bonusDamage: 0,
    unblockableDamage: 0,
    defenseReduction: 0,
    finalDamage: 0,
    queuedOffenseCards: [...attacker.queuedCards],
    defenseCardPlayed: null,
    berserkersUnblockable: false,
    raidersReattack: false,
    bunkerBusterPending: false,
    necroLifestealPending: false,
    suviDodged: false,
  };

  // Sabotage: debuff target's next attack — no roll, instant
  if (attacker.queuedCards.some(c => c.name === 'Sabotage')) {
    GAME_STATE.sabotagedPlayers[target.id] = true;
    logEvent(`${attacker.name} used Sabotage — ${target.name}'s next attack uses d4.`);
  }

  // Capture counts before discarding
  const loveTapCount    = attacker.queuedCards.filter(c => c.name === 'Love Tap').length;
  const hasBunkerBuster = attacker.queuedCards.some(c => c.name === 'Bunker Buster');
  const kamikazes       = attacker.queuedCards.filter(c => c.name === 'Kamikaze');

  if (hasBunkerBuster) GAME_STATE.attackContext.bunkerBusterPending = true;

  // Discard the entire queue
  attacker.queuedCards.forEach(c => GAME_STATE.discard.push(c));
  attacker.queuedCards = [];

  // Prompt for each Kamikaze sacrifice, then do the roll
  _processQueuedKamikazes(kamikazes, attacker, () => {
    _executeAttackRoll(attacker, target, loveTapCount);
  });
}

// ============================================================
// ACTIONS: HEAL
// ============================================================

// Rolls 2d6 and heals the lower result (even rounds only).
// No faction bonuses in Stage 2. Ends the turn after overlay closes.
function handleHeal() {
  if (GAME_STATE.round % 2 !== 0) return;
  if (GAME_STATE.turn.hasAttacked || GAME_STATE.turn.hasHealed) return;

  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);

  _setActionsEnabled(false);

  doRoll(
    `${player.name} heals!`,
    6, 2,
    ([r1, r2]) => {
      const heal    = Math.min(r1, r2);
      const medics  = player.faction === 'Medics' ? 1 : 0;
      const before  = player.units;
      player.units  = clampUnits(player.units + heal + medics);
      const gained  = player.units - before;
      const medNote = medics ? ' (+1 Medics)' : '';

      logEvent(`${player.name} healed ${gained} units. (${player.units}/20) — rolled ${r1} & ${r2}${medNote}`);

      GAME_STATE.turn.hasHealed = true;
      return `+${gained} units (rolled ${r1} and ${r2})`;
    },
    () => {
      endTurn();
    }
  );
}

// ============================================================
// DICE ROLLING
// ============================================================

// Returns a random integer in [1, sides].
function rollDie(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

// Orchestrates a dice roll: shows overlay, animates dice, calls
// onSettle(rolls) when all dice land (game logic lives here),
// then hides the overlay and calls afterHide() to resume flow.
//
// onSettle(rolls)  — receives array of roll integers; optionally returns
//                    a result string shown briefly before overlay hides.
// afterHide()      — called after overlay fade-out; continue game flow here.
function doRoll(label, sides, diceCount, onSettle, afterHide) {
  const overlay  = document.getElementById('roll-overlay');
  const labelEl  = document.getElementById('roll-overlay-label');
  const diceRow  = document.getElementById('roll-overlay-dice');
  const resultEl = document.getElementById('roll-overlay-result');

  // Pre-compute final values so the animation is purely cosmetic
  const rolls = Array.from({ length: diceCount }, () => rollDie(sides));

  labelEl.textContent = label;
  resultEl.textContent = '';
  diceRow.innerHTML = rolls.map((_, i) =>
    `<div class="dice-face" id="rdie-${i}"></div>`
  ).join('');

  overlay.classList.add('active');

  let settled = 0;
  rolls.forEach((roll, i) => {
    const dir = (diceCount > 1 && i > 0) ? 'right' : 'left';
    animateDice(document.getElementById(`rdie-${i}`), roll, sides, () => {
      settled++;
      if (settled < diceCount) return;

      // All dice have landed — run game logic
      const resultText = onSettle(rolls);
      if (resultText) resultEl.textContent = resultText;

      setTimeout(() => {
        overlay.classList.remove('active');
        if (afterHide) afterHide();
      }, 1200);
    }, dir);
  });
}

// Animates a dice face by cycling pip displays with easing,
// then snaps to finalValue and applies the nat-1 / nat-max highlight.
// Calls onComplete when the face settles.
function animateDice(element, finalValue, sides, onComplete, direction) {
  const FRAMES = 10;
  let frame = 0;
  const tumbleCls = direction === 'right' ? 'dice-tumble-right' : 'dice-tumble-left';
  element.classList.add(tumbleCls);

  function tick() {
    if (frame < FRAMES) {
      const delay = 40 + Math.pow(frame / FRAMES, 2) * 220;
      element.innerHTML = renderPips(rollDie(sides));
      frame++;
      setTimeout(tick, delay);
    } else {
      element.classList.remove(tumbleCls);
      element.innerHTML = renderPips(finalValue);
      applyDiceHighlight(element, finalValue, sides);
      if (onComplete) onComplete(finalValue);
    }
  }

  tick();
}

// Applies gold (nat-max) or red (nat-one) highlight to a settled dice element.
function applyDiceHighlight(element, value, sides) {
  element.classList.remove('nat-max', 'nat-one');
  if (value === sides) element.classList.add('nat-max');
  if (value === 1)     element.classList.add('nat-one');
}

// ============================================================
// WIN CONDITION
// ============================================================

// Returns true if only 0–1 players remain. Shows winner screen.
// Call this after every elimination or damage application.
function checkWinCondition() {
  const living = getLivingPlayers();
  if (living.length > 1) return false;

  GAME_STATE.phase    = 'winner';
  GAME_STATE.winnerId = living.length === 1 ? living[0].id : null;
  renderWinnerScreen();
  showScreen('screen-winner');
  return true;
}

// Populates the winner screen with the surviving player's name and faction.
function renderWinnerScreen() {
  const winner = GAME_STATE.winnerId ? getPlayerById(GAME_STATE.winnerId) : null;
  document.getElementById('winner-display').innerHTML = winner
    ? `
        <div class="winner-name">${winner.name}</div>
        <div class="winner-faction">${winner.faction}</div>
        <div class="winner-units">${winner.units} unit${winner.units !== 1 ? 's' : ''} remaining</div>
      `
    : `<div class="winner-name">Draw</div>`;
}

// ============================================================
// DECK & CARDS
// ============================================================

// Draws the top card of the deck into a player's hand.
// If the hand is at the limit, the card goes to discard instead.
// Reshuffles the discard into the deck when the deck is exhausted.
function drawCard(playerId) {
  if (GAME_STATE.deck.length === 0) reshuffleDiscard();
  if (GAME_STATE.deck.length === 0) return;

  const player = getPlayerById(playerId);
  const card   = GAME_STATE.deck.shift();

  if (player.hand.length < getHandLimit(playerId)) {
    player.hand.push(card);
  } else {
    GAME_STATE.discard.push(card); // Hand full — card discarded
  }
}

// Shuffles all discard cards back into the deck.
function reshuffleDiscard() {
  if (GAME_STATE.discard.length === 0) return;
  GAME_STATE.deck    = shuffleArray([...GAME_STATE.discard]);
  GAME_STATE.discard = [];
  logEvent('Deck exhausted — discard pile reshuffled.');
}

// Returns the hand size limit: 4 for Commanders, 3 for everyone else.
function getHandLimit(playerId) {
  const player = getPlayerById(playerId);
  return player.faction === 'Commanders' ? 4 : 3;
}

// ============================================================
// BATTLE LOG
// ============================================================

// Prepends a message to the battle log (max 10 entries) and re-renders.
function logEvent(message) {
  GAME_STATE.battleLog.unshift(message);
  if (GAME_STATE.battleLog.length > 10) {
    GAME_STATE.battleLog = GAME_STATE.battleLog.slice(0, 10);
  }
  renderBattleLog();
}

// Updates the #battle-log DOM element with current log entries.
// The newest entry gets the log-new class for a brief highlight.
// Player names are prefixed with their turn-order number at render time.
function renderBattleLog() {
  const el = document.getElementById('battle-log');
  if (!el) return;

  if (GAME_STATE.battleLog.length === 0) {
    el.innerHTML = '<span class="log-empty">No events yet.</span>';
    return;
  }

  // Build name→"#N Name" substitution list, longest-name-first to avoid
  // substring clobbering. Use word-boundary regex so "Ali" ≠ "Alice".
  const subs = [...GAME_STATE.players]
    .filter(p => p.turnOrder)
    .sort((a, b) => b.name.length - a.name.length)
    .map(p => ({
      re: new RegExp(`\\b${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'),
      to: `#${p.turnOrder} ${p.name}`,
    }));

  const tag = msg => subs.reduce((s, { re, to }) => s.replace(re, to), msg);

  el.innerHTML = GAME_STATE.battleLog
    .map((msg, i) =>
      `<div class="log-entry${i === 0 ? ' log-new' : ''}">${tag(msg)}</div>`
    )
    .join('');
}

// ============================================================
// UTILITIES
// ============================================================

// Returns all players who have not been eliminated.
function getLivingPlayers() {
  return GAME_STATE.players.filter(p => !p.isEliminated);
}

// Finds and returns a player object by their ID string.
function getPlayerById(id) {
  return GAME_STATE.players.find(p => p.id === id);
}

// Clamps a unit value to the valid range [0, 20].
function clampUnits(value) {
  return Math.max(0, Math.min(20, value));
}

// ============================================================
// TURN SCREEN INTERNAL HELPERS
// ============================================================

// Enables or disables attack/heal buttons and all target buttons.
// Disabled during dice animation to prevent double-actions.
function _setActionsEnabled(enabled) {
  ['btn-attack', 'btn-heal'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !enabled;
  });
  document.querySelectorAll('.target-btn').forEach(btn => {
    btn.disabled = !enabled;
  });
}

// Shows an inline error message in the turn actions area.
function _showTurnError(msg) {
  const el = document.getElementById('turn-error');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
}

// Clears the turn screen error message.
function _clearTurnError() {
  const el = document.getElementById('turn-error');
  if (!el) return;
  el.textContent = '';
  el.classList.remove('visible');
}

// ============================================================
// DEFENSE INTERRUPT
// ============================================================

// After attack roll resolves, route to the defender's pass screen.
function _triggerDefensePass() {
  const defender = getPlayerById(GAME_STATE.attackContext.targetId);
  GAME_STATE.phase = 'defensePass';
  GAME_STATE.passContext = {
    toPlayerName: defender.name,
    subtitle: 'Incoming attack — choose your defense',
    onConfirm: showDefenseScreen,
  };
  setPassScreen();
  showScreen('screen-pass');
}

// Renders the defense screen. Suvi faction gets an auto-dodge roll first.
function showDefenseScreen() {
  GAME_STATE.phase = 'defense';
  const ctx      = GAME_STATE.attackContext;
  const defender = getPlayerById(ctx.targetId);

  if (defender.faction === 'Suvi (Rogue)') {
    doRoll(
      `${defender.name}'s Suvi dodge!`,
      6, 1,
      ([roll]) => {
        const attacker = getPlayerById(ctx.attackerId);
        if (roll <= 2) {
          ctx.suviDodged = true;
          ctx.finalDamage = 0;
          logEvent(`${defender.name} DODGED! (rolled ${roll}) — 0 damage.`);
          return 'DODGED! 0 damage!';
        }
        if (roll === 6) {
          const steal = Math.min(2, attacker.units - 1);
          if (steal > 0) {
            attacker.units = clampUnits(attacker.units - steal);
            defender.units = clampUnits(defender.units + steal);
            logEvent(`${defender.name}'s Suvi roll 6: stole ${steal} units from ${attacker.name}.`);
          }
        }
        return `No dodge (rolled ${roll}).`;
      },
      () => {
        if (ctx.suviDodged) { _applyAttackDamage(); return; }
        _renderDefenseContent();
      }
    );
    return;
  }

  _renderDefenseContent();
}

// Populates and shows the defense screen with the defender's defense options.
function _renderDefenseContent() {
  const ctx      = GAME_STATE.attackContext;
  const defender = getPlayerById(ctx.targetId);
  const attacker = getPlayerById(ctx.attackerId);

  document.getElementById('defense-player-name').textContent = defender.name;
  const incomingText = ctx.unblockableDamage > 0
    ? `${attacker.name} hits for ${ctx.finalDamage} (+${ctx.unblockableDamage} unblockable)`
    : `${attacker.name} hits for ${ctx.finalDamage}`;
  document.getElementById('defense-incoming').textContent = incomingText;

  const defenseCards = defender.hand
    .map((card, i) => ({ card, i }))
    .filter(({ card }) => card.type === 'defense');

  document.getElementById('defense-hand').innerHTML =
    defenseCards.length > 0
      ? defenseCards.map(({ card, i }) => renderDefenseCardComponent(card, i)).join('')
      : '<p class="hand-empty">No defense cards in hand</p>';

  showScreen('screen-defense');
}

// Returns HTML for a single card on the defense screen.
function renderDefenseCardComponent(card, handIndex) {
  const icon = TYPE_ICONS[card.type] || '🃏';
  return `
    <div class="card card-defense" onclick="handleDefenseChoice(${handIndex})">
      <div class="card-type-icon">${icon}</div>
      <div class="card-name">${card.name}</div>
      <p class="card-effect">${card.effectText}</p>
    </div>
  `;
}

// Called by a defense card tap or TAKE THE HIT (-1).
// Max 1 defense card per attack; safety-checks card type before accepting.
function handleDefenseChoice(cardIndex) {
  const ctx      = GAME_STATE.attackContext;
  const defender = getPlayerById(ctx.targetId);

  if (cardIndex === -1) {
    _applyAttackDamage();
    return;
  }

  const card = defender.hand[cardIndex];
  if (!card || card.type !== 'defense') return;

  defender.hand.splice(cardIndex, 1);
  GAME_STATE.discard.push(card);
  ctx.defenseCardPlayed = card.name;

  _resolveDefenseCard(card);
}

// Applies the defense card's mechanical effect, then calls _applyAttackDamage.
function _resolveDefenseCard(card) {
  const ctx      = GAME_STATE.attackContext;
  const defender = getPlayerById(ctx.targetId);
  const attacker = getPlayerById(ctx.attackerId);

  switch (card.name) {

    case 'Heavy Cover': {
      ctx.defenseReduction = ctx.finalDamage;
      ctx.finalDamage = 0;
      logEvent(`${defender.name} played Heavy Cover — attack fully blocked!`);
      _applyAttackDamage();
      break;
    }

    case 'Ambush': {
      const negated = Math.ceil(ctx.finalDamage / 2);
      ctx.defenseReduction = negated;
      ctx.finalDamage = ctx.finalDamage - negated;
      doRoll(
        `${defender.name}'s Ambush counter-attacks!`,
        6, 1,
        ([roll]) => {
          attacker.units = clampUnits(attacker.units - roll);
          logEvent(`${defender.name} played Ambush — ${negated} dmg negated, counter ${roll} to ${attacker.name}.`);
          return `Counter: ${roll} damage!`;
        },
        () => {
          if (attacker.units <= 0) {
            _startFinalStand(attacker, () => {
              if (checkWinCondition()) return;
              if (!attacker.isEliminated) _applyAttackDamage();
            });
            return;
          }
          if (checkWinCondition()) return;
          _applyAttackDamage();
        }
      );
      break;
    }

    case 'Return Fire': {
      doRoll(
        `${defender.name}'s Return Fire!`,
        6, 1,
        ([roll]) => {
          const orig      = ctx.finalDamage;
          const reduction = Math.min(roll, orig);
          const excess    = Math.max(0, roll - orig);
          ctx.defenseReduction = reduction;
          ctx.finalDamage = Math.max(0, orig - roll);
          if (excess > 0) {
            attacker.units = clampUnits(attacker.units - excess);
            logEvent(`${defender.name} played Return Fire — ${reduction} reduced, ${excess} reflected to ${attacker.name}.`);
            return `${excess} reflected!`;
          }
          logEvent(`${defender.name} played Return Fire — reduced by ${reduction}.`);
          return `Reduced by ${reduction}!`;
        },
        () => {
          if (attacker.units <= 0) {
            _startFinalStand(attacker, () => {
              if (checkWinCondition()) return;
              if (!attacker.isEliminated) _applyAttackDamage();
            });
            return;
          }
          if (checkWinCondition()) return;
          _applyAttackDamage();
        }
      );
      break;
    }

    case 'Light Cover': {
      doRoll(
        `${defender.name}'s Light Cover!`,
        4, 1,
        ([roll]) => {
          ctx.defenseReduction = Math.min(roll, ctx.finalDamage);
          ctx.finalDamage = Math.max(0, ctx.finalDamage - roll);
          logEvent(`${defender.name} played Light Cover — reduced ${ctx.defenseReduction} damage.`);
          return `Reduced by ${ctx.defenseReduction}!`;
        },
        () => {
          _applyAttackDamage();
        }
      );
      break;
    }

    default:
      _applyAttackDamage();
  }
}

// Applies blockable + unblockable damage to the defender, then resolves post-attack.
function _applyAttackDamage() {
  const ctx      = GAME_STATE.attackContext;
  const defender = getPlayerById(ctx.targetId);
  const attacker = getPlayerById(ctx.attackerId);

  // Tanks passive: first damage taken each round reduced by 1
  if (defender.faction === 'Tanks' && !defender.firstDamageTakenThisRound && ctx.finalDamage > 0) {
    ctx.finalDamage = Math.max(0, ctx.finalDamage - 1);
    defender.firstDamageTakenThisRound = true;
    logEvent(`${defender.name}'s Tanks: first-hit reduction (−1).`);
  }
  // Scavengers passive: reduce incoming by 1 when below 5 units
  if (defender.faction === 'Scavengers' && defender.units < 5 && ctx.finalDamage > 0) {
    ctx.finalDamage = Math.max(0, ctx.finalDamage - 1);
    logEvent(`${defender.name}'s Scavengers: −1 incoming (below 5 units).`);
  }

  const dmg = ctx.finalDamage + ctx.unblockableDamage;
  defender.units = clampUnits(defender.units - dmg);

  if (!ctx.defenseCardPlayed) {
    if (defender.units <= 0) {
      logEvent(`${attacker.name} attacked ${defender.name} — ${dmg} dmg. Final Stand!`);
    } else {
      logEvent(`${attacker.name} attacked ${defender.name} — ${dmg} dmg. (${defender.units} left)`);
    }
  } else if (dmg > 0) {
    if (defender.units <= 0) {
      logEvent(`${defender.name} at 0 despite defense — Final Stand!`);
    } else {
      logEvent(`${defender.name} took ${dmg} damage. (${defender.units} left)`);
    }
  }

  if (defender.units <= 0) {
    _startFinalStand(defender, () => {
      if (ctx.bunkerBusterPending && !defender.isEliminated) {
        if (checkWinCondition()) return;
        _fireBunkerBuster();
      } else {
        if (checkWinCondition()) return;
        _afterAttackResolved();
      }
    });
    return;
  }

  if (ctx.bunkerBusterPending) {
    if (checkWinCondition()) return;
    _fireBunkerBuster();
    return;
  }

  _afterAttackResolved();
}

// ============================================================
// OFFENSE CARD QUEUE
// ============================================================

// Moves an offense card from the player's hand into their queue.
function queueOffenseCard(handIndex) {
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const card   = player.hand[handIndex];
  if (!card || card.type !== 'offense') return;

  const cardEl = document.querySelector(`#player-hand .card[data-hand-index="${handIndex}"]`);
  if (cardEl) {
    cardEl.classList.add('card-flipping');
    setTimeout(() => {
      player.hand.splice(handIndex, 1);
      player.queuedCards.push(card);
      _refreshHandAndQueue(player);
    }, 260);
  } else {
    player.hand.splice(handIndex, 1);
    player.queuedCards.push(card);
    _refreshHandAndQueue(player);
  }
}

// Moves a card back from the queue into the player's hand.
function dequeueOffenseCard(queueIndex) {
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const card   = player.queuedCards[queueIndex];
  if (!card) return;
  player.queuedCards.splice(queueIndex, 1);
  player.hand.push(card);
  _refreshHandAndQueue(player);
}

// Shows a hint when a defense card is tapped outside of a defense interrupt.
function showDefenseCardHint() {
  _showTurnError('Play this card when you are attacked.');
}

// Re-renders the hand and queued-cards sections after a queue change.
function _refreshHandAndQueue(player) {
  document.getElementById('player-hand').innerHTML =
    player.hand.length > 0
      ? player.hand.map((c, i) => renderCardComponent(c, i, 'hand')).join('')
      : '<p class="hand-empty">No cards in hand</p>';
  document.getElementById('queued-cards').innerHTML = _renderQueuedCardsSection(player);
}

// Returns the queued-cards section HTML, or '' if nothing is queued.
function _renderQueuedCardsSection(player) {
  if (player.queuedCards.length === 0) return '';
  return player.queuedCards.map((card, i) => renderCardComponent(card, i, 'queue')).join('');
}

// Recursively prompts for each Kamikaze card's sacrifice amount, then calls doneCallback.
function _processQueuedKamikazes(kamikazes, attacker, doneCallback) {
  if (kamikazes.length === 0) { doneCallback(); return; }
  const rest         = kamikazes.slice(1);
  const maxSacrifice = Math.min(2, attacker.units - 1);
  if (maxSacrifice <= 0) {
    logEvent(`${attacker.name} played Kamikaze — no units to sacrifice.`);
    _processQueuedKamikazes(rest, attacker, doneCallback);
    return;
  }
  _showKamikazePrompt(maxSacrifice, (sacrifice) => {
    attacker.units = clampUnits(attacker.units - sacrifice);
    GAME_STATE.attackContext.unblockableDamage += sacrifice;
    logEvent(`${attacker.name} played Kamikaze — sacrificed ${sacrifice} unit${sacrifice > 1 ? 's' : ''}.`);
    _processQueuedKamikazes(rest, attacker, doneCallback);
  });
}

// Injects a styled overlay asking the attacker to choose 1 or 2 Kamikaze units.
function _showKamikazePrompt(maxSacrifice, onChoice) {
  const overlay = document.createElement('div');
  overlay.id    = 'kamikaze-overlay';
  overlay.className = 'roll-overlay active';
  overlay.style.pointerEvents = 'all';
  overlay.innerHTML = `
    <div class="roll-overlay-content" style="gap:28px">
      <p class="roll-label">Kamikaze — Sacrifice Units</p>
      <p style="font-family:var(--font-title);font-size:1rem;color:var(--text);letter-spacing:0.04em">
        How many units to sacrifice?
      </p>
      <div style="display:flex;gap:12px;width:100%">
        <button class="btn-primary btn-large" style="flex:1;font-size:1.8rem"
          onclick="document.getElementById('kamikaze-overlay').remove();window._kamikazeCb(1)">1</button>
        ${maxSacrifice >= 2
          ? `<button class="btn-primary btn-large" style="flex:1;font-size:1.8rem"
               onclick="document.getElementById('kamikaze-overlay').remove();window._kamikazeCb(2)">2</button>`
          : ''}
      </div>
    </div>
  `;
  window._kamikazeCb = onChoice;
  document.body.appendChild(overlay);
}

// Rolls dice, applies all passives + roll abilities, then routes to defense.
function _executeAttackRoll(attacker, target, loveTapCount) {
  let _roll = 0;
  const _fogLabel = GAME_STATE.attackContext.fogAttack ? '🌫️ Target: ' : '';
  doRoll(
    `${_fogLabel}${attacker.name} attacks ${target.name}!`,
    6, 1,
    ([roll]) => {
      _roll = roll;
      const ctx = GAME_STATE.attackContext;
      let bonus = 0;

      // Love Tap
      for (let i = 0; i < loveTapCount; i++) bonus += roll <= 3 ? 1 : 2;

      // Demolitionists carry-over from last roll-6
      if (attacker.nextAttackBonus > 0) {
        bonus += attacker.nextAttackBonus;
        attacker.nextAttackBonus = 0;
      }

      // ── Passives ─────────────────────────────────────────────
      if (attacker.faction === 'Raiders') {
        const maxU = Math.max(...getLivingPlayers().map(p => p.units));
        if (target.units === maxU) bonus += 1;
      }
      if (attacker.faction === 'Berserkers' && attacker.units < 10) bonus += 1;
      if (attacker.faction === 'Assassins') {
        if (ctx.intendedTargetId && ctx.intendedTargetId === attacker.lastAttackTargetId) bonus += 2;
      }
      if (attacker.faction === 'Sushi (Super Soldier)' && roll % 2 === 0) bonus += 1;

      // ── Roll abilities (sync) ────────────────────────────────
      if (attacker.faction === 'Raiders' && roll === 6)
        ctx.raidersReattack = true;
      if (attacker.faction === 'Medics' && roll >= 5) {
        attacker.units = clampUnits(attacker.units + 2);
        logEvent(`${attacker.name}'s Medics roll ${roll}: +2 units.`);
      }
      if (attacker.faction === 'Berserkers' && roll === 6)
        ctx.berserkersUnblockable = true;
      if (attacker.faction === 'Tanks' && roll === 4) {
        attacker.hand.push({ id: 'tmp-hc', name: 'Heavy Cover', type: 'defense', effectText: CARD_DEFS['Heavy Cover'].effect });
        logEvent(`${attacker.name}'s Tanks roll 4: free Heavy Cover added.`);
      }
      if (attacker.faction === 'Assassins' && roll === 6) bonus += 2;
      if (attacker.faction === 'Necromancers' && roll >= 5) ctx.necroLifestealPending = true;
      if (attacker.faction === 'Commanders' && roll === 5) {
        drawCard(attacker.id);
        logEvent(`${attacker.name}'s Commanders roll 5: drew a card.`);
      }
      if (attacker.faction === 'Scavengers' && roll >= 4) {
        if (GAME_STATE.discard.length > 0 && attacker.hand.length < getHandLimit(attacker.id)) {
          const si = Math.floor(Math.random() * GAME_STATE.discard.length);
          const sv = GAME_STATE.discard.splice(si, 1)[0];
          attacker.hand.push(sv);
          logEvent(`${attacker.name}'s Scavengers roll ${roll}: salvaged ${sv.name}.`);
        }
      }
      if (attacker.faction === 'Demolitionists' && roll === 6) {
        attacker.nextAttackBonus = 2;
        logEvent(`${attacker.name}'s Demolitionists roll 6: next attack +2.`);
      }
      if (attacker.faction === 'Sushi (Super Soldier)' && roll === 6) bonus += 1;
      if (attacker.faction === 'Sunny (Gambit)' && roll === 6 && attacker.gambitPool > 0) {
        const replenish = attacker.gambitPool;
        attacker.units = clampUnits(attacker.units + replenish);
        logEvent(`${attacker.name}'s Sunny roll 6: +${replenish} units from gambit pool.`);
        attacker.gambitPool = 0;
      }

      // Berserkers: move all damage to unblockable
      if (ctx.berserkersUnblockable) {
        ctx.unblockableDamage += roll + bonus;
        ctx.bonusDamage = 0;
        ctx.finalDamage = 0;
      } else {
        ctx.bonusDamage = bonus;
        ctx.finalDamage = roll + bonus;
      }
      ctx.dieRoll = roll;
      GAME_STATE.turn.hasAttacked = true;

      const total = ctx.berserkersUnblockable ? ctx.unblockableDamage : (roll + bonus);
      let label = roll === 6 ? 'Critical! ' : '';
      label += `${total} damage incoming!`;
      if (bonus > 0 && !ctx.berserkersUnblockable) label += ` (+${bonus} bonus)`;
      if (ctx.berserkersUnblockable) label += ' (UNBLOCKABLE)';
      return label;
    },
    () => {
      if (attacker.faction === 'Chaos Cult' && (_roll === 1 || _roll === 6)) {
        _chaosRoll(() => _triggerDefensePass());
      } else {
        _triggerDefensePass();
      }
    }
  );
}

// Rolls the Bunker Buster follow-up (d3, or d4 for Demolitionists) as unblockable damage.
function _fireBunkerBuster() {
  const ctx      = GAME_STATE.attackContext;
  const attacker = getPlayerById(ctx.attackerId);
  const defender = getPlayerById(ctx.targetId);
  const sides    = attacker.faction === 'Demolitionists' ? 4 : 3;

  doRoll(
    `${attacker.name}'s Bunker Buster!`,
    sides, 1,
    ([roll]) => {
      defender.units = clampUnits(defender.units - roll);
      const suffix = defender.units <= 0 ? ' Final Stand!' : ` (${defender.units} left)`;
      logEvent(`Bunker Buster: ${roll} unblockable to ${defender.name}.${suffix}`);
      return `${roll} unblockable damage!`;
    },
    () => {
      if (defender.units <= 0) {
        _startFinalStand(defender, () => {
          if (checkWinCondition()) return;
          _afterAttackResolved();
        });
        return;
      }
      if (checkWinCondition()) return;
      _afterAttackResolved();
    }
  );
}

// ============================================================
// FACTION PASSIVES & ROLL ABILITIES — helpers
// ============================================================

// Gives +2 units to every living Necromancer when any player is eliminated.
function _triggerNecroElim() {
  for (const p of getLivingPlayers()) {
    if (p.faction === 'Necromancers') {
      p.units = clampUnits(p.units + 2);
      logEvent(`${p.name}'s Necromancers: +2 units from elimination.`);
    }
  }
}

// Called after all attack damage (including Bunker Buster) has been applied.
// Handles Necro lifesteal and Raiders free reattack, then ends the turn.
function _afterAttackResolved() {
  const ctx      = GAME_STATE.attackContext;
  const attacker = getPlayerById(ctx.attackerId);

  // Necromancers lifesteal: heal floor(blockable_damage / 2)
  if (ctx.necroLifestealPending) {
    const steal = Math.floor(ctx.finalDamage / 2);
    if (steal > 0) {
      attacker.units = clampUnits(attacker.units + steal);
      logEvent(`${attacker.name}'s Necromancers lifesteal: +${steal} units.`);
    }
    ctx.necroLifestealPending = false;
  }

  // Raiders roll-6: free second attack (reset hasAttacked, return to turn screen)
  if (ctx.raidersReattack && !attacker.isEliminated) {
    ctx.raidersReattack = false;
    GAME_STATE.turn.hasAttacked = false;
    logEvent(`${attacker.name}'s Raiders: free second attack!`);
    renderTurnScreen();
    showScreen('screen-turn');
    return;
  }

  if (checkWinCondition()) return;
  endTurn();
}

// Chaos Cult roll 1 or 6: a random living player (not attacker) takes 1d4 damage.
function _chaosRoll(afterCb) {
  const attacker = getPlayerById(GAME_STATE.attackContext.attackerId);
  const pool     = getLivingPlayers().filter(p => p.id !== attacker.id);
  if (pool.length === 0) { afterCb(); return; }
  const victim   = pool[Math.floor(Math.random() * pool.length)];

  doRoll(
    `Chaos Cult! ${victim.name} is hit!`,
    4, 1,
    ([roll]) => {
      victim.units = clampUnits(victim.units - roll);
      const suffix = victim.units <= 0 ? ' Final Stand!' : ` (${victim.units} left)`;
      logEvent(`Chaos Cult: ${victim.name} takes ${roll} chaos damage.${suffix}`);
      return `${roll} chaos damage!`;
    },
    () => {
      if (victim.units <= 0) {
        _startFinalStand(victim, () => {
          if (checkWinCondition()) return;
          afterCb();
        });
        return;
      }
      if (checkWinCondition()) return;
      afterCb();
    }
  );
}

// ── Sunny (Gambit) ──────────────────────────────────────────

// Shows or hides the GAMBIT button depending on faction + gambitUsed flag.
function _updateGambitButton(player) {
  const actions = document.querySelector('.action-buttons');
  if (!actions) return;
  let btn = document.getElementById('btn-gambit');
  const show = player.faction === 'Sunny (Gambit)' && !GAME_STATE.turn.gambitUsed;
  if (show) {
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-gambit';
      btn.className = 'btn-secondary';
      btn.style.cssText = 'border-color:var(--amber);color:var(--amber)';
      btn.onclick = handleGambit;
      actions.appendChild(btn);
    }
    btn.textContent = 'GAMBIT';
    btn.style.display = '';
  } else if (btn) {
    btn.style.display = 'none';
  }
}

// Opens the Gambit target-picker overlay.
function handleGambit() {
  if (GAME_STATE.turn.gambitUsed) return;
  const player  = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const targets = getLivingPlayers().filter(p => p.id !== player.id);
  if (targets.length === 0 || player.units <= 1) return;

  const overlay = document.createElement('div');
  overlay.id = 'gambit-overlay';
  overlay.className = 'roll-overlay active';
  overlay.style.pointerEvents = 'all';
  overlay.innerHTML = `
    <div class="roll-overlay-content" style="gap:20px">
      <p class="roll-label">Gambit — Give 2 Units</p>
      <div style="display:flex;flex-direction:column;gap:8px;width:100%">
        ${targets.map(t =>
          `<button class="btn-secondary btn-large" style="font-size:0.9rem"
            onclick="document.getElementById('gambit-overlay').remove();_executeGambit('${t.id}')">
            ${t.name} (${t.units} units)
          </button>`
        ).join('')}
      </div>
      <button class="btn-danger"
        style="width:100%;padding:10px;border-radius:8px;font-family:var(--font-title);font-size:0.8rem"
        onclick="document.getElementById('gambit-overlay').remove()">Cancel</button>
    </div>
  `;
  document.body.appendChild(overlay);
}

// Transfers 2 units from Sunny to the target, updates gambitPool, peeks deck.
function _executeGambit(targetId) {
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const target = getPlayerById(targetId);
  const give   = Math.min(2, player.units - 1);

  player.units = clampUnits(player.units - give);
  target.units = clampUnits(target.units + give);
  player.gambitPool = (player.gambitPool || 0) + give;
  GAME_STATE.turn.gambitUsed = true;
  logEvent(`${player.name}'s Gambit: gave ${give} units to ${target.name}.`);

  if (GAME_STATE.deck.length === 0) reshuffleDiscard();
  const peek = GAME_STATE.deck.slice(0, Math.min(2, GAME_STATE.deck.length));
  if (peek.length === 0) { renderTurnScreen(); return; }
  _showGambitPeek(peek);
}

// Shows the top 1–2 deck cards. Player taps which to keep on top.
function _showGambitPeek(peekCards) {
  const overlay = document.createElement('div');
  overlay.id = 'gambit-peek-overlay';
  overlay.className = 'roll-overlay active';
  overlay.style.pointerEvents = 'all';
  overlay.innerHTML = `
    <div class="roll-overlay-content" style="gap:16px">
      <p class="roll-label">Peek — Tap to Keep on Top</p>
      <p style="font-size:0.72rem;color:var(--text-muted);font-family:var(--font);text-align:center">
        The other card goes to the bottom.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;width:100%">
        ${peekCards.map((c, i) => `
          <div class="card card-${c.type}" onclick="_gambitKeepTop(${i})" style="cursor:pointer">
            <div class="card-type-icon">${TYPE_ICONS[c.type] || '🃏'}</div>
            <div class="card-name">${c.name}</div>
            <p class="card-effect">${c.effectText}</p>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

// Reorders the top 2 deck cards based on player's choice.
function _gambitKeepTop(keepIndex) {
  document.getElementById('gambit-peek-overlay').remove();
  const cards = GAME_STATE.deck.splice(0, 2);
  const other = keepIndex === 0 ? 1 : 0;
  if (cards[other] !== undefined)    GAME_STATE.deck.push(cards[other]);
  if (cards[keepIndex] !== undefined) GAME_STATE.deck.unshift(cards[keepIndex]);
  renderTurnScreen();
}

// ============================================================
// INSTANT CARDS — Reinforcements, Fog of War, Counter
// ============================================================

// Entry point for utility card clicks from the hand.
function playInstantCard(handIndex) {
  const player = getPlayerById(GAME_STATE.turn.currentPlayerId);
  const card   = player.hand[handIndex];
  if (!card) return;

  const doPlay = () => {
    if (card.name === 'Reinforcements') {
      player.hand.splice(handIndex, 1);
      GAME_STATE.discard.push(card);
      _showCounterCheck('Reinforcements', () => _applyReinforcements(player));
    } else if (card.name === 'Fog of War') {
      player.hand.splice(handIndex, 1);
      GAME_STATE.discard.push(card);
      _showCounterCheck('Fog of War', () => _applyFogOfWar(player));
    }
  };

  const cardEl = document.querySelector(`#player-hand .card[data-hand-index="${handIndex}"]`);
  if (cardEl) {
    cardEl.classList.add('card-playing');
    setTimeout(doPlay, 290);
  } else {
    doPlay();
  }
}

function _applyReinforcements(player) {
  const gain   = player.units < 5 ? 6 : 3;
  const before = player.units;
  player.units = clampUnits(player.units + gain);
  logEvent(`${player.name} played Reinforcements — +${player.units - before} units. (${player.units}/20)`);
  renderTurnScreen();
}

function _applyFogOfWar(player) {
  GAME_STATE.fog = { active: true, ownerId: player.id, expiresOnTurnOf: player.id };
  logEvent(`${player.name} played Fog of War — attacks hit random targets until their next turn.`);
  _onFogPlayed(player.id);
  renderTurnScreen();
}

// Called whenever Fog of War resolves. Chaos Cult passive: draw a card.
function _onFogPlayed(_ownerId) {
  for (const p of getLivingPlayers()) {
    if (p.faction === 'Chaos Cult') {
      drawCard(p.id);
      logEvent(`${p.name}'s Chaos Cult: drew a card from Fog of War.`);
    }
  }
}

// Shows a counter-check overlay before applying an instant card's effect.
function _showCounterCheck(effectName, onResolve) {
  const overlay = document.createElement('div');
  overlay.id    = 'counter-overlay';
  overlay.className = 'roll-overlay active';
  overlay.style.pointerEvents = 'all';
  overlay.innerHTML = `
    <div class="roll-overlay-content" style="gap:24px">
      <p class="roll-label">${effectName} played</p>
      <p style="font-family:var(--font-title);font-size:0.95rem;color:var(--text);
                letter-spacing:0.04em;text-align:center;line-height:1.5">
        Does anyone hold a Counter?
        <br><span style="font-size:0.75rem;color:var(--text-muted);font-family:var(--font);
                          letter-spacing:0">Pass the device if yes.</span>
      </p>
      <div style="display:flex;flex-direction:column;gap:10px;width:100%">
        <button class="btn-secondary btn-large"
          onclick="_counterCheckYes()">YES — Play Counter</button>
        <button class="btn-primary btn-large"
          onclick="document.getElementById('counter-overlay').remove();window._counterOnResolve()">
          No Counter — Continue
        </button>
      </div>
    </div>
  `;
  window._counterOnResolve = onResolve;
  document.body.appendChild(overlay);
}

// Called when "YES — Play Counter" is tapped. Replaces overlay with a player picker.
function _counterCheckYes() {
  document.getElementById('counter-overlay').remove();
  const living  = getLivingPlayers();
  const overlay = document.createElement('div');
  overlay.id    = 'counter-picker-overlay';
  overlay.className = 'roll-overlay active';
  overlay.style.pointerEvents = 'all';
  overlay.innerHTML = `
    <div class="roll-overlay-content" style="gap:20px">
      <p class="roll-label">Who is playing Counter?</p>
      <div style="display:flex;flex-direction:column;gap:8px;width:100%">
        ${living.map(p =>
          `<button class="btn-secondary btn-large" style="font-size:0.9rem"
            onclick="document.getElementById('counter-picker-overlay').remove();_applyCounter('${p.id}')">
            ${p.name}
          </button>`
        ).join('')}
      </div>
      <button class="btn-danger"
        style="width:100%;padding:12px;border-radius:8px;font-family:var(--font-title);font-size:0.85rem;letter-spacing:0.1em"
        onclick="document.getElementById('counter-picker-overlay').remove();window._counterOnResolve()">
        Cancel — No Counter
      </button>
    </div>
  `;
  document.body.appendChild(overlay);
}

// Finds and plays a Counter from playerId's hand. Cancels the effect if found.
function _applyCounter(playerId) {
  const player = getPlayerById(playerId);
  const idx    = player.hand.findIndex(c => c.name === 'Counter');
  if (idx === -1) {
    logEvent(`${player.name} had no Counter — effect resolves.`);
    window._counterOnResolve();
    return;
  }
  const card = player.hand.splice(idx, 1)[0];
  GAME_STATE.discard.push(card);
  logEvent(`${player.name} played Counter — effect cancelled!`);
  renderTurnScreen();
}

// ============================================================
// FINAL STAND
// ============================================================

// Called whenever a player's units reach 0 instead of marking isEliminated directly.
// Builds the clockwise opponent queue, shows pass → Final Stand screen.
function _startFinalStand(challenger, onComplete) {
  challenger.isInFinalStand = true;
  challenger.units = 0;

  // Clockwise opponents (skip eliminated and any other active Final Stand players)
  const challIdx = GAME_STATE.players.findIndex(p => p.id === challenger.id);
  const ordered  = [];
  for (let i = 1; i <= GAME_STATE.players.length; i++) {
    const p = GAME_STATE.players[(challIdx + i) % GAME_STATE.players.length];
    if (!p.isEliminated && !p.isInFinalStand) ordered.push(p.id);
  }

  if (ordered.length === 0) {
    challenger.isInFinalStand = false;
    challenger.units = 8;
    logEvent(`${challenger.name} survives Final Stand unopposed — restored to 8 units.`);
    if (onComplete) onComplete();
    return;
  }

  GAME_STATE.finalStand = {
    active:            true,
    challengerId:      challenger.id,
    currentOpponentId: ordered[0],
    pendingOpponents:  ordered.slice(1),
    challengerRoll:    0,
    opponentRoll:      0,
    onComplete,
  };

  GAME_STATE.passContext = {
    toPlayerName: challenger.name,
    subtitle:     'Final Stand — fight for survival',
    onConfirm:    _showFinalStandScreen,
  };
  setPassScreen();
  showScreen('screen-pass');
}

// Populates and activates the existing #screen-final-stand.
function _showFinalStandScreen() {
  const fs         = GAME_STATE.finalStand;
  const challenger = getPlayerById(fs.challengerId);
  const opponent   = getPlayerById(fs.currentOpponentId);

  document.getElementById('final-stand-players').innerHTML = `
    <div class="fs-player">
      <div class="fs-player-name">${challenger.name}</div>
      <div class="fs-player-faction">${challenger.faction}</div>
    </div>
    <div class="fs-vs">VS</div>
    <div class="fs-player">
      <div class="fs-player-name">${opponent.name}</div>
      <div class="fs-player-faction">${opponent.faction}</div>
    </div>
  `;
  document.getElementById('final-stand-dice').innerHTML = `
    <div id="fs-die-challenger" class="dice-face"></div>
    <div id="fs-die-opponent" class="dice-face"></div>
  `;
  document.getElementById('final-stand-result').textContent = '';
  document.getElementById('btn-final-roll').disabled = false;

  logEvent(`${challenger.name} makes a Final Stand against ${opponent.name}!`);
  showScreen('screen-final-stand');
}

// Animates both dice simultaneously, compares results, advances state machine.
// Ties reroll automatically after a brief pause.
function resolveFinalStandRoll() {
  const btn = document.getElementById('btn-final-roll');
  btn.disabled = true;

  const fs        = GAME_STATE.finalStand;
  const challRoll = rollDie(6);
  const oppRoll   = rollDie(6);

  document.getElementById('final-stand-dice').innerHTML = `
    <div id="fs-die-challenger" class="dice-face"></div>
    <div id="fs-die-opponent" class="dice-face"></div>
  `;

  let settled = 0;
  const onBothSettled = () => {
    const resultEl   = document.getElementById('final-stand-result');
    const challenger = getPlayerById(fs.challengerId);
    const opponent   = getPlayerById(fs.currentOpponentId);

    if (challRoll === oppRoll) {
      resultEl.textContent = `TIE (${challRoll} vs ${oppRoll}) — Rolling again…`;
      logEvent(`Final Stand tie: ${challenger.name} and ${opponent.name} both rolled ${challRoll}.`);
      setTimeout(() => { btn.disabled = false; resolveFinalStandRoll(); }, 1400);
      return;
    }

    if (challRoll > oppRoll) {
      resultEl.textContent = `${challenger.name} wins! (${challRoll} vs ${oppRoll})`;
      logEvent(`Final Stand: ${challenger.name} beats ${opponent.name}! (${challRoll} vs ${oppRoll})`);
      setTimeout(_advanceFinalStand, 1600);
    } else {
      resultEl.textContent = `${opponent.name} wins — ${challenger.name} falls! (${oppRoll} vs ${challRoll})`;
      logEvent(`Final Stand: ${challenger.name} eliminated by ${opponent.name}. (${challRoll} vs ${oppRoll})`);
      setTimeout(_finalStandChallengerLost, 1600);
    }
  };

  animateDice(document.getElementById('fs-die-challenger'), challRoll, 6, () => {
    settled++;
    if (settled === 2) onBothSettled();
  }, 'left');
  animateDice(document.getElementById('fs-die-opponent'), oppRoll, 6, () => {
    settled++;
    if (settled === 2) onBothSettled();
  }, 'right');
}

// Challenger beat the current opponent — move to the next or declare survival.
function _advanceFinalStand() {
  const fs = GAME_STATE.finalStand;

  if (fs.pendingOpponents.length === 0) {
    const challenger = getPlayerById(fs.challengerId);
    challenger.isInFinalStand = false;
    challenger.units = 8;
    GAME_STATE.finalStand.active = false;
    logEvent(`${challenger.name} survived every Final Stand — restored to 8 units!`);
    const onComplete = fs.onComplete;
    fs.onComplete = null;
    if (onComplete) onComplete();
    return;
  }

  fs.currentOpponentId = fs.pendingOpponents.shift();
  const challenger = getPlayerById(fs.challengerId);

  GAME_STATE.passContext = {
    toPlayerName: challenger.name,
    subtitle:     `Final Stand — vs ${getPlayerById(fs.currentOpponentId).name}`,
    onConfirm:    _showFinalStandScreen,
  };
  setPassScreen();
  showScreen('screen-pass');
}

// Challenger lost — eliminate, trigger Necro passive, resume game flow.
function _finalStandChallengerLost() {
  const fs         = GAME_STATE.finalStand;
  const challenger = getPlayerById(fs.challengerId);
  challenger.isInFinalStand = false;
  challenger.isEliminated   = true;
  GAME_STATE.finalStand.active = false;
  GAME_STATE.stalemate.noElimRoundsCount = 0;
  _triggerNecroElim();
  const onComplete = fs.onComplete;
  fs.onComplete = null;
  if (onComplete) onComplete();
}

// ============================================================
// DUEL OF FATES
// ============================================================

// Triggered from startTurn() when 2 players remain and noElimRoundsCount >= 5.
function _triggerDuelOfFates() {
  const living = getLivingPlayers();
  GAME_STATE.duelOfFates = {
    active:           true,
    player1Id:        living[0].id,
    player2Id:        living[1].id,
    rolls:            { p1: [], p2: [] },
    currentRollIndex: 0,
    suddenDeath:      false,
    pendingRolls:     { p1: null, p2: null },
  };
  logEvent('⚔ DUEL OF FATES — the stalemate ends here!');
  _showDuelOfFatesScreen();
}

// Injects a full-screen Duel of Fates overlay (reuses existing dramatic CSS classes).
function _showDuelOfFatesScreen() {
  const existing = document.getElementById('duel-screen');
  if (existing) existing.remove();

  const dof = GAME_STATE.duelOfFates;
  const p1  = getPlayerById(dof.player1Id);
  const p2  = getPlayerById(dof.player2Id);

  const div = document.createElement('div');
  div.id        = 'duel-screen';
  div.className = 'screen screen-dramatic active';
  div.style.cssText = 'position:fixed;inset:0;z-index:200';
  div.innerHTML = `
    <div class="final-stand-content">
      <div class="dramatic-title">DUEL OF FATES</div>
      <div class="final-stand-players">
        <div class="fs-player">
          <div class="fs-player-name">${p1.name}</div>
          <div class="fs-player-faction">${p1.faction}</div>
          <div id="duel-total-p1"
               style="font-size:2rem;font-family:var(--font-title);color:var(--amber);margin-top:6px">0</div>
        </div>
        <div class="fs-vs">VS</div>
        <div class="fs-player">
          <div class="fs-player-name">${p2.name}</div>
          <div class="fs-player-faction">${p2.faction}</div>
          <div id="duel-total-p2"
               style="font-size:2rem;font-family:var(--font-title);color:var(--amber);margin-top:6px">0</div>
        </div>
      </div>
      <div id="duel-roll-label"
           style="font-family:var(--font-title);font-size:0.85rem;color:var(--text-muted);
                  letter-spacing:0.1em;margin-top:8px">
        ROLL 1 OF 5
      </div>
      <div id="duel-dice" class="dice-row" style="margin:16px 0"></div>
      <button id="btn-duel-roll" class="btn-primary btn-large" onclick="resolveDuelRoll()">ROLL</button>
      <div id="duel-result" class="final-stand-result"></div>
    </div>
  `;
  document.body.appendChild(div);
}

// Rolls one pair of dice. Accumulates totals over 5 rounds, then resolves winner.
function resolveDuelRoll() {
  const btn = document.getElementById('btn-duel-roll');
  if (btn) btn.disabled = true;

  const dof    = GAME_STATE.duelOfFates;
  const p1Roll = rollDie(6);
  const p2Roll = rollDie(6);

  document.getElementById('duel-dice').innerHTML = `
    <div id="duel-die-p1" class="dice-face"></div>
    <div id="duel-die-p2" class="dice-face"></div>
  `;

  let settled = 0;
  const onBothSettled = () => {
    const labelEl  = document.getElementById('duel-roll-label');
    const resultEl = document.getElementById('duel-result');
    const t1El     = document.getElementById('duel-total-p1');
    const t2El     = document.getElementById('duel-total-p2');
    const p1       = getPlayerById(dof.player1Id);
    const p2       = getPlayerById(dof.player2Id);

    if (dof.suddenDeath) {
      if (p1Roll === p2Roll) {
        if (resultEl) resultEl.textContent = `TIE again (${p1Roll}) — rolling again…`;
        setTimeout(() => { if (btn) btn.disabled = false; }, 1400);
      } else {
        _duelFinish(p1Roll > p2Roll ? dof.player1Id : dof.player2Id);
      }
      return;
    }

    dof.rolls.p1.push(p1Roll);
    dof.rolls.p2.push(p2Roll);
    dof.currentRollIndex++;

    const total1 = dof.rolls.p1.reduce((a, b) => a + b, 0);
    const total2 = dof.rolls.p2.reduce((a, b) => a + b, 0);
    if (t1El) t1El.textContent = total1;
    if (t2El) t2El.textContent = total2;

    if (dof.currentRollIndex < 5) {
      if (labelEl) labelEl.textContent = `ROLL ${dof.currentRollIndex + 1} OF 5`;
      if (resultEl) resultEl.textContent = `${p1.name}: ${total1} — ${p2.name}: ${total2}`;
      setTimeout(() => { if (btn) btn.disabled = false; }, 1200);
    } else {
      if (total1 === total2) {
        if (labelEl) labelEl.textContent = 'SUDDEN DEATH';
        if (resultEl) resultEl.textContent = `TIED ${total1}–${total2} — one roll decides all!`;
        dof.suddenDeath = true;
        setTimeout(() => { if (btn) btn.disabled = false; }, 1400);
      } else {
        _duelFinish(total1 > total2 ? dof.player1Id : dof.player2Id);
      }
    }
  };

  animateDice(document.getElementById('duel-die-p1'), p1Roll, 6, () => {
    settled++;
    if (settled === 2) onBothSettled();
  }, 'left');
  animateDice(document.getElementById('duel-die-p2'), p2Roll, 6, () => {
    settled++;
    if (settled === 2) onBothSettled();
  }, 'right');
}

// Eliminates the loser, removes the overlay, triggers win condition.
function _duelFinish(winnerId) {
  const dof    = GAME_STATE.duelOfFates;
  const loserId = winnerId === dof.player1Id ? dof.player2Id : dof.player1Id;
  const loser   = getPlayerById(loserId);
  const winner  = getPlayerById(winnerId);
  const total1  = dof.rolls.p1.reduce((a, b) => a + b, 0);
  const total2  = dof.rolls.p2.reduce((a, b) => a + b, 0);
  const wScore  = winnerId === dof.player1Id ? total1 : total2;
  const lScore  = winnerId === dof.player1Id ? total2 : total1;

  loser.isEliminated = true;
  dof.active = false;
  GAME_STATE.stalemate.noElimRoundsCount = 0;

  logEvent(`⚔ Duel of Fates: ${winner.name} wins (${wScore}–${lScore})! ${loser.name} eliminated.`);
  _triggerNecroElim();

  const screen = document.getElementById('duel-screen');
  if (screen) screen.remove();

  checkWinCondition();
}

// ============================================================
// ENTRY POINT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  renderSetupScreen();
  showScreen('screen-setup');
});
