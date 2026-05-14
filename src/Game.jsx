import { useState, useEffect, useCallback, useRef } from 'react';
import RiskMap from './RiskMap';
import BattleModal from './BattleModal';
import FortifyModal from './FortifyModal';
import WinnerScreen from './WinnerScreen';
import { TERRITORIES, CONTINENTS, PLAYER_COLORS } from './gameData';
import {
  calcReinforcements, checkEliminations, checkWinner,
  getNextPlayer, executeBotTurn
} from './gameLogic';
import styles from './Game.module.css';

const FIREBASE_RULES = `{
  "rules": {
    "games": {
      "$gameId": {
        ".read": "auth != null && (data.child('players').child(auth.uid).exists() || data.child('host').val() === auth.uid)",
        ".write": "auth != null && (data.child('players').child(auth.uid).exists() || !data.exists())",
        "state": { ".write": "auth != null && root.child('games').child($gameId).child('currentPlayerUid').val() === auth.uid || root.child('games').child($gameId).child('host').val() === auth.uid" },
        "players": { "$uid": { ".write": "auth != null && auth.uid === $uid" } }
      }
    },
    "lobbies": { "$lobbyId": { ".read": true, ".write": "auth != null", "players": { "$uid": { ".write": "auth != null && auth.uid === $uid" } } } }
  }
}`;

