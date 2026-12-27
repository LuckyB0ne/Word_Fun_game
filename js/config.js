// CONFIG — все числа баланса игры в одном месте. Правь только здесь.
export const CONFIG = {
  roomCodePrefix: 'WG',
  roomCodeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  roomCodeLen: 4,
  defaults: { totalTurns: 10, turnSeconds: 60, totalCountries: 12 },
  turnsOptions: [5, 10, 15, 20],
  turnSecondsOptions: [30, 60, 90, 180, 0], // 0 = без таймера (фаза ждёт всех / хоста)
  countriesOptions: [8, 12, 16],
  resultsSeconds: 120, // итоги читают спокойно: экран ждёт кнопку «Дальше», авто-переход — только через 2 минуты
  actionPointsPerTurn: 2,
  actionPointsCap: 4,
  proposalsPerTurn: 3,
  maxHumanPlayers: 8,

  start: { gold: 120, influence: 10, army: 30, happy: 60 },
  income: { basePerAreaPercent: 2.2, tradePerTurn: 9, sanctionsPerTurn: -14 },
  upkeep: { riotBelow: 25, goldenAbove: 75 },

  // Типы власти: социализм, демократия, монархия, диктатура — бонусы сбалансированы,
  // ни один тип не должен быть очевидно «имбовым».
  govBonus: {
    democracy:   { start: { influence: 6, happy: 8, army: -5 }, perTurn: { happy: 1.2 } },
    socialism:   { start: { happy: 8, army: 8, gold: -10 }, perTurn: { army: 1, happy: 0.8 } },
    monarchy:    { start: { gold: 45, influence: 5, happy: -3 }, perTurn: { gold: 4 } },
    dictatorship:{ start: { army: 20, happy: -12, influence: -2 }, perTurn: { army: 2, happy: -0.4 } },
  },
  govWarPower: { dictatorship: 1.25, socialism: 1.05, democracy: 0.95, monarchy: 0.9 },
  govCounterIntel: ['dictatorship', 'socialism'],

  actionCosts: { // цена в казне за действие (предложения о мире/торговле — бесплатны)
    summit: 60, war: 20, specop: 20, developArmy: 30, economy: 40, social: 30,
    propaganda: 20, space: 90, spy: 25, investigate: 20, clones: 60, bunker: 50,
    repress: 10, decree: 15, coup: 100, help: 20,
  },
  durations: { trade: 3, pact: 3, sanctions: 3 },
  relation: { pact: 18, trade: 10, help: 12, summit: 14, compliment: 6, sanctions: -16, war: -45, specop: -32, failedSpecopExtra: -10, coupFail: -30 },
  influenceGain: { pact: 4, trade: 3, help: 6, summit: 7, compliment: 3, developArmy: 1, economy: 2, space: 12, propaganda: 5 },
  gains: {
    developArmy: 12, socialHappy: 10, propagandaHappy: 5, propagandaInfluence: 5,
    spaceInfluence: 12, spaceHappy: 3, clonesInstantInfluence: 4,
  },

  war: {
    specopInfluence: 5, warInfluence: 3, captureInfluence: 8,
    attackerLossWin: 0.12, defenderLossWin: 0.25, attackerLossLose: 0.3, defenderLossLose: 0.1,
    randomSpread: 0.35,
    seedMoveRate: 0.07, // граница сдвигается постепенно
    noEliminationBeforeTurn: 3,
    minAreaPercentEarly: 6,
  },
  secrets: {
    spyExposeChance: 0.18, counterIntelMultiplier: 2.2,
    investigateExposesClones: 0.7, clonesCaughtPerTurn: 0.12, clonesInfluencePerTurn: 2,
    coupBaseChance: 0.22,
  },
  missed: { autoAfterTurns: Infinity }, // порог автоматики = половина партии (считается в движке)

  score: { influence: 1, territoryPercent: 3.5, army: 0.15, happy: 0.2, gold: 0.03 },
  events: { secondPersonalChance: 0.18, secondWorldChance: 0.08, olympicsChance: 0.12 },
  map: { width: 800, height: 500 },
  chat: { maxMessages: 120, maxLen: 280 },
  news: { maxItems: 90 },
};
