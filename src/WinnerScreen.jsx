import styles from './WinnerScreen.module.css';

export default function WinnerScreen({ winner, players, turns, onRestart }) {
  const p = players[winner];
  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <div className={styles.trophy}>🏆</div>
        <div className={styles.name} style={{ color: p.color }}>{p.name}</div>
        <div className={styles.headline}>Conquers the World!</div>
        <div className={styles.sub}>Victory achieved in {turns} turns</div>
        <button className={styles.btn} onClick={onRestart}>Play Again</button>
      </div>
    </div>
  );
}