export default function Game({ gameState, setGameState, onQuit }) {
  const [battleModal, setBattleModal] = useState(null);
  const [fortifyModal, setFortifyModal] = useState(null);
  const [showFBGuide, setShowFBGuide] = useState(false);
  const logRef = useRef(null);

  const gs = gameState;
  const { territories, players, currentPlayer, phase, reinforcementsLeft, winner, turn } = gs;
  const cp = players[currentPlayer];

  // Bot turn automation
  useEffect(() => {
    if (!cp?.isBot || winner !== null) return;
    const timer = setTimeout(() => {
      setGameState(prev => executeBotTurn(prev));
    }, 900);
    return () => clearTimeout(timer);
  }, [currentPlayer, phase, turn, winner]);

  // Scroll log to top on new entry
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = 0;
  }, [gs.log.length]);

  const addLog = (msg) =>
    setGameState(prev => ({ ...prev, log: [msg, ...prev.log].slice(0, 40) }));

  // ── Phase advancement ────────────────────────────────────────
  const endPhase = () => {
    if (phase === 'reinforce' && reinforcementsLeft > 0) return;
    if (phase === 'reinforce') {
      setGameState(prev => ({
        ...prev, phase: 'attack', attackFrom: null,
        log: [`⚔️ ${players[currentPlayer].name} enters the attack phase.`, ...prev.log].slice(0, 40),
      }));
    } else if (phase === 'attack') {
      setBattleModal(null);
      setGameState(prev => ({
        ...prev, phase: 'fortify', attackFrom: null, selectedTerritory: null,
        log: [`🛡 ${players[currentPlayer].name} prepares to fortify.`, ...prev.log].slice(0, 40),
      }));
    } else if (phase === 'fortify') {
      advanceTurn();
    }
  };

  const advanceTurn = () => {
    setGameState(prev => {
      const next = getNextPlayer(prev.currentPlayer, prev.players);
      const reinf = calcReinforcements(prev.territories, next);
      return {
        ...prev,
        phase: 'reinforce', currentPlayer: next, reinforcementsLeft: reinf,
        attackFrom: null, selectedTerritory: null, conqueredThisTurn: false,
        turn: prev.turn + 1,
        log: [`📅 Turn ${prev.turn + 1}: ${prev.players[next].name}'s campaign begins. (+${reinf} armies)`, ...prev.log].slice(0, 40),
      };
    });
  };

  // ── Territory click ──────────────────────────────────────────
  const handleTerritoryClick = useCallback((tid) => {
    if (!gs || winner !== null || cp?.isBot) return;
    const t = territories[tid];

    if (phase === 'reinforce') {
      if (t.owner !== currentPlayer || reinforcementsLeft <= 0) return;
      setGameState(prev => ({
        ...prev,
        territories: { ...prev.territories, [tid]: { ...prev.territories[tid], armies: prev.territories[tid].armies + 1 } },
        reinforcementsLeft: prev.reinforcementsLeft - 1,
        log: [`🪖 Placed 1 army on ${TERRITORIES[tid].name}.`, ...prev.log].slice(0, 40),
      }));
    } else if (phase === 'attack') {
      if (!gs.attackFrom) {
        if (t.owner !== currentPlayer || t.armies < 2) return;
        setGameState(prev => ({ ...prev, attackFrom: tid }));
      } else {
        if (tid === gs.attackFrom) { setGameState(prev => ({ ...prev, attackFrom: null })); return; }
        if (t.owner === currentPlayer) {
          if (t.armies >= 2) setGameState(prev => ({ ...prev, attackFrom: tid }));
          return;
        }
        if (!TERRITORIES[gs.attackFrom].n.includes(tid)) return;
        setBattleModal({ from: gs.attackFrom, to: tid });
      }
    } else if (phase === 'fortify') {
      if (!gs.selectedTerritory) {
        if (t.owner !== currentPlayer || t.armies < 2) return;
        setGameState(prev => ({ ...prev, selectedTerritory: tid }));
      } else {
        if (tid === gs.selectedTerritory) { setGameState(prev => ({ ...prev, selectedTerritory: null })); return; }
        if (t.owner !== currentPlayer) { setGameState(prev => ({ ...prev, selectedTerritory: null })); return; }
        if (!TERRITORIES[gs.selectedTerritory].n.includes(tid)) {
          if (t.armies >= 2) setGameState(prev => ({ ...prev, selectedTerritory: tid }));
          return;
        }
        setFortifyModal({ from: gs.selectedTerritory, to: tid });
      }
    }
  }, [gs, phase, currentPlayer, territories, reinforcementsLeft, winner]);

  // ── Battle result ────────────────────────────────────────────
  const handleBattleResult = useCallback(({ atkLoss, defLoss }) => {
    if (!battleModal) return;
    const { from, to } = battleModal;

    setGameState(prev => {
      const newT = { ...prev.territories };
      newT[from] = { ...newT[from], armies: newT[from].armies - atkLoss };
      newT[to] = { ...newT[to], armies: newT[to].armies - defLoss };
      let newLog = [...prev.log];

      if (newT[to].armies <= 0) {
        const prevOwner = prev.players[newT[to].owner]?.name;
        newT[to] = { ...newT[to], owner: prev.currentPlayer, armies: Math.max(1, newT[from].armies - 1) };
        newT[from] = { ...newT[from], armies: 1 };
        newLog = [`🗡️ ${prev.players[prev.currentPlayer].name} captured ${TERRITORIES[to].name} from ${prevOwner}!`, ...newLog];
        setBattleModal(null);
        const updPlayers = checkEliminations(newT, prev.players);
        const win = checkWinner(updPlayers);
        return { ...prev, territories: newT, players: updPlayers, winner: win, attackFrom: null, log: newLog.slice(0, 40), conqueredThisTurn: true };
      }
      return { ...prev, territories: newT, log: newLog.slice(0, 40) };
    });
  }, [battleModal]);

  const handleRetreat = () => {
    setBattleModal(null);
    setGameState(prev => ({ ...prev, attackFrom: null }));
  };

  // ── Fortify ──────────────────────────────────────────────────
  const handleFortify = (armies) => {
    if (!fortifyModal) return;
    const { from, to } = fortifyModal;
    setGameState(prev => ({
      ...prev,
      territories: {
        ...prev.territories,
        [from]: { ...prev.territories[from], armies: prev.territories[from].armies - armies },
        [to]: { ...prev.territories[to], armies: prev.territories[to].armies + armies },
      },
      selectedTerritory: null,
      log: [`🛡 Moved ${armies} armies: ${TERRITORIES[from].name} → ${TERRITORIES[to].name}`, ...prev.log].slice(0, 40),
    }));
    setFortifyModal(null);
    setTimeout(advanceTurn, 50);
  };

  // ── Render helpers ───────────────────────────────────────────
  const myTerritoryCount = Object.values(territories).filter(t => t.owner === currentPlayer).length;
  const totalCount = Object.keys(territories).length;

  const phaseText = { reinforce: '🪖 Reinforce', attack: '⚔️ Attack', fortify: '🛡 Fortify' };

  return (
    <div className={styles.app}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.logo}>⚔ RISK</span>
          <span className={styles.turn}>Turn {turn}</span>
        </div>
        <div className={styles.headerRight}>
          <button className={styles.headerBtn} onClick={() => setShowFBGuide(true)}>🔥 Firebase</button>
          <button className={styles.headerBtn} onClick={onQuit}>New Game</button>
        </div>
      </header>

      <div className={styles.main}>
        {/* Left sidebar */}
        <aside className={styles.sidebar}>
          <div className={styles.sectionTitle}>Players</div>
          {players.map((p, i) => {
            const tc = Object.values(territories).filter(t => t.owner === i).length;
            const r = calcReinforcements(territories, i);
            return (
              <div key={i} className={`${styles.playerCard} ${i === currentPlayer && !p.eliminated ? styles.playerCardActive : ''}`}
                style={{ borderColor: i === currentPlayer && !p.eliminated ? p.color : '#2a1a08', opacity: p.eliminated ? 0.38 : 1 }}>
                <div className={styles.playerCardTop}>
                  <span className={styles.playerDot} style={{ background: p.color }} />
                  <span className={styles.playerName}>{p.name}{p.isBot ? ' 🤖' : ''}</span>
                  {i === currentPlayer && !p.eliminated && <span className={styles.turnArrow}>▶</span>}
                  {p.eliminated && <span className={styles.eliminated}>✕</span>}
                </div>
                {!p.eliminated && (
                  <div className={styles.playerStats}>
                    <span>{tc} terr.</span>
                    <span>+{r}/turn</span>
                  </div>
                )}
              </div>
            );
          })}

          <div className={styles.sectionTitle} style={{ marginTop: 12 }}>Continents</div>
          {Object.entries(CONTINENTS).map(([cKey, cont]) => {
            const allSame = cont.territories.every(tid => territories[tid]?.owner === territories[cont.territories[0]]?.owner);
            const ow = allSame ? territories[cont.territories[0]]?.owner : null;
            const owColor = ow != null ? players[ow]?.color : '#3a3020';
            return (
              <div key={cKey} className={styles.contCard} style={{ borderLeftColor: cont.color }}>
                <span className={styles.contName} style={{ color: cont.color }}>{cont.name}</span>
                <span className={styles.contBonus}>+{cont.bonus}</span>
                <div className={styles.contOwner} style={{ color: owColor }}>
                  {ow != null ? players[ow]?.name : 'Contested'}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Map */}
        <main className={styles.mapArea}>
          <RiskMap gameState={gs} onTerritoryClick={handleTerritoryClick} />
        </main>

        {/* Right panel */}
        <aside className={styles.panel}>
          {/* Current player info */}
          <div className={styles.currentCard} style={{ borderTopColor: cp?.color }}>
            <div className={styles.currentName} style={{ color: cp?.color }}>
              {cp?.name}{cp?.isBot ? ' 🤖' : ''}
            </div>
            <div className={styles.currentPhase}>{phaseText[phase]}</div>
            {phase === 'reinforce' && (
              <div className={styles.currentInfo}>
                <span className={styles.infoLabel}>Armies left</span>
                <span className={styles.infoValue} style={{ color: reinforcementsLeft > 0 ? '#27ae60' : '#8b6914' }}>
                  {reinforcementsLeft}
                </span>
              </div>
            )}
            {phase === 'attack' && gs.attackFrom && (
              <div className={styles.currentInfo}>
                <span className={styles.infoLabel}>Attacking from</span>
                <span className={styles.infoValue} style={{ color: '#e74c3c', fontSize: 13 }}>
                  {TERRITORIES[gs.attackFrom].name}
                </span>
              </div>
            )}
            {phase === 'fortify' && gs.selectedTerritory && (
              <div className={styles.currentInfo}>
                <span className={styles.infoLabel}>Moving from</span>
                <span className={styles.infoValue} style={{ color: '#2980b9', fontSize: 13 }}>
                  {TERRITORIES[gs.selectedTerritory].name}
                </span>
              </div>
            )}
          </div>

          {/* Action buttons */}
          {!cp?.isBot && (
            <div className={styles.actions}>
              {phase === 'reinforce' && (
                <button className={`${styles.actionBtn} ${reinforcementsLeft === 0 ? styles.actionBtnGold : ''}`}
                  onClick={endPhase} disabled={reinforcementsLeft > 0}>
                  {reinforcementsLeft > 0 ? `Place ${reinforcementsLeft} more` : '→ Attack Phase'}
                </button>
              )}
              {phase === 'attack' && <>
                <button className={`${styles.actionBtn} ${styles.actionBtnGold}`} onClick={endPhase}>
                  → Fortify Phase
                </button>
                {gs.attackFrom && (
                  <button className={styles.actionBtnSecondary}
                    onClick={() => setGameState(prev => ({ ...prev, attackFrom: null }))}>
                    Cancel Selection
                  </button>
                )}
              </>}
              {phase === 'fortify' && <>
                <button className={`${styles.actionBtn} ${styles.actionBtnGold}`} onClick={endPhase}>
                  ✓ End Turn
                </button>
                {gs.selectedTerritory && (
                  <button className={styles.actionBtnSecondary}
                    onClick={() => setGameState(prev => ({ ...prev, selectedTerritory: null }))}>
                    Cancel Selection
                  </button>
                )}
              </>}
            </div>
          )}

          {cp?.isBot && (
            <div className={styles.botThinking}>
              <div className={styles.botDot} />
              <div className={styles.botDot} style={{ animationDelay: '0.2s' }} />
              <div className={styles.botDot} style={{ animationDelay: '0.4s' }} />
              <span style={{ marginLeft: 8, color: '#8b6914', fontSize: 13 }}>Bot is planning…</span>
            </div>
          )}

          {/* Help card */}
          <div className={styles.helpCard}>
            <div className={styles.helpTitle}>How to play</div>
            {phase === 'reinforce' && <p>Click your territories (highlighted) to place {reinforcementsLeft} reinforcement{reinforcementsLeft !== 1 ? 's' : ''}.</p>}
            {phase === 'attack' && !gs.attackFrom && <p>Select one of your territories with 2+ armies to launch an attack.</p>}
            {phase === 'attack' && gs.attackFrom && <p>Click an adjacent enemy territory (red outline) to attack, or choose another of your territories.</p>}
            {phase === 'fortify' && !gs.selectedTerritory && <p>Optionally move armies from one territory to an adjacent friendly one. Or End Turn.</p>}
            {phase === 'fortify' && gs.selectedTerritory && <p>Click an adjacent friendly territory (green outline) to move armies there.</p>}
          </div>

          {/* Territory count */}
          <div className={styles.terrCount}>
            <div className={styles.terrBar}>
              <div className={styles.terrBarFill} style={{ width: `${(myTerritoryCount / totalCount) * 100}%`, background: cp?.color }} />
            </div>
            <div className={styles.terrLabel}>{myTerritoryCount} / {totalCount} territories</div>
          </div>

          {/* Battle log */}
          <div className={styles.logTitle}>Battle Log</div>
          <div className={styles.log} ref={logRef}>
            {gs.log.map((l, i) => (
              <div key={i} className={styles.logItem} style={{ opacity: 1 - i * 0.04 }}>{l}</div>
            ))}
          </div>
        </aside>
      </div>

      {/* Phase bar */}
      <div className={styles.phaseBar}>
        {['reinforce', 'attack', 'fortify'].map((p, i) => (
          <span key={p}>
            <span className={`${styles.phaseStep} ${phase === p ? styles.phaseStepActive : ''}`}>
              {p === 'reinforce' ? '🪖' : p === 'attack' ? '⚔️' : '🛡'} {p}
            </span>
            {i < 2 && <span className={styles.phaseArrow}>›</span>}
          </span>
        ))}
      </div>

      {/* Modals */}
      {battleModal && (
        <BattleModal
          from={battleModal.from} to={battleModal.to}
          gameState={gs}
          onBattleResult={handleBattleResult}
          onRetreat={handleRetreat}
        />
      )}
      {fortifyModal && (
        <FortifyModal
          from={fortifyModal.from} to={fortifyModal.to}
          gameState={gs}
          onFortify={handleFortify}
          onCancel={() => setFortifyModal(null)}
        />
      )}
      {winner !== null && (
        <WinnerScreen winner={winner} players={players} turns={turn} onRestart={onQuit} />
      )}
      {showFBGuide && <FirebaseGuide onClose={() => setShowFBGuide(false)} rules={FIREBASE_RULES} />}
    </div>
  );
}

function FirebaseGuide({ onClose, rules }) {
  return (
    <div className={styles.guideOverlay}>
      <div className={styles.guideModal}>
        <h2 className={styles.guideTitle}>🔥 Firebase Setup Guide</h2>
        <div className={styles.guideBody}>
          <h3>1. Create Firebase Project</h3>
          <p>Go to <em>console.firebase.google.com</em> → Add project → Follow wizard.</p>
          <h3>2. Enable Realtime Database</h3>
          <p>Build → Realtime Database → Create database → Start in test mode.</p>
          <h3>3. Apply Security Rules</h3>
          <p>Realtime Database → Rules tab → paste below → Publish:</p>
          <pre>{rules}</pre>
          <h3>4. Enable Authentication</h3>
          <p>Authentication → Sign-in method → Anonymous → Enable.<br/>
          (Or Google Auth for named players.)</p>
          <h3>5. Get Your Config</h3>
          <p>Project Settings → Your apps → Web → Register → Copy <code>firebaseConfig</code>.</p>
          <h3>6. Install SDK</h3>
          <pre>npm install firebase</pre>
          <h3>Database Structure</h3>
          <pre>{`games/
  {gameId}/
    host: "uid"
    currentPlayerUid: "uid"
    state: { territories, players, phase, ... }
    players/
      {uid}: { name, color, ready }

lobbies/
  {lobbyId}/
    name, hostName, maxPlayers, status
    players/ { {uid}: name }`}</pre>
          <h3>Realtime Sync Pattern</h3>
          <pre>{`// Listen for state changes (all players)
onValue(ref(db, 'games/' + id), snap => {
  setState(snap.val());
});

// Write state (only on your turn)
set(ref(db, 'games/' + id + '/state'), newGameState);`}</pre>
        </div>
        <button className={styles.guideClose} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
