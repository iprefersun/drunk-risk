'use strict';

// ============================================================
// MULTIPLAYER.JS — Supabase realtime layer for Fog of War
// Loads after game.js. Wraps showScreen() to intercept every
// pass-screen handoff and route it to the correct device.
// All existing game.js logic remains unchanged.
// ============================================================

const SUPABASE_URL      = 'https://fsfvglmfbzvpekwtmiol.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzZnZnbG1mYnp2cGVrd3RtaW9sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2Mjk0OTksImV4cCI6MjA5NDIwNTQ5OX0.sV0iOAtMxAL3NIKdEoWJnBiXjHENRIXS0B-SWkTA5A0';

// ── Device identity (persists across reloads) ────────────────
let _deviceId = sessionStorage.getItem('dr_device_id');
if (!_deviceId) {
  _deviceId = crypto.randomUUID();
  sessionStorage.setItem('dr_device_id', _deviceId);
}

// ── Runtime state ─────────────────────────────────────────────
const MP = {
  enabled:      false,  // true once game is in progress
  isHost:       false,
  roomCode:     null,
  gameId:       null,
  myPlayerName: null,   // name this device registered with
  client:       null,
  channel:      null,
  _pushing:     false,  // echo-back guard
  duelRole:     null,   // 'p1' | 'p2' — set when a duel starts in MP mode
};

// Captured at hook installation — lets other functions
// call the real showScreen without re-triggering the wrapper.
let _origShowScreen;

// Prevents calling _mpRevealDuelRound twice for the same round.
let _mpDuelRevealKey = null;

// Tracks the last TOR rolling-IDs array so we don't re-trigger the animation.
let _mpLastTorRollingIds = null;

// ============================================================
// BOOT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  _injectStyles();
  _injectLobbyButton();
  _injectLobbyOverlay();
  _installHooks();
  MP.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
});

