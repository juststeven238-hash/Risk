import { useState } from 'react';
import { TERRITORIES } from './gameData';
import styles from './FortifyModal.module.css';

export default function FortifyModal({ from, to, gameState, onFortify, onCancel }) {
  const { territories, players, currentPlayer } = gameState;
  const tf = territories[from];
  const tt = territories[to];
  const max = tf.armies - 1;
  const [armies, setArmies] = useState(Math.min(Math.ceil(max / 2), max));

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>🛡 Fortify</h2>

        <div className={styles.route}>
          <div className={styles.routeBox}>
            <div className={styles.routeName} style={{ color: players[tf.owner]?.color }}>
              {TERRITORIES[from].name}
            </div>
            <div className={styles.routeArmies}>{tf.armies}</div>
            <div className={styles.routeLabel}>source</div>
          </div>
          <div className={styles.arrow}>→</div>
          <div className={styles.routeBox}>
            <div className={styles.routeName} style={{ color: players[tt.owner]?.color }}>
              {TERRITORIES[to].name}
            </div>
            <div className={styles.routeArmies}>{tt.armies}</div>
            <div className={styles.routeLabel}>destination</div>
          </div>
        </div>

        <div className={styles.control}>
          <div className={styles.controlHeader}>
            <label className={styles.controlLabel}>Armies to move</label>
            <span className={styles.controlValue}>{armies}</span>
          </div>
          <input type="range" min={1} max={max} value={armies}
            onChange={e => setArmies(+e.target.value)}
            className={styles.slider} />
          <div className={styles.afterRow}>
            <span>After: {tf.armies - armies} in {TERRITORIES[from].name}</span>
            <span>{tt.armies + armies} in {TERRITORIES[to].name}</span>
          </div>
        </div>

        <div className={styles.buttons}>
          <button className={styles.moveBtn} onClick={() => onFortify(armies)}>
            Move {armies} Armies
          </button>
          <button className={styles.cancelBtn} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
