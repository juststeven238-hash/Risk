import { useState } from 'react';
import { PLAYER_COLORS, PLAYER_NAMES } from './gameData';
import styles from './Setup.module.css';

const FIREBASE_RULES = `{
  "rules": {
    "games": {
      "$gameId": {
        ".read": "auth != null && (data.child('players').child(auth.uid).exists() || data.child('host').val() === auth.uid)",
        ".write": "auth != null && (data.child('players').child(auth.uid).exists() || !data.exists())",
        "state": {
          ".write": "auth != null && root.child('games').child($gameId).child('currentPlayerUid').val() === auth.uid || root.child('games').child($gameId).child('host').val() === auth.uid"
        },
        "players": {
          "$uid": { ".write": "auth != null && auth.uid === $uid" }
        }
      }
    },
    "lobbies": {
      "$lobbyId": {
        ".read": true,
        ".write": "auth != null",
        "players": { "$uid": { ".write": "auth != null && auth.uid === $uid" } }
      }
    }
  }
}`;

export default function Setup({ onStart }) {
  const [tab, setTab] = useState('bot');
  const [humanCount, setHumanCount] = useState(1);
  const [botCount, setBotCount] = useState(2);
  const [playerCount, setPlayerCount] = useState(3);
  const [names, setNames] = useState(PLAYER_NAMES.map(n => n));
  const [showRules, setShowRules] = useState(false);

  const totalBotMode = humanCount + botCount;
  const validBotMode = totalBotMode >= 2 && totalBotMode <= 6;

  const handleStart = () => {
    if (tab === 'local') onStart({ mode: 'local', humanCount: playerCount, botCount: 0, names });
    else if (tab === 'bot') onStart({ mode: 'bot', humanCount, botCount, names });
    else onStart({ mode: 'bot', humanCount: 1, botCount: 2, names });
  };

  const setName = (i, val) => {
    const n = [...names]; n[i] = val; setNames(n);
  };

  return (
    <div className={styles.overlay}>
      <div className={styles.card}>
        <div className={styles.crest}>⚔</div>
        <h1 className={styles.title}>RISK</h1>
        <p className={styles.subtitle}>Global Domination</p>

        <div className={styles.tabs}>
          {[['local','👥 Local'], ['bot','🤖 vs Bots'], ['online','🌐 Online']].map(([id, label]) => (
            <button key={id} className={`${styles.tab} ${tab === id ? styles.tabActive : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {tab === 'local' && (
          <div className={styles.section}>
            <label className={styles.label}>Number of players</label>
            <div className={styles.countRow}>
              {[2,3,4,5,6].map(n => (
                <button key={n} className={`${styles.countBtn} ${playerCount === n ? styles.countBtnActive : ''}`} onClick={() => setPlayerCount(n)}>{n}</button>
              ))}
            </div>
            <div className={styles.playerList}>
              {Array.from({ length: playerCount }, (_, i) => (
                <div key={i} className={styles.playerRow}>
                  <span className={styles.dot} style={{ background: PLAYER_COLORS[i] }} />
                  <input className={styles.nameInput} value={names[i]} onChange={e => setName(i, e.target.value)} placeholder={PLAYER_NAMES[i]} />
                </div>
              ))}
            </div>
            <button className={styles.startBtn} onClick={handleStart}>Begin Campaign</button>
          </div>
        )}

        {tab === 'bot' && (
          <div className={styles.section}>
            <div className={styles.splitRow}>
              <div>
                <label className={styles.label}>Human players</label>
                <div className={styles.countRow}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} className={`${styles.countBtn} ${humanCount === n ? styles.countBtnActive : ''}`}
                      onClick={() => setHumanCount(n)} disabled={n + botCount > 6}>{n}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className={styles.label}>Bot opponents</label>
                <div className={styles.countRow}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} className={`${styles.countBtn} ${botCount === n ? styles.countBtnActive : ''}`}
                      onClick={() => setBotCount(n)} disabled={n + humanCount > 6}>{n}</button>
                  ))}
                </div>
              </div>
            </div>
            {!validBotMode && <p className={styles.warning}>2–6 total players required</p>}
            <div className={styles.playerList}>
              {Array.from({ length: humanCount }, (_, i) => (
                <div key={i} className={styles.playerRow}>
                  <span className={styles.dot} style={{ background: PLAYER_COLORS[i] }} />
                  <input className={styles.nameInput} value={names[i]} onChange={e => setName(i, e.target.value)} placeholder={PLAYER_NAMES[i]} />
                </div>
              ))}
              {Array.from({ length: botCount }, (_, i) => (
                <div key={i} className={styles.playerRow}>
                  <span className={styles.dot} style={{ background: PLAYER_COLORS[humanCount + i] }} />
                  <span className={styles.botLabel}>🤖 Bot {i + 1}</span>
                </div>
              ))}
            </div>
            <button className={styles.startBtn} disabled={!validBotMode} onClick={handleStart}>Begin Campaign</button>
          </div>
        )}

        {tab === 'online' && (
          <div className={styles.section}>
            <div className={styles.infoBox}>
              <strong>Online multiplayer</strong> requires Firebase Realtime Database.
              Set up your project and paste the security rules below into your Firebase Console.
            </div>
            <button className={styles.rulesToggle} onClick={() => setShowRules(v => !v)}>
              {showRules ? '▲ Hide' : '▼ Show'} Firebase Security Rules
            </button>
            {showRules && (
              <div className={styles.rulesBox}>
                <div className={styles.rulesTitle}>Paste into Firebase Console → Realtime Database → Rules</div>
                <pre className={styles.rulesCode}>{FIREBASE_RULES}</pre>
              </div>
            )}
            <div className={styles.stepsBox}>
              <p><b>Setup steps:</b></p>
              <ol className={styles.steps}>
                <li>Go to <em>console.firebase.google.com</em></li>
                <li>Create a project → Realtime Database → Create</li>
                <li>Rules tab → paste rules above → Publish</li>
                <li>Authentication → Anonymous → Enable</li>
                <li>Project Settings → Web → copy <code>firebaseConfig</code></li>
                <li>Install: <code>npm install firebase</code></li>
                <li>See Firebase Guide button in-game for DB schema</li>
              </ol>
            </div>
            <button className={styles.startBtn} onClick={handleStart}>Play vs Bots Instead</button>
          </div>
        )}
      </div>
    </div>
  );
}