// ============================================================
// INJECTED STYLES
// ============================================================
function _injectStyles() {
  const el = document.createElement('style');
  el.textContent = `
    .mp-lobby-btn-wrap {
      text-align: center;
      padding: 4px 0 8px;
    }
    .mp-lobby-btn {
      background: none;
      border: 1px solid var(--border);
      color: var(--text-dim);
      font-family: var(--font-title);
      font-size: 0.7rem;
      letter-spacing: 0.12em;
      padding: 7px 20px;
      border-radius: 7px;
      cursor: pointer;
      transition: color 0.15s, border-color 0.15s;
    }
    .mp-lobby-btn:hover { color: var(--amber); border-color: var(--amber); }

    .mp-overlay {
      position: fixed; inset: 0; z-index: 400;
      background: var(--bg);
      display: flex; align-items: center; justify-content: center;
      padding: 20px;
    }
    .mp-overlay.mp-hidden { display: none; }

    .mp-box {
      width: 100%; max-width: 380px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 26px 22px;
      display: flex; flex-direction: column; gap: 12px;
      max-height: 90vh; overflow-y: auto;
    }

    .mp-title {
      font-family: var(--font-title);
      font-size: 1.3rem;
      letter-spacing: 0.15em;
      color: var(--amber);
      text-align: center;
      margin: 0 0 2px;
    }

    .mp-error {
      color: #f87171;
      font-size: 0.78rem;
      text-align: center;
      min-height: 1.1em;
    }

    .mp-label {
      font-size: 0.7rem;
      color: var(--text-dim);
      letter-spacing: 0.08em;
      margin-bottom: 3px;
    }

    .mp-input, .mp-select {
      width: 100%;
      box-sizing: border-box;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: 0.95rem;
      padding: 10px 12px;
    }

    .mp-divider {
      text-align: center;
      color: var(--text-dim);
      font-size: 0.75rem;
    }

    .mp-code-row {
      display: flex; gap: 8px;
    }

    .mp-code-input {
      flex: 1;
      box-sizing: border-box;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-family: var(--font-title);
      font-size: 1.4rem;
      letter-spacing: 0.35em;
      text-align: center;
      padding: 8px 4px;
      text-transform: uppercase;
    }

    .mp-room-code {
      font-family: var(--font-title);
      font-size: 2.2rem;
      letter-spacing: 0.45em;
      color: var(--amber);
      text-align: center;
      border: 2px dashed var(--border);
      border-radius: 10px;
      padding: 12px 6px 12px 14px;
    }

    .mp-room-code-sub {
      font-size: 0.62rem;
      color: var(--text-dim);
      letter-spacing: 0.09em;
      text-align: center;
      margin-top: -4px;
    }

    .mp-player-list {
      background: var(--surface-2);
      border-radius: 8px;
      padding: 10px 14px;
      min-height: 56px;
      max-height: 180px;
      overflow-y: auto;
      display: flex; flex-direction: column; gap: 5px;
    }

    .mp-player-item {
      font-size: 0.85rem;
      color: var(--text);
      padding: 3px 0;
      border-bottom: 1px solid var(--border-soft);
    }
    .mp-player-item:last-child { border-bottom: none; }

    .mp-player-faction {
      color: var(--text-dim);
      font-size: 0.75em;
    }

    .mp-waiting-note {
      font-size: 0.72rem;
      color: var(--text-dim);
      text-align: center;
      letter-spacing: 0.06em;
    }

    .mp-hidden { display: none !important; }

    /* Waiting overlay shown on non-active devices */
    .mp-wait-overlay {
      position: fixed; inset: 0; z-index: 150;
      background: rgba(0, 0, 0, 0.88);
      display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      gap: 10px;
      pointer-events: none;
    }

    .mp-wait-spinner {
      width: 36px; height: 36px;
      border: 3px solid var(--border);
      border-top-color: var(--amber);
      border-radius: 50%;
      animation: _mp_spin 0.9s linear infinite;
    }

    @keyframes _mp_spin { to { transform: rotate(360deg); } }

    .mp-wait-label {
      font-size: 0.72rem;
      color: var(--text-dim);
      letter-spacing: 0.12em;
    }

    .mp-wait-name {
      font-family: var(--font-title);
      font-size: 1.5rem;
      letter-spacing: 0.14em;
      color: var(--text);
    }

    /* Non-blocking amber banner that replaces the full-screen overlay */
    .mp-wait-banner {
      position: fixed; top: 0; left: 0; right: 0; z-index: 150;
      background: rgba(217, 119, 6, 0.12);
      border-bottom: 1px solid var(--amber);
      padding: 8px 16px;
      display: flex; align-items: center; gap: 10px;
    }
    .mp-wait-banner-spinner {
      width: 14px; height: 14px;
      border: 2px solid rgba(217, 119, 6, 0.3);
      border-top-color: var(--amber);
      border-radius: 50%;
      animation: _mp_spin 0.9s linear infinite;
      flex-shrink: 0;
    }
    .mp-wait-banner-text {
      font-size: 0.7rem;
      color: var(--amber);
      letter-spacing: 0.1em;
    }
  `;
  document.head.appendChild(el);
}

// ============================================================
// UI INJECTION
// ============================================================

function _injectLobbyButton() {
  const footer = document.querySelector('.setup-footer');
  if (!footer) return;
  const wrap = document.createElement('div');
  wrap.className = 'mp-lobby-btn-wrap';
  wrap.innerHTML = `<button class="mp-lobby-btn" onclick="mpShowLobby()">⚡ MULTIPLAYER</button>`;
  footer.before(wrap);
}

function _injectLobbyOverlay() {
  const factionOpts = Object.keys(FACTIONS)
    .map(f => `<option value="${f}">${f}</option>`)
    .join('');

  const div = document.createElement('div');
  div.id        = 'mp-overlay';
  div.className = 'mp-overlay mp-hidden';
  div.innerHTML = `
    <div class="mp-box">
      <h2 class="mp-title">MULTIPLAYER</h2>
      <div id="mp-error" class="mp-error"></div>

      <!-- Panel 1: register + create / join -->
      <div id="mp-register-panel">
        <div class="mp-label">YOUR NAME</div>
        <input id="mp-name" class="mp-input" maxlength="14" placeholder="Enter your name"
               autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false">
        <div class="mp-label" style="margin-top:10px">YOUR FACTION</div>
        <select id="mp-faction" class="mp-select">
          <option value="">— Choose faction —</option>
          ${factionOpts}
        </select>
        <button class="btn-primary" style="margin-top:14px;width:100%"
                onclick="mpCreate()">CREATE GAME</button>
        <div class="mp-divider" style="margin:8px 0">— or join —</div>
        <div class="mp-code-row">
          <input id="mp-join-code" class="mp-code-input" maxlength="4" placeholder="CODE"
                 autocomplete="off">
          <button class="btn-primary" onclick="mpJoin()">JOIN</button>
        </div>
      </div>

      <!-- Panel 2: waiting room -->
      <div id="mp-waiting-panel" class="mp-hidden">
        <div id="mp-room-code-display" class="mp-room-code"></div>
        <div class="mp-room-code-sub">SHARE THIS CODE WITH OTHER PLAYERS</div>
        <div id="mp-lobby-players" class="mp-player-list"></div>
        <div id="mp-waiting-note" class="mp-waiting-note">Waiting for players…</div>
        <button id="mp-start-btn" class="btn-primary mp-hidden"
                style="width:100%;margin-top:4px"
                onclick="mpHostStart()">START GAME</button>
      </div>

      <button class="btn-secondary" style="width:100%;margin-top:2px"
              onclick="mpHideLobby()">BACK</button>
    </div>
  `;
  document.body.appendChild(div);
}

