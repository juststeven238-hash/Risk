import { useState, useEffect, useRef } from 'react';
import { TERRITORIES } from './gameData';
import { rollDice, resolveBattle } from './gameLogic';
import styles from './BattleModal.module.css';

function Die({ value, type, rolling }) {
  const faces = ['', '⚀','⚁','⚂','⚃','⚄','⚅'];
  return (
    <div className={`${styles.die} ${type === 'def' ? styles.dieDef : styles.dieAtk} ${rolling ? styles.rolling : ''}`}>
      {value ?? '?'}
    </div>
  );
}

export default function BattleModal({ from, to, gameState, onBattleResult, onRetreat }) {
  const { territories, players, currentPlayer } = gameState;
  const tf = territories[from];
  const tt = territories[to];
  const [atkDice, setAtkDice] = useState(null);
  const [defDice, setDefDice] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [log, setLog] = useState([]);
  const [autoMode, setAutoMode] = useState(false);
  const autoRef = useRef(null);

  const maxAtk = Math.min(3, tf.armies - 1);
  const [diceCount, setDiceCount] = useState(maxAtk);

  const doRoll = () => {
    if (rolling) return;
    const curFrom = gameState.territories[from];
    const curTo = gameState.territories[to];
    if (curFrom.armies < 2 || curTo.armies < 1) return;

    setRolling(true);
    setTimeout(() => {
      const ad = rollDice(Math.min(diceCount, curFrom.armies - 1));
      const dd = rollDice(Math.min(2, curTo.armies));
      const { atkLoss, defLoss } = resolveBattle(ad, dd);
      setAtkDice(ad);
      setDefDice(dd);
      setLog(prev => [
        `[${ad.join(',')}] vs [${dd.join(',')}] → Atk -${atkLoss}, Def -${defLoss}`,
        ...prev,
      ].slice(0, 8));
      setRolling(false);
      onBattleResult({ atkDice: ad, defDice: dd, atkLoss, defLoss });
    }, 350);
  };

  const toggleAuto = () => {
    if (autoMode) {
      clearInterval(autoRef.current);
      setAutoMode(false);
    } else {
      setAutoMode(true);
    }
  };

  useEffect(() => {
    if (!autoMode) { clearInterval(autoRef.current); return; }
    autoRef.current = setInterval(() => {
      const curFrom = gameState.territories[from];
      const curTo = gameState.territories[to];
      if (curFrom.armies < 2 || curTo.armies < 1) {
        clearInterval(autoRef.current);
        setAutoMode(false);
        return;
      }
      const ad = rollDice(Math.min(diceCount, curFrom.armies - 1));
      const dd = rollDice(Math.min(2, curTo.armies));
      const { atkLoss, defLoss } = resolveBattle(ad, dd);
      setAtkDice(ad);
      setDefDice(dd);
      setLog(prev => [
        `[${ad.join(',')}] vs [${dd.join(',')}] → -${atkLoss}/-${defLoss}`,
        ...prev,
      ].slice(0, 8));
      onBattleResult({ atkDice: ad, defDice: dd, atkLoss, defLoss });
    }, 450);
    return () => clearInterval(autoRef.current);
  }, [autoMode, gameState, from, to, diceCount, onBattleResult]);

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>⚔ Battle!</h2>

        <div className={styles.armies}>
          <div className={styles.armySide}>
            <div className={styles.armyName} style={{ color: players[tf.owner]?.color }}>
              {TERRITORIES[from].name}
            </div>
            <div className={styles.armyCount}>{tf.armies}</div>
            <div className={styles.armyLabel}>your armies</div>
          </div>
          <div className={styles.vs}>VS</div>
          <div className={styles.armySide}>
            <div className={styles.armyName} style={{ color: players[tt.owner]?.color }}>
              {TERRITORIES[to].name}
            </div>
            <div className={styles.armyCount}>{tt.armies}</div>
            <div className={styles.armyLabel}>enemy armies</div>
          </div>
        </div>

        <div className={styles.diceSection}>
          <div className={styles.diceGroup}>
            <div className={styles.diceLabel} style={{ color: '#e74c3c' }}>ATTACKER</div>
            <div className={styles.diceRow}>
              {(atkDice ?? Array(diceCount).fill(null)).map((v, i) => (
                <Die key={i} value={v} type="atk" rolling={rolling} />
              ))}
            </div>
          </div>
          <div className={styles.swords}>⚔</div>
          <div className={styles.diceGroup}>
            <div className={styles.diceLabel} style={{ color: '#3498db' }}>DEFENDER</div>
            <div className={styles.diceRow}>
              {(defDice ?? Array(Math.min(2, tt.armies)).fill(null)).map((v, i) => (
                <Die key={i} value={v} type="def" rolling={rolling} />
              ))}
            </div>
          </div>
        </div>

        <div className={styles.diceControl}>
          <label className={styles.diceLabel2}>Attack with {diceCount} dice</label>
          <input type="range" min={1} max={maxAtk} value={diceCount}
            onChange={e => setDiceCount(+e.target.value)}
            className={styles.slider} disabled={autoMode} />
        </div>

        <div className={styles.battleLog}>
          {log.map((l, i) => <div key={i} className={styles.logLine}>{l}</div>)}
          {!log.length && <div className={styles.logLine} style={{ color: '#4a3510' }}>Roll dice to begin the battle…</div>}
        </div>

        <div className={styles.buttons}>
          <button className={styles.rollBtn} onClick={doRoll} disabled={rolling || autoMode}>
            🎲 Roll Dice
          </button>
          <button className={`${styles.autoBtn} ${autoMode ? styles.autoBtnActive : ''}`} onClick={toggleAuto}>
            {autoMode ? '⏹ Stop' : '▶ Auto'}
          </button>
          <button className={styles.retreatBtn} onClick={onRetreat} disabled={autoMode}>
            Retreat
          </button>
        </div>
      </div>
    </div>
  );
}
