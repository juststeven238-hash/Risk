import { useState } from 'react';
import Setup from './Setup';
import Game from './Game';
import { initGame } from './gameLogic';

export default function App() {
  const [screen, setScreen] = useState('setup'); // 'setup' | 'game'
  const [gameState, setGameState] = useState(null);

  const handleStart = ({ mode, humanCount, botCount, names }) => {
    const hc = humanCount;
    const bc = mode === 'local' ? 0 : botCount;
    const gs = initGame(hc, bc, names);
    setGameState(gs);
    setScreen('game');
  };

  const handleQuit = () => {
    setGameState(null);
    setScreen('setup');
  };

  if (screen === 'setup') return <Setup onStart={handleStart} />;
  if (screen === 'game' && gameState)
    return <Game gameState={gameState} setGameState={setGameState} onQuit={handleQuit} />;
  return null;
}