// ============================================================
// LOBBY ACTIONS  (exposed as globals for onclick handlers)
// ============================================================

function mpShowLobby() {
  document.getElementById('mp-overlay').classList.remove('mp-hidden');
}

function mpHideLobby() {
  document.getElementById('mp-overlay').classList.add('mp-hidden');
}

function _mpErr(msg)     { document.getElementById('mp-error').textContent = msg; }
function _mpClearErr()   { document.getElementById('mp-error').textContent = ''; }

function _mpValidateReg() {
  const name    = (document.getElementById('mp-name').value || '').trim();
  const faction = document.getElementById('mp-faction').value;
  if (!name)    { _mpErr('Enter your name.');    return null; }
  if (!faction) { _mpErr('Choose a faction.'); return null; }
  _mpClearErr();
  return { name, faction };
}

async function mpCreate() {
  const reg = _mpValidateReg();
  if (!reg) return;

  const code = _generateCode();

  const { data: gameRow, error: gameErr } = await MP.client
    .from('games')
    .insert({ room_code: code, status: 'waiting' })
    .select()
    .single();

  if (gameErr) { _mpErr('Could not create game — try again.'); console.error(gameErr); return; }

  MP.roomCode     = code;
  MP.gameId       = gameRow.id;
  MP.isHost       = true;
  MP.myPlayerName = reg.name;

  const { error: pErr } = await MP.client.from('players').insert({
    game_id: MP.gameId, name: reg.name, faction: reg.faction, device_id: _deviceId,
  });

  if (pErr) { _mpErr('Failed to register player.'); console.error(pErr); return; }

  _showWaitingRoom();
  _subscribeLobby();
}

async function mpJoin() {
  const reg  = _mpValidateReg();
  if (!reg) return;

  const code = (document.getElementById('mp-join-code').value || '').toUpperCase().trim();
  if (code.length !== 4) { _mpErr('Enter the 4-letter room code.'); return; }

  const { data: gameRow, error: gErr } = await MP.client
    .from('games')
    .select()
    .eq('room_code', code)
    .eq('status', 'waiting')
    .single();

  if (gErr || !gameRow) { _mpErr('Room not found or game already started.'); return; }

  MP.roomCode     = code;
  MP.gameId       = gameRow.id;
  MP.isHost       = false;
  MP.myPlayerName = reg.name;

  const { error: pErr } = await MP.client.from('players').insert({
    game_id: MP.gameId, name: reg.name, faction: reg.faction, device_id: _deviceId,
  });

  if (pErr) { _mpErr('Could not join — name may be taken.'); console.error(pErr); return; }

  _showWaitingRoom();
  _subscribeLobby();
}

function _showWaitingRoom() {
  document.getElementById('mp-register-panel').classList.add('mp-hidden');
  document.getElementById('mp-waiting-panel').classList.remove('mp-hidden');
  document.getElementById('mp-room-code-display').textContent = MP.roomCode;
  if (MP.isHost) {
    document.getElementById('mp-start-btn').classList.remove('mp-hidden');
  }
}

