import { TERRITORIES, CONTINENTS, PLAYER_COLORS, PLAYER_NAMES } from './gameData';

export const rollDice = (n) =>
  Array.from({ length: n }, () => Math.floor(Math.random() * 6) + 1).sort((a, b) => b - a);

export const resolveBattle = (atkDice, defDice) => {
  let atkLoss = 0, defLoss = 0;
  const rounds = Math.min(atkDice.length, defDice.length);
  for (let i = 0; i < rounds; i++) {
    if (atkDice[i] > defDice[i]) defLoss++;
    else atkLoss++;
  }
  return { atkLoss, defLoss };
};

export const calcReinforcements = (territories, playerId) => {
  const owned = Object.values(territories).filter(t => t.owner === playerId).length;
  let bonus = Math.max(3, Math.floor(owned / 3));
  for (const cont of Object.values(CONTINENTS)) {
    if (cont.territories.every(tid => territories[tid]?.owner === playerId)) {
      bonus += cont.bonus;
    }
  }
  return bonus;
};

export const getNextPlayer = (current, players) => {
  let next = (current + 1) % players.length;
  let tries = 0;
  while (players[next]?.eliminated && tries < players.length) {
    next = (next + 1) % players.length;
    tries++;
  }
  return next;
};

export const checkEliminations = (territories, players) =>
  players.map((p, i) => ({
    ...p,
    eliminated: !Object.values(territories).some(t => t.owner === i),
  }));

export const checkWinner = (players) => {
  const alive = players.filter(p => !p.eliminated);
  return alive.length === 1 ? alive[0].id : null;
};

export const initGame = (humanCount, botCount, customNames = []) => {
  const territories = {};
  for (const [id, t] of Object.entries(TERRITORIES)) {
    territories[id] = { ...t, owner: null, armies: 0 };
  }

  const total = humanCount + botCount;
  const players = Array.from({ length: total }, (_, i) => ({
    id: i,
    name: i < humanCount ? (customNames[i] || PLAYER_NAMES[i]) : `Bot ${i - humanCount + 1}`,
    color: PLAYER_COLORS[i],
    isBot: i >= humanCount,
    eliminated: false,
  }));

  // Distribute territories randomly
  const tKeys = Object.keys(territories).sort(() => Math.random() - 0.5);
  tKeys.forEach((tid, i) => {
    territories[tid].owner = i % total;
    territories[tid].armies = 1;
  });

  // Add starting armies
  const startArmies = [40, 40, 35, 30, 25, 20][total - 1] ?? 20;
  players.forEach(p => {
    const mine = Object.keys(territories).filter(tid => territories[tid].owner === p.id);
    let remaining = startArmies - mine.length;
    while (remaining > 0) {
      const t = mine[Math.floor(Math.random() * mine.length)];
      territories[t].armies++;
      remaining--;
    }
  });

  return {
    territories,
    players,
    currentPlayer: 0,
    phase: 'reinforce',   // reinforce | attack | fortify
    reinforcementsLeft: calcReinforcements(territories, 0),
    attackFrom: null,
    selectedTerritory: null,
    log: [`⚔️ Game begins! ${players[0].name} leads the first campaign.`],
    turn: 1,
    winner: null,
    conqueredThisTurn: false,
  };
};

// ─── BOT AI ──────────────────────────────────────────────────────────────────
export const executeBotTurn = (gs) => {
  const { territories, players, currentPlayer } = gs;
  const bot = players[currentPlayer];
  const newT = structuredClone(territories);
  const log = [...gs.log];

  // 1. Reinforce: pile on the most threatened border territory
  const mine = Object.keys(newT).filter(t => newT[t].owner === currentPlayer);
  const borders = mine.filter(t => TERRITORIES[t].n.some(n => newT[n]?.owner !== currentPlayer));
  const reinTarget = borders.length
    ? [...borders].sort((a, b) => newT[a].armies - newT[b].armies)[0]
    : mine[0];

  const reinf = calcReinforcements(newT, currentPlayer);
  if (reinTarget) newT[reinTarget].armies += reinf;

  // 2. Attack: best ratio attacks, up to 5 attempts
  const attacks = [];
  mine.forEach(from => {
    if (newT[from].armies < 2) return;
    TERRITORIES[from].n.forEach(to => {
      if (newT[to]?.owner !== currentPlayer) {
        attacks.push({ from, to, ratio: newT[from].armies / (newT[to]?.armies || 1) });
      }
    });
  });
  attacks.sort((a, b) => b.ratio - a.ratio);

  for (const atk of attacks.slice(0, 5)) {
    if (newT[atk.from].armies < 2) continue;
    if (newT[atk.from].armies < newT[atk.to].armies * 1.4) continue;

    let fa = newT[atk.from].armies, ta = newT[atk.to].armies, iters = 0;
    while (fa > 1 && ta > 0 && iters++ < 60) {
      const ad = rollDice(Math.min(3, fa - 1));
      const dd = rollDice(Math.min(2, ta));
      const r = resolveBattle(ad, dd);
      fa -= r.atkLoss; ta -= r.defLoss;
    }
    if (ta <= 0) {
      const prev = players[newT[atk.to].owner]?.name;
      newT[atk.to] = { ...newT[atk.to], owner: currentPlayer, armies: Math.max(1, fa - 1) };
      newT[atk.from] = { ...newT[atk.from], armies: 1 };
      log.unshift(`🤖 ${bot.name} seized ${TERRITORIES[atk.to].name} from ${prev}!`);
    }
  }

  // 3. Fortify: move from interior to border
  const updatedMine = Object.keys(newT).filter(t => newT[t].owner === currentPlayer);
  const interior = updatedMine.filter(t => !TERRITORIES[t].n.some(n => newT[n]?.owner !== currentPlayer));
  const newBorders = updatedMine.filter(t => TERRITORIES[t].n.some(n => newT[n]?.owner !== currentPlayer));
  if (interior.length && newBorders.length) {
    const from = interior[0];
    const to = [...newBorders].sort((a, b) => newT[a].armies - newT[b].armies)[0];
    if (TERRITORIES[from].n.includes(to)) {
      const mv = Math.floor((newT[from].armies - 1) / 2);
      if (mv > 0) { newT[from].armies -= mv; newT[to].armies += mv; }
    }
  }

  const updatedPlayers = checkEliminations(newT, players);
  const winner = checkWinner(updatedPlayers);
  const next = winner !== null ? currentPlayer : getNextPlayer(currentPlayer, updatedPlayers);

  return {
    ...gs,
    territories: newT,
    players: updatedPlayers,
    currentPlayer: next,
    phase: 'reinforce',
    reinforcementsLeft: winner ? 0 : calcReinforcements(newT, next),
    attackFrom: null,
    selectedTerritory: null,
    log: log.slice(0, 40),
    turn: gs.turn + 1,
    winner,
    conqueredThisTurn: false,
  };
};