// ── Lobby channel: watches player list + game status ─────────
function _subscribeLobby() {
  if (MP.channel) MP.channel.unsubscribe();

  MP.channel = MP.client
    .channel(`lobby:${MP.gameId}`)
    .on('postgres_changes',
        { event: '*', schema: 'public', table: 'players', filter: `game_id=eq.${MP.gameId}` },
        () => _refreshLobbyPlayers())
    .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${MP.gameId}` },
        payload => {
          if (payload.new.status === 'playing' && payload.new.game_state) {
            _onGameStarted(payload.new.game_state);
          }
        })
    .subscribe();

  _refreshLobbyPlayers();
}

async function _refreshLobbyPlayers() {
  const { data } = await MP.client
    .from('players')
    .select('name, faction')
    .eq('game_id', MP.gameId)
    .order('joined_at');

  const el = document.getElementById('mp-lobby-players');
  if (!el) return;
  el.innerHTML = (data || [])
    .map(p => `<div class="mp-player-item">${p.name} <span class="mp-player-faction">${p.faction}</span></div>`)
    .join('');
}

// ── Host starts the game ─────────────────────────────────────
async function mpHostStart() {
  const { data: rows, error } = await MP.client
    .from('players')
    .select('name, faction')
    .eq('game_id', MP.gameId)
    .order('joined_at');

  if (error || !rows || rows.length < 2) {
    _mpErr('Need at least 2 players to start.');
    return;
  }

  // Delegates to game.js's existing initGame() — builds GAME_STATE from the roster
  initGame(rows);

  const serialized = _serializeState();

  const { error: startErr } = await MP.client
    .from('games')
    .update({ status: 'playing', game_state: serialized })
    .eq('id', MP.gameId);

  if (startErr) { _mpErr('Failed to start game — try again.'); console.error(startErr); return; }

  // Host triggers its own game start immediately; realtime echo will be ignored
  _onGameStarted(serialized);
}

// ============================================================
// GAME START — runs on every device
// ============================================================
function _onGameStarted(savedState) {
  if (MP.enabled) return;  // guard against double-entry
  MP.enabled = true;

  _deserializeState(savedState);

  // Switch from lobby channel to game channel
  if (MP.channel) MP.channel.unsubscribe();
  MP.channel = MP.client
    .channel(`game:${MP.gameId}`)
    .on('postgres_changes', {
      event:  'UPDATE',
      schema: 'public',
      table:  'games',
      filter: `id=eq.${MP.gameId}`,
    }, payload => {
      if (!MP._pushing && payload.new.game_state) {
        _applyRemoteState(payload.new.game_state);
      }
    })
    .subscribe();

  document.getElementById('mp-overlay').classList.add('mp-hidden');

  if (MP.isHost) {
    _startTurnOrderRoll();  // host drives TOR; the hook broadcasts each round
  } else {
    _renderWaitingView(GAME_STATE.players[0] ? GAME_STATE.players[0].name : '…');
  }
}

// ============================================================
// REALTIME — apply incoming state from another device
// ============================================================
function _applyRemoteState(savedState) {
  _deserializeState(savedState);

  // Turn Order Roll phase: non-host shows the TOR overlay with host-rolled dice
  if (GAME_STATE.phase === 'turnOrderRoll' && !MP.isHost) {
    const rollingIds = GAME_STATE.torRollingIds;
    if (rollingIds) {
      const key = JSON.stringify(rollingIds);
      if (key !== JSON.stringify(_mpLastTorRollingIds)) {
        _mpLastTorRollingIds = rollingIds;
        const newRolls = {};
        rollingIds.forEach(id => { newRolls[id] = GAME_STATE.turnOrderRolls[id]; });
        _showTorOverlay(rollingIds, newRolls);
      }
    }
    return;
  }

  // Once phase leaves turnOrderRoll, remove TOR overlay on non-host
  if (GAME_STATE.phase !== 'turnOrderRoll') {
    const torEl = document.getElementById('tor-overlay');
    if (torEl) torEl.remove();
    _mpLastTorRollingIds = null;
  }

  // Winner: show winner screen without re-triggering our hook
  if (GAME_STATE.phase === 'winner') {
    _removeWaitingOverlay();
    _removeWaitingBanner();
    const duelEl = document.getElementById('duel-screen');
    if (duelEl) duelEl.remove();
    renderWinnerScreen();
    _origShowScreen('screen-winner');
    return;
  }

  // Duel of Fates: show or update the duel screen
  if (GAME_STATE.duelOfFates && GAME_STATE.duelOfFates.active) {
    const dof = GAME_STATE.duelOfFates;
    if (!document.getElementById('duel-screen')) {
      _removeWaitingOverlay();
      _removeWaitingBanner();
      _showDuelOfFatesScreen();
      _mpInitDuelScreen();
    }
    const bothRolled = dof.pendingRolls.p1 !== null && dof.pendingRolls.p2 !== null;
    if (bothRolled) {
      _mpRevealDuelRound(dof.pendingRolls.p1, dof.pendingRolls.p2);
    } else {
      _mpSyncDuelButtons();
      _updateDuelTotals();
    }
    return;
  }

  const toName = GAME_STATE.passContext && GAME_STATE.passContext.toPlayerName;

  if (toName === MP.myPlayerName) {
    // It's my turn — remove banner and auto-confirm
    _removeWaitingOverlay();
    _removeWaitingBanner();
    if (GAME_STATE.passContext.onConfirm) {
      GAME_STATE.passContext.onConfirm();
    }
  } else {
    _renderWaitingView(toName || '…');
  }
}

// Updates duel running totals on a non-rolling device without
// re-injecting the whole duel screen.
function _updateDuelTotals() {
  const dof = GAME_STATE.duelOfFates;
  const t1  = dof.rolls.p1.reduce((a, b) => a + b, 0);
  const t2  = dof.rolls.p2.reduce((a, b) => a + b, 0);
  const t1El = document.getElementById('duel-total-p1');
  const t2El = document.getElementById('duel-total-p2');
  const lblEl = document.getElementById('duel-roll-label');
  if (t1El) t1El.textContent = t1;
  if (t2El) t2El.textContent = t2;
  if (lblEl && dof.currentRollIndex <= 5) {
    lblEl.textContent = dof.suddenDeath
      ? 'SUDDEN DEATH'
      : `ROLL ${dof.currentRollIndex + 1} OF 5`;
  }
}

// ============================================================
// DUEL OF FATES — MULTIPLAYER ROLL FLOW
// ============================================================

// Called after _triggerDuelOfFates() (or _showDuelOfFatesScreen() on remote device).
// Replaces the shared ROLL button with a per-device ROLL button and shows ? placeholders.
function _mpInitDuelScreen() {
  if (!MP.enabled) return;
  const dof = GAME_STATE.duelOfFates;
  if (!dof || !dof.active) return;

  const p1 = getPlayerById(dof.player1Id);
  MP.duelRole     = (p1 && MP.myPlayerName === p1.name) ? 'p1' : 'p2';
  _mpDuelRevealKey = null;

  _mpEnsureDicePlaceholders();

  const btn = document.getElementById('btn-duel-roll');
  if (btn) {
    btn.onclick      = mpDuelRoll;
    btn.disabled     = false;
    btn.textContent  = 'ROLL';
  }
}

// Ensures ? placeholder die elements exist inside #duel-dice.
function _mpEnsureDicePlaceholders() {
  const diceEl = document.getElementById('duel-dice');
  if (!diceEl || document.getElementById('duel-die-p1')) return;
  diceEl.innerHTML = `
    <div id="duel-die-p1" class="dice-face" style="color:var(--text-muted);font-size:1.5rem">?</div>
    <div id="duel-die-p2" class="dice-face" style="color:var(--text-muted);font-size:1.5rem">?</div>
  `;
}

// Called when this device's player taps ROLL during a multiplayer duel.
// Rolls the die locally, animates it, and pushes the pending roll to Supabase.
// When both players have rolled, triggers the simultaneous reveal.
function mpDuelRoll() {
  if (!MP.enabled) { resolveDuelRoll(); return; }
  const dof    = GAME_STATE.duelOfFates;
  const myRole = MP.duelRole;
  if (!dof || !dof.active || !myRole) return;
  if (dof.pendingRolls[myRole] !== null) return;

  const btn = document.getElementById('btn-duel-roll');
  if (btn) { btn.disabled = true; btn.textContent = 'WAITING…'; }

  const roll       = rollDie(6);
  dof.pendingRolls[myRole] = roll;

  // Snapshot opponent's roll now — state may change before the animation callback fires.
  const otherRole    = myRole === 'p1' ? 'p2' : 'p1';
  const otherPending = dof.pendingRolls[otherRole];

  _mpEnsureDicePlaceholders();
  const myDieEl = document.getElementById(`duel-die-${myRole}`);
  animateDice(myDieEl, roll, 6, () => {
    if (otherPending !== null) {
      const p1Roll = myRole === 'p1' ? roll : otherPending;
      const p2Roll = myRole === 'p2' ? roll : otherPending;
      _mpRevealDuelRound(p1Roll, p2Roll);
    }
  }, myRole === 'p1' ? 'left' : 'right');

  _pushState();
}

// Called when both players have rolled this round.
// Animates the opponent's die to reveal their result, then shows the round summary.
// P1's device also processes the round and pushes the updated state.
function _mpRevealDuelRound(p1Roll, p2Roll) {
  const dof = GAME_STATE.duelOfFates;
  if (!dof) return;
  // Guard: don't animate the same round twice on one device.
  const key = `${dof.currentRollIndex}:${dof.suddenDeath}:${p1Roll}:${p2Roll}`;
  if (_mpDuelRevealKey === key) return;
  _mpDuelRevealKey = key;

  const myRole  = MP.duelRole;
  const oppRole = myRole === 'p1' ? 'p2' : 'p1';
  const oppRoll = myRole === 'p1' ? p2Roll : p1Roll;

  _mpEnsureDicePlaceholders();
  const oppDieEl = document.getElementById(`duel-die-${oppRole}`);
  animateDice(oppDieEl, oppRoll, 6, () => {
    _mpShowDuelRoundResult(p1Roll, p2Roll);
    if (MP.duelRole === 'p1') _mpProcessDuelRound(p1Roll, p2Roll);
  }, oppRole === 'p1' ? 'left' : 'right');
}

// Updates the round result label and running totals after reveal animation.
function _mpShowDuelRoundResult(p1Roll, p2Roll) {
  const dof      = GAME_STATE.duelOfFates;
  const p1       = getPlayerById(dof.player1Id);
  const p2       = getPlayerById(dof.player2Id);
  const resultEl = document.getElementById('duel-result');

  if (dof.suddenDeath) {
    if (resultEl) {
      resultEl.textContent = p1Roll === p2Roll
        ? `TIE again (${p1Roll}) — rolling again…`
        : p1Roll > p2Roll
          ? `${p1.name} wins the duel!`
          : `${p2.name} wins the duel!`;
    }
    return;
  }

  const t1   = dof.rolls.p1.reduce((a, b) => a + b, 0) + p1Roll;
  const t2   = dof.rolls.p2.reduce((a, b) => a + b, 0) + p2Roll;
  const t1El = document.getElementById('duel-total-p1');
  const t2El = document.getElementById('duel-total-p2');
  if (t1El) t1El.textContent = t1;
  if (t2El) t2El.textContent = t2;
  if (resultEl) resultEl.textContent = `${p1.name}: ${t1} — ${p2.name}: ${t2}`;
}

// P1's device only: commits the round result to game state and pushes the authoritative update.
function _mpProcessDuelRound(p1Roll, p2Roll) {
  const dof = GAME_STATE.duelOfFates;

  if (dof.suddenDeath) {
    dof.pendingRolls = { p1: null, p2: null };
    if (p1Roll === p2Roll) {
      const btn = document.getElementById('btn-duel-roll');
      setTimeout(() => { if (btn) { btn.disabled = false; btn.textContent = 'ROLL'; } }, 1400);
      setTimeout(_pushState, 1400);
    } else {
      _duelFinish(p1Roll > p2Roll ? dof.player1Id : dof.player2Id);
      _pushState();
    }
    return;
  }

  dof.rolls.p1.push(p1Roll);
  dof.rolls.p2.push(p2Roll);
  dof.currentRollIndex++;
  dof.pendingRolls = { p1: null, p2: null };

  const total1  = dof.rolls.p1.reduce((a, b) => a + b, 0);
  const total2  = dof.rolls.p2.reduce((a, b) => a + b, 0);
  const labelEl = document.getElementById('duel-roll-label');

  if (dof.currentRollIndex < 5) {
    if (labelEl) labelEl.textContent = `ROLL ${dof.currentRollIndex + 1} OF 5`;
    const btn = document.getElementById('btn-duel-roll');
    setTimeout(() => {
      if (btn) { btn.disabled = false; btn.textContent = 'ROLL'; }
      _pushState();  // cleared pendingRolls signals P2 to enable their button
    }, 1200);
  } else if (total1 === total2) {
    if (labelEl) labelEl.textContent = 'SUDDEN DEATH';
    const resultEl = document.getElementById('duel-result');
    if (resultEl) resultEl.textContent = `TIED ${total1}–${total2} — one roll decides all!`;
    dof.suddenDeath = true;
    const btn = document.getElementById('btn-duel-roll');
    setTimeout(() => {
      if (btn) { btn.disabled = false; btn.textContent = 'ROLL'; }
      _pushState();
    }, 1400);
  } else {
    _duelFinish(total1 > total2 ? dof.player1Id : dof.player2Id);
    _pushState();
  }
}

// Syncs the ROLL button state: disabled + "WAITING…" if I've submitted this round, enabled otherwise.
function _mpSyncDuelButtons() {
  const dof = GAME_STATE.duelOfFates;
  if (!dof || !MP.duelRole) return;
  const btn = document.getElementById('btn-duel-roll');
  if (!btn) return;
  const myRolled  = dof.pendingRolls[MP.duelRole] !== null;
  btn.disabled    = myRolled;
  btn.textContent = myRolled ? 'WAITING…' : 'ROLL';
}

// ============================================================
// STATE SERIALIZATION
// ============================================================

// Deep-clones GAME_STATE to a plain JSON-safe object.
// Functions (passContext.onConfirm) are stripped and replaced with
// a string _action tag so receiving devices can reconstruct them.
function _serializeState() {
  const clone = JSON.parse(JSON.stringify(GAME_STATE, (_k, v) =>
    typeof v === 'function' ? undefined : v
  ));

  if (clone.passContext) {
    const sub = clone.passContext.subtitle || '';
    let action = 'beginTurn';
    if (sub.includes('Incoming attack'))  action = 'showDefense';
    else if (sub.includes('Final Stand')) action = 'finalStand';
    clone.passContext._action = action;
  }

  return clone;
}

// Merges a received state object into GAME_STATE.
// Reconstructs passContext.onConfirm from the _action tag.
function _deserializeState(saved) {
  if (saved.passContext && saved.passContext._action) {
    const map = {
      beginTurn:   window.beginActualTurn,
      showDefense: window.showDefenseScreen,
      finalStand:  window._showFinalStandScreen,
    };
    saved.passContext.onConfirm = map[saved.passContext._action] || null;
  }
  Object.assign(GAME_STATE, saved);
}

// ============================================================
// PUSH STATE TO SUPABASE
// ============================================================
async function _pushState() {
  if (!MP.enabled || !MP.gameId) return;
  MP._pushing = true;
  try {
    await MP.client
      .from('games')
      .update({ game_state: _serializeState() })
      .eq('id', MP.gameId);
  } finally {
    // Delay clearing the guard so our own realtime echo is ignored
    setTimeout(() => { MP._pushing = false; }, 600);
  }
}

// ============================================================
// HOOKS — installed once, wrap key game.js functions
// ============================================================
function _installHooks() {
  _origShowScreen = window.showScreen;

  // Central interception point: every screen transition flows through showScreen()
  window.showScreen = function(screenId) {
    if (MP.enabled && screenId === 'screen-pass') {
      _handlePassScreen();
      return;
    }
    if (MP.enabled && screenId === 'screen-winner') {
      _removeWaitingOverlay();
      _origShowScreen(screenId);
      _pushState();  // notify all other devices that the game is over
      return;
    }
    if (MP.enabled) _removeWaitingOverlay();
    _origShowScreen(screenId);
  };

  // Duel of Fates bypasses the pass screen — init per-device UI then broadcast.
  const _origTriggerDuel = window._triggerDuelOfFates;
  window._triggerDuelOfFates = function() {
    _origTriggerDuel();
    if (MP.enabled) {
      _mpInitDuelScreen();
      _pushState();
    }
  };

  // Turn Order Roll: host-only — push rolled values so non-host animates the same dice.
  // Non-host is entirely driven by _applyRemoteState; block local re-rolls and finalization.
  const _origRunTorRound = window._runTorRound;
  window._runTorRound = function(rollingIds) {
    if (MP.enabled && !MP.isHost) return;
    _origRunTorRound(rollingIds);
    if (MP.enabled) _pushState();
  };

  const _origFinalizeTurnOrder = window._finalizeTurnOrder;
  window._finalizeTurnOrder = function() {
    if (MP.enabled && !MP.isHost) return;  // overlay cleared by _applyRemoteState
    _origFinalizeTurnOrder();
  };
}

// ============================================================
// PASS SCREEN ROUTING
// ============================================================

// Called instead of showing the physical pass screen.
// Pushes the current state to Supabase and routes each device
// to its correct next screen — no physical device handoff needed.
function _handlePassScreen() {
  const toName = GAME_STATE.passContext && GAME_STATE.passContext.toPlayerName;

  _pushState();  // broadcast current state (who acts next + game snapshot)

  if (toName === MP.myPlayerName) {
    _removeWaitingOverlay();
    confirmPass();  // calls passContext.onConfirm — shows the right screen locally
  } else {
    setPassScreen();  // keep DOM text in sync even though the screen won't show
    _renderWaitingView(toName || '…');
  }
}

// ============================================================
// WAITING OVERLAY
// ============================================================
function _showWaitingOverlay(playerName) {
  _removeWaitingOverlay();
  const div = document.createElement('div');
  div.id        = 'mp-wait-overlay';
  div.className = 'mp-wait-overlay';
  div.innerHTML = `
    <div class="mp-wait-spinner"></div>
    <div class="mp-wait-label">WAITING FOR</div>
    <div class="mp-wait-name">${playerName}</div>
  `;
  document.body.appendChild(div);
}

function _removeWaitingOverlay() {
  const el = document.getElementById('mp-wait-overlay');
  if (el) el.remove();
  _removeWaitingBanner();
}

// ============================================================
// WAITING VIEW — non-blocking board state while opponent acts
// ============================================================

// Shows the turn screen as a live spectator view for this device.
// Renders my player's info + hand (face-up, non-interactive), all other
// players' summary rows, and the battle log. Hides action buttons.
// An amber banner replaces the old full-screen blocking overlay.
function _renderWaitingView(activePlayerName) {
  _removeWaitingOverlay();

  const me = GAME_STATE.players.find(p => p.name === MP.myPlayerName);
  if (!me) {
    // Spectator fallback: just show the banner on whatever screen is active
    _showWaitingBanner(activePlayerName);
    return;
  }

  _origShowScreen('screen-turn');

  // Topbar: my info
  const numTag = me.turnOrder ? `<span class="tp-num">#${me.turnOrder}</span>` : '';
  document.getElementById('turn-player-info').innerHTML = `
    <div class="tp-row">
      ${numTag}<span class="tp-name">${me.name}</span>
      <span class="tp-faction">${me.faction}</span>
    </div>
    ${renderSoldiers(me, false)}
    <div class="tp-hp">
      ${renderHPBar(me.units, 20)}
      <span class="tp-units">${me.units}/20</span>
    </div>
  `;

  renderStatusBadges();

  // All other players in the summary row
  const others = GAME_STATE.players.filter(p => p.id !== me.id);
  document.getElementById('other-players').innerHTML =
    others.map(renderPlayerSummaryRow).join('');

  renderBattleLog();

  // Hand face-up but non-interactive
  const handEl = document.getElementById('player-hand');
  handEl.innerHTML = me.hand.length > 0
    ? me.hand.map((card, i) => renderCardComponent(card, i, 'hand')).join('')
    : '<p class="hand-empty">No cards in hand</p>';
  handEl.style.pointerEvents = 'none';
  handEl.style.opacity       = '0.75';

  // Clear queued cards, target selector, turn error
  document.getElementById('queued-cards').innerHTML      = '';
  document.getElementById('target-selector').innerHTML   = '';
  const errEl = document.getElementById('turn-error');
  if (errEl) errEl.textContent = '';

  // Hide action buttons
  const actBtns = document.querySelector('#screen-turn .action-buttons');
  if (actBtns) actBtns.style.display = 'none';

  _showWaitingBanner(activePlayerName);
}

function _showWaitingBanner(playerName) {
  _removeWaitingBanner();
  const div = document.createElement('div');
  div.id        = 'mp-wait-banner';
  div.className = 'mp-wait-banner';
  div.innerHTML = `
    <div class="mp-wait-banner-spinner"></div>
    <div class="mp-wait-banner-text">Waiting for ${playerName} to take their turn…</div>
  `;
  document.body.appendChild(div);
  // Push screen content below the banner
  const screenEl = document.querySelector('.screen.active');
  if (screenEl) screenEl.style.paddingTop = '40px';
}

function _removeWaitingBanner() {
  const el = document.getElementById('mp-wait-banner');
  if (el) {
    el.remove();
    // Restore screen padding
    const screenEl = document.querySelector('.screen.active');
    if (screenEl) screenEl.style.paddingTop = '';
  }
}

// ============================================================
// UTILITY
// ============================================================
function _generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
