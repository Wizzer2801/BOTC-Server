/**
 * Blood on the Clocktower - Shared Script, Character, and Night Order Database
 * Referenced by botc_display.html (Main Display), botc_phone.html (Player Phones), and botc_grimoire.html (Grimoire).
 */

window.BOTC_ICON_ALIASES = {
  'minion info': 'minion',
  'demon info': 'demon',
  'demon attack': 'demon',
  'damsel ping': 'damsel',
  'snitch bluffs': 'snitch',
  'riot day 3 check': 'riot',
  'xaan day x check': 'xaan',
  'princess check': 'princess',
  'lord of typhon info': 'lordoftyphon',
  'banshee alert': 'banshee',
  'atheist check': 'atheist',
  'poppy grower check': 'poppygrower',
  'poppy grower death': 'poppygrower',
  'barber swap': 'barber',
  'grandmother check': 'grandmother'
};

window.getBotcIconPath = function(name) {
  const raw = String(name || '').trim().toLowerCase();
  if (!raw || raw === 'teensyville setup') return '';
  const slug = window.BOTC_ICON_ALIASES[raw] || raw.replace(/[^a-z0-9]/g, '');
  return slug ? 'icons/' + slug + '.webp' : '';
};

window.renderBotcIcon = function(name, fallbackEmoji, sizeClass) {
  const src = window.getBotcIconPath(name);
  const fb = String(fallbackEmoji || '🎭').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  if (!src) return '<span>' + fb + '</span>';
  const alt = String(name || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const cls = sizeClass || 'w-5 h-5';
  return '<img src="' + src + '" alt="' + alt + '" data-fb="' + fb + '" class="' + cls + ' inline-block object-contain align-middle shrink-0" loading="lazy" onerror="const s=document.createElement(\'span\');s.textContent=this.dataset.fb||\'🎭\';this.replaceWith(s);">';
};

window.getMajorityVotesNeeded = function(players, isExile = false) {
  if (isExile) {
    const total = (players || []).filter(Boolean).length;
    return Math.max(1, Math.floor(total / 2) + 1);
  }
  const living = (players || []).filter(p => p && p.alive).length;
  return Math.max(1, Math.ceil(living / 2));
};

window.normalizeNomineeId = function(id) {
  if (String(id || '').toLowerCase() === 'storyteller') return 'storyteller';
  const n = parseInt(id, 10);
  return n > 0 ? n : null;
};

window.scriptHasAtheist = function(scriptKey) {
  const s = window.SCRIPT_CHARACTERS && window.SCRIPT_CHARACTERS[scriptKey];
  if (!s) return false;
  return (s.townsfolk || []).some(c => c && c.name === 'Atheist');
};

window.computeEffectiveBlock = function(nomination, players) {
  const nom = nomination && typeof nomination === 'object' ? nomination : {};
  const isExile = !!nom.isExile;
  const majority = window.getMajorityVotesNeeded(players, isExile);
  const votesMap = nom.votes || {};
  const curVotes = Object.keys(votesMap).filter(k => votesMap[k]).reduce((sum, k) => {
    const voter = (players || []).find(p => p && parseInt(p.id, 10) === parseInt(k, 10));
    return sum + (voter && voter.bansheeDoubleVote ? 2 : 1);
  }, 0);
  const prev = nom.prevBlock && typeof nom.prevBlock === 'object' ? nom.prevBlock : null;
  let leader = prev
    ? { seatId: window.normalizeNomineeId(prev.seatId), votes: prev.votes || 0, tied: !!prev.tied }
    : { seatId: null, votes: 0, tied: false };

  const nomId = window.normalizeNomineeId(nom.nomineeId);
  if (!isExile && nomId && curVotes >= majority) {
    if (!leader.votes) {
      leader = { seatId: nomId, votes: curVotes, tied: false };
    } else if (curVotes > leader.votes) {
      leader = { seatId: nomId, votes: curVotes, tied: false };
    } else if (curVotes === leader.votes && leader.seatId !== nomId) {
      leader = { seatId: null, votes: curVotes, tied: true };
    }
  }
  return { leader, curVotes, majority, isExile, exilePassed: isExile && !!(nomId && curVotes >= majority) };
};

window.finalizeCurrentNomination = function(nomination, players, newNomineeId, newNominatorId, opts = {}) {
  const { leader } = window.computeEffectiveBlock(nomination, players);
  return {
    nomineeId: window.normalizeNomineeId(newNomineeId),
    nominatorId: parseInt(newNominatorId, 10) || null,
    votes: {},
    prevBlock: leader.votes > 0 ? leader : null,
    isExile: !!opts.isExile,
    secretVote: !!opts.secretVote
  };
};

window.resolveBlockExecution = function(stateObj) {
  if (!stateObj || !stateObj.nomination) return { executedPlayer: null, executedStoryteller: false, tied: false };
  const { leader } = window.computeEffectiveBlock(stateObj.nomination, stateObj.players);
  let executedPlayer = null;
  let executedStoryteller = false;
  if (leader.seatId === 'storyteller' && !leader.tied) {
    executedStoryteller = true;
  } else if (leader.seatId && !leader.tied) {
    executedPlayer = (stateObj.players || []).find(p => parseInt(p.id, 10) === parseInt(leader.seatId, 10)) || null;
    if (executedPlayer) {
      executedPlayer.alive = false;
      executedPlayer.deathReason = 'executed';
      executedPlayer.hasGhostVote = true;
    }
  }
  stateObj.nomination = { nomineeId: null, nominatorId: null, votes: {}, prevBlock: null, isExile: false, secretVote: false };
  return { executedPlayer, executedStoryteller, tied: !!leader.tied };
};

window.normalizeNomination = function(incomingNom) {
  if (!incomingNom || typeof incomingNom !== 'object') {
    return { nomineeId: null, nominatorId: null, votes: {}, prevBlock: null, isExile: false, secretVote: false };
  }
  return {
    nomineeId: incomingNom.nomineeId || null,
    nominatorId: incomingNom.nominatorId || null,
    votes: incomingNom.votes || {},
    prevBlock: incomingNom.prevBlock || null,
    isExile: !!incomingNom.isExile,
    secretVote: !!incomingNom.secretVote,
    lastKilledId: incomingNom.lastKilledId || null,
    forcedNominatorId: incomingNom.forcedNominatorId || null,
    riotChainCount: incomingNom.riotChainCount || 0,
    riotEnded: !!incomingNom.riotEnded,
    riotOutcome: incomingNom.riotOutcome || ''
  };
};

window.evaluateRiotOutcome = function(stateObj, grimoireSeats) {
  if (!stateObj || !stateObj.isDay || Number(stateObj.dayNumber) < 3 || stateObj.script !== 'qm') return '';
  if (!grimoireSeats || typeof grimoireSeats !== 'object') return '';
  const scriptObj = window.SCRIPT_CHARACTERS && window.SCRIPT_CHARACTERS[stateObj.script];
  const evilRoleNames = new Set(['Riot']);
  if (scriptObj) {
    (scriptObj.minions || []).forEach(m => evilRoleNames.add(m.name));
    (scriptObj.demons || []).forEach(d => evilRoleNames.add(d.name));
  }
  const riotSeatIds = Object.keys(grimoireSeats).filter(sid => {
    const entry = grimoireSeats[sid];
    return entry && entry.role && evilRoleNames.has(entry.role);
  }).map(sid => parseInt(sid, 10));

  if (riotSeatIds.length === 0) return '';
  const players = stateObj.players || [];
  const livingRiot = riotSeatIds.filter(id => {
    const p = players.find(pl => parseInt(pl.id, 10) === id);
    return p && p.alive;
  }).length;
  if (livingRiot === 0) return 'good';
  const livingTotal = players.filter(p => p && p.alive).length;
  if (livingTotal <= 2) return 'evil';
  return '';
};

window.checkWitchCurseOnNomination = function(stateObj, grimoireSeats) {
  if (!stateObj || !stateObj.nomination || !stateObj.nomination.nominatorId) return null;
  if (!grimoireSeats || typeof grimoireSeats !== 'object') return null;
  const players = stateObj.players || [];
  const livingCount = players.filter(p => p && p.alive).length;
  if (livingCount <= 3) return null;
  const witchAlive = Object.keys(grimoireSeats).some(sid => {
    const s = grimoireSeats[sid];
    if (!s || s.role !== 'Witch') return false;
    const p = players.find(pl => parseInt(pl.id, 10) === parseInt(sid, 10));
    return !!(p && p.alive);
  });
  if (!witchAlive) return null;
  const nomId = parseInt(stateObj.nomination.nominatorId, 10);
  const nomSeat = grimoireSeats[String(nomId)];
  const tokens = (nomSeat && Array.isArray(nomSeat.tokens)) ? nomSeat.tokens : [];
  if (!tokens.some(t => /cursed/i.test(String(t)))) return null;
  const nominator = players.find(p => parseInt(p.id, 10) === nomId);
  if (!nominator || !nominator.alive) return null;
  nominator.alive = false;
  nominator.deathReason = 'night';
  nominator.hasGhostVote = true;
  return nominator;
};

window.isVortoxNoExecutionWarning = function(stateObj, grimoireSeats) {
  if (!stateObj || Number(stateObj.dayNumber) < 1 || !grimoireSeats) return false;
  const players = stateObj.players || [];
  const vortoxAlive = Object.keys(grimoireSeats).some(sid => {
    const s = grimoireSeats[sid];
    if (!s || s.role !== 'Vortox') return false;
    const p = players.find(pl => parseInt(pl.id, 10) === parseInt(sid, 10));
    return !!(p && p.alive);
  });
  if (!vortoxAlive) return false;
  const { leader } = window.computeEffectiveBlock(stateObj.nomination, players);
  return !(leader && leader.seatId && !leader.tied);
};

window.isLegionOnlyEvilVote = function(stateObj, grimoireSeats) {
  if (!stateObj || !stateObj.nomination || !grimoireSeats) return false;
  const hasLegion = Object.keys(grimoireSeats).some(sid => grimoireSeats[sid]?.role === 'Legion');
  if (!hasLegion) return false;
  const votes = stateObj.nomination.votes || {};
  const voterIds = Object.keys(votes).filter(k => votes[k]);
  if (voterIds.length === 0) return false;
  return voterIds.every(id => {
    const s = grimoireSeats[String(id)];
    return s && s.alignment === 'evil';
  });
};

window.isRiotDay3Active = function(stateObj) {
  if (!stateObj || !stateObj.isDay) return false;
  if (Number(stateObj.dayNumber) < 3) return false;
  if (stateObj.script !== 'qm') return false;
  if (stateObj.nomination && stateObj.nomination.riotEnded) return false;
  return true;
};

window.applyRiotNomination = function(stateObj, nomineeId, nominatorId) {
  const targetId = parseInt(nomineeId, 10);
  const nominee = (stateObj.players || []).find(p => parseInt(p.id, 10) === targetId) || null;
  if (nominee) {
    nominee.alive = false;
    nominee.deathReason = 'executed';
    nominee.hasGhostVote = true;
  }
  const aliveRemaining = (stateObj.players || []).filter(p => p && p.alive).length;
  const prevCount = (stateObj.nomination && stateObj.nomination.riotChainCount) || 0;
  stateObj.nomination = {
    nomineeId: null,
    nominatorId: parseInt(nominatorId, 10) || null,
    lastKilledId: targetId || null,
    forcedNominatorId: aliveRemaining > 0 ? (targetId || null) : null,
    riotChainCount: prevCount + 1,
    riotEnded: aliveRemaining <= 0,
    votes: {},
    prevBlock: null
  };
  return {
    nominee,
    forcedNominatorId: stateObj.nomination.forcedNominatorId,
    aliveRemaining,
    riotChainCount: stateObj.nomination.riotChainCount
  };
};

window.SETUP_MODIFIERS = {
  Baron: '+2 Outsiders',
  'Fang Gu': '+1 Outsider',
  Vigormortis: '-1 Outsider',
  Godfather: '-1 or +1 Outsider',
  Balloonist: '+0 or +1 Outsider',
  Hermit: '-0 or -1 Outsider',
  Huntsman: '+the Damsel',
  Choirboy: '+the King',
  Kazali: 'Custom Minions',
  'Lord of Typhon': '+1 Minion, Evil in a line',
  Atheist: 'No Evil in play',
  Legion: 'Majority Evil',
  'Village Idiot': '+0 to +2 VI (1 Drunk)',
  Xaan: 'X Outsiders'
};

window.isTeensyvilleNoToymaker = function(stateObj) {
  if (!stateObj) return false;
  const count = Number(stateObj.playerCount) || 0;
  const hasToymaker = Array.isArray(stateObj.fabled) && stateObj.fabled.includes('Toymaker');
  return count > 0 && count <= 6 && !hasToymaker;
};

window.getXaanOutsiderCount = function(grimoireSeats) {
  if (!grimoireSeats || typeof grimoireSeats !== 'object') return 0;
  return Object.values(grimoireSeats).filter(s => s && s.team === 'Outsider').length;
};

window.checkFearmongerOnBlock = function(stateObj, grimoireSeats) {
  if (!stateObj || !stateObj.nomination || !grimoireSeats) return false;
  const players = stateObj.players || [];
  const fmAlive = Object.keys(grimoireSeats).some(sid => {
    const s = grimoireSeats[sid];
    if (!s || s.role !== 'Fearmonger') return false;
    const p = players.find(pl => parseInt(pl.id, 10) === parseInt(sid, 10));
    return !!(p && p.alive);
  });
  if (!fmAlive) return false;
  const { leader } = window.computeEffectiveBlock(stateObj.nomination, players);
  if (!leader || !leader.seatId || leader.tied) return false;
  const targetSeat = grimoireSeats[String(leader.seatId)];
  const tokens = (targetSeat && Array.isArray(targetSeat.tokens)) ? targetSeat.tokens : [];
  return tokens.some(t => /fear/i.test(String(t)));
};

window.isLeviathanGoodSecondExec = function(stateObj, grimoireSeats) {
  if (!stateObj || !stateObj.nomination || !grimoireSeats) return false;
  const players = stateObj.players || [];
  const levAlive = Object.keys(grimoireSeats).some(sid => {
    const s = grimoireSeats[sid];
    if (!s || s.role !== 'Leviathan') return false;
    const p = players.find(pl => parseInt(pl.id, 10) === parseInt(sid, 10));
    return !!(p && p.alive);
  });
  if (!levAlive) return false;
  const { leader } = window.computeEffectiveBlock(stateObj.nomination, players);
  if (!leader || !leader.seatId || leader.tied) return false;
  const blockSec = grimoireSeats[String(leader.seatId)];
  if (!blockSec || blockSec.alignment !== 'good') return false;
  const priorGoodExecs = players.filter(p => {
    if (!p || p.alive || p.deathReason !== 'executed') return false;
    const s = grimoireSeats[String(p.id)];
    return s && s.alignment === 'good';
  }).length;
  return priorGoodExecs >= 1;
};

window.getActiveSetupHints = function(scriptKey, seatsMap) {
  const hints = [];
  const seen = new Set();
  const xaanOut = window.getXaanOutsiderCount(seatsMap);
  Object.values(seatsMap || {}).forEach(sec => {
    if (!sec || !sec.role || seen.has(sec.role)) return;
    if (sec.role === 'Xaan') {
      seen.add(sec.role);
      hints.push(`Xaan (X=${xaanOut} Outsiders → Poison Night ${xaanOut})`);
    } else if (window.SETUP_MODIFIERS[sec.role]) {
      seen.add(sec.role);
      hints.push(`${sec.role} (${window.SETUP_MODIFIERS[sec.role]})`);
    }
  });
  return hints;
};

window.getScriptJinxes = function(scriptKey, seatsMap) {
  const s = (window.SCRIPT_CHARACTERS && window.SCRIPT_CHARACTERS[scriptKey]) || {};
  const scriptNames = new Set();
  ['townsfolk', 'outsiders', 'minions', 'demons'].forEach(k => {
    (s[k] || []).forEach(c => { if (c && c.name) scriptNames.add(c.name.toLowerCase()); });
  });
  const inPlay = new Set();
  Object.values(seatsMap || {}).forEach(sec => {
    if (sec && sec.role) inPlay.add(sec.role.toLowerCase());
  });
  return (window.BOTC_ALMANAC_JINXES || [])
    .filter(j => j && j.character1 && j.character2 && scriptNames.has(j.character1.toLowerCase()) && scriptNames.has(j.character2.toLowerCase()))
    .map(j => ({
      ...j,
      bothInPlay: inPlay.has(j.character1.toLowerCase()) && inPlay.has(j.character2.toLowerCase())
    }));
};

window.getFabledList = function() {
  return (window.BOTC_ALMANAC_CHARACTERS || []).filter(c => c && c.group === 'Fabled');
};

window.toggleFabledStateAndNotes = function(stateObj, fabledName, notesEl) {
  const arr = Array.isArray(stateObj.fabled) ? [...stateObj.fabled] : [];
  const idx = arr.indexOf(fabledName);
  const isAdding = idx < 0;
  if (isAdding) arr.push(fabledName);
  else arr.splice(idx, 1);
  stateObj.fabled = arr;

  const prefix = `✨ Fabled — ${fabledName}:`;
  let lines = String(stateObj.notes || '').split(/\r?\n/);
  if (isAdding) {
    if (!lines.some(l => l.startsWith(prefix))) {
      const fObj = window.getFabledList().find(x => x.name === fabledName);
      const desc = (fObj && (fObj.ability || fObj.description)) || '';
      const noteLine = desc ? `${prefix} ${desc}` : prefix;
      lines = lines.filter((l, i) => !(i === 0 && l === '' && lines.length === 1));
      lines.push(noteLine);
    }
  } else {
    lines = lines.filter(l => !l.startsWith(prefix));
  }
  stateObj.notes = lines.join('\n').trim();
  if (notesEl) notesEl.value = stateObj.notes;
  return isAdding;
};

window.unlockBotcAudio = function() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!window._botcAudioCtx) window._botcAudioCtx = new AudioCtx();
    const ctx = window._botcAudioCtx;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    if (!window._botcAudioPrimed && ctx.state === 'running') {
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        window._botcAudioPrimed = true;
      } catch (e) {}
    }
    return ctx;
  } catch (e) {
    return null;
  }
};

window.strikeSingleBotcBell = function(fundamentalFreq = 440, duration = 3.2, volume = 0.28) {
  try {
    const ctx = window.unlockBotcAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const partials = [
      { mult: 0.5, gain: 0.6, decay: 1.2 },
      { mult: 1.0, gain: 1.0, decay: 1.0 },
      { mult: 1.2, gain: 0.8, decay: 0.85 },
      { mult: 1.5, gain: 0.4, decay: 0.7 },
      { mult: 2.0, gain: 0.5, decay: 0.55 },
      { mult: 2.7, gain: 0.25, decay: 0.35 }
    ];
    partials.forEach(p => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamentalFreq * p.mult, now);
      const partialGain = volume * p.gain;
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(partialGain, now + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.00001, now + (duration * p.decay));
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (duration * p.decay) + 0.1);
    });
  } catch (e) {}
};

window.playBotcBell = function(kind, stageIndex) {
  try {
    window.unlockBotcAudio();
    if (kind === 'alarm' || kind === 'ended') {
      // End-of-stage belltower tolls at the same pitch (440 Hz):
      // Stage 0 (Day Discussion) -> 2 tolls, Stage 1 (Dusk) -> 3 tolls, Stage 2 (Nominations) -> 4 tolls
      const count = stageIndex === 0 ? 2 : (stageIndex === 1 ? 3 : 4);
      for (let i = 0; i < count; i++) {
        const isLast = i === count - 1;
        setTimeout(() => {
          window.strikeSingleBotcBell(440, isLast ? 3.8 : 2.6, isLast ? 0.34 : 0.28);
        }, i * 700);
      }
    } else if (kind === 'warning' || kind === 'test') {
      // Single cathedral bell toll at 1 minute remaining or Test Bell
      window.strikeSingleBotcBell(440, 3.2, 0.30);
    } else {
      // Single lighter bell chime for stage/phase transitions
      window.strikeSingleBotcBell(440, 2.6, 0.24);
    }
  } catch (e) {}
};

// 1. Official Role Distributions for Town Census
window.OFFICIAL_DISTRIBUTIONS = {
  5:  { townsfolk: 3, outsider: 0, minion: 1, demon: 1 },
  6:  { townsfolk: 3, outsider: 1, minion: 1, demon: 1 },
  7:  { townsfolk: 5, outsider: 0, minion: 1, demon: 1 },
  8:  { townsfolk: 5, outsider: 1, minion: 1, demon: 1 },
  9:  { townsfolk: 5, outsider: 2, minion: 1, demon: 1 },
  10: { townsfolk: 7, outsider: 0, minion: 2, demon: 1 },
  11: { townsfolk: 7, outsider: 1, minion: 2, demon: 1 },
  12: { townsfolk: 7, outsider: 2, minion: 2, demon: 1 },
  13: { townsfolk: 9, outsider: 0, minion: 3, demon: 1 },
  14: { townsfolk: 9, outsider: 1, minion: 3, demon: 1 },
  15: { townsfolk: 9, outsider: 2, minion: 3, demon: 1 }
};

window.getDistribution = function(count) {
  if (count < 5) return { townsfolk: count - 2, outsider: 0, minion: 1, demon: 1 };
  if (count <= 15) return window.OFFICIAL_DISTRIBUTIONS[count];
  const base = window.OFFICIAL_DISTRIBUTIONS[15];
  return {
    townsfolk: base.townsfolk,
    outsider: base.outsider,
    minion: base.minion,
    demon: base.demon,
    travelers: count - 15
  };
};

// 2. Comprehensive Script Characters Database
window.SCRIPT_CHARACTERS = {
  tb: {
    name: "Trouble Brewing",
    townsfolk: [
      { name: "Washerwoman", icon: "🧺", desc: "You start knowing that 1 of 2 players is a particular Townsfolk." },
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Virgin", icon: "🕊️", desc: "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Soldier", icon: "⚔️", desc: "You are safe from the Demon." },
      { name: "Mayor", icon: "🏛️", desc: "If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead." }
    ],
    outsiders: [
      { name: "Butler", icon: "🤵", desc: "Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Recluse", icon: "🦎", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Saint", icon: "😇", desc: "If you die by execution, your team loses." }
    ],
    minions: [
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Spy", icon: "👁️", desc: "Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Baron", icon: "🎩", desc: "There are extra Outsiders in play. [+2 Outsiders]" }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." }
    ]
  },
  bmr: {
    name: "Bad Moon Rising",
    townsfolk: [
      { name: "Grandmother", icon: "👵", desc: "You start knowing a good player & their character. If the Demon kills them, you die too." },
      { name: "Sailor", icon: "⚓", desc: "Each night, choose an alive player: either you or they are drunk until dusk. You can't die." },
      { name: "Chambermaid", icon: "🛏️", desc: "Each night, choose 2 alive players: you learn how many woke tonight due to their ability." },
      { name: "Exorcist", icon: "✝️", desc: "Each night*, choose a player (different to last night): the Demon, if chosen, learns who you are then doesn't wake tonight." },
      { name: "Innkeeper", icon: "🍺", desc: "Each night*, choose 2 players: they can't die tonight, but 1 is drunk until dusk." },
      { name: "Gambler", icon: "🎲", desc: "Each night*, choose a player & guess their character: if you guess wrong, you die." },
      { name: "Gossip", icon: "🗣️", desc: "Each day, you may make a public statement. Tonight, if it was true, a player dies." },
      { name: "Courtier", icon: "👑", desc: "Once per game, at night, choose a character: they are drunk for 3 nights & 3 days." },
      { name: "Professor", icon: "🔬", desc: "Once per game, at night*, choose a dead player: if they are a Townsfolk, they are resurrected." },
      { name: "Minstrel", icon: "🪕", desc: "When a Minion dies by execution, all other players (except Travellers) are drunk until dusk tomorrow." },
      { name: "Tea Lady", icon: "🫖", desc: "If both your alive neighbors are good, they cannot die." },
      { name: "Pacifist", icon: "🕊️", desc: "Executed good players might not die." },
      { name: "Fool", icon: "🃏", desc: "The first time you die, you don't." }
    ],
    outsiders: [
      { name: "Tinker", icon: "🔧", desc: "You might die at any time." },
      { name: "Moonchild", icon: "🌙", desc: "When you learn that you died, publicly choose 1 alive player. Tonight, if they are good, they die." },
      { name: "Goon", icon: "🥊", desc: "Each night, the 1st player to choose you with their ability is drunk until dusk. You become their alignment." },
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." }
    ],
    minions: [
      { name: "Godfather", icon: "🎩", desc: "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]" },
      { name: "Devil's Advocate", icon: "⚖️", desc: "Each night, choose a living player (different to last night): they survive execution tomorrow." },
      { name: "Assassin", icon: "🗡️", desc: "Once per game, at night*, choose a player: they die, even if for some reason they could not." },
      { name: "Mastermind", icon: "🍷", desc: "If the Demon dies by execution (ending the game), play for 1 more day. If a player is executed, their team loses." }
    ],
    demons: [
      { name: "Zombuul", icon: "🧟", desc: "Each night*, if no-one died today, choose a player: they die. The 1st time you die, you live but register as dead." },
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." },
      { name: "Shabaloth", icon: "🦈", desc: "Each night*, choose 2 players: they die. A dead player you chose last night might be regurgitated." },
      { name: "Po", icon: "👹", desc: "Each night*, you may choose a player: they die. If your last choice was no-one, choose 3 players tonight." }
    ]
  },
  snv: {
    name: "Sects & Violets",
    townsfolk: [
      { name: "Clockmaker", icon: "🕰️", desc: "You start knowing how many steps from the Demon to its nearest Minion." },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct." },
      { name: "Snake Charmer", icon: "🐍", desc: "Each night, choose an alive player: a chosen Demon swaps characters and alignments with you and is then poisoned." },
      { name: "Mathematician", icon: "📐", desc: "Each night, you learn how many players' abilities worked abnormally (since dawn) due to another character's ability." },
      { name: "Flowergirl", icon: "🌸", desc: "Each night*, you learn if a Demon voted today." },
      { name: "Town Crier", icon: "📢", desc: "Each night*, you learn if a Minion nominated today." },
      { name: "Oracle", icon: "🪞", desc: "Each night*, you learn how many dead players are evil." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Philosopher", icon: "📜", desc: "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk." },
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Juggler", icon: "🤹", desc: "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct." },
      { name: "Sage", icon: "🧙‍♂️", desc: "If the Demon kills you, you learn that it is 1 of 2 players." }
    ],
    outsiders: [
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Sweetheart", icon: "🎀", desc: "When you die, 1 player is drunk from now on." },
      { name: "Barber", icon: "💈", desc: "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters." },
      { name: "Klutz", icon: "🍌", desc: "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses." }
    ],
    minions: [
      { name: "Evil Twin", icon: "👥", desc: "You & an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live." },
      { name: "Witch", icon: "🧙‍♀️", desc: "Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability." },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Pit-Hag", icon: "🍲", desc: "Each night*, choose a player & a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary." }
    ],
    demons: [
      { name: "Fang Gu", icon: "🐉", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu & you die instead. [+1 Outsider]" },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" },
      { name: "No Dashii", icon: "👺", desc: "Each night*, choose a player: they die. Your 2 Townsfolk neighbors are poisoned." },
      { name: "Vortox", icon: "🌀", desc: "Each night*, choose a player: they die. Townsfolk abilities yield false info. Each day, if no-one is executed, evil wins." }
    ]
  },
  devout: {
    name: "Devout Theists",
    townsfolk: [
      { name: "Noble", icon: "👑", desc: "You start knowing 3 players, 1 and only 1 of which is evil." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "High Priestess", icon: "📿", desc: "Each night, learn which player the Storyteller believes you should talk to most." },
      { name: "Mathematician", icon: "📐", desc: "Each night, learn how many players' abilities worked abnormally (since dawn) due to another character's ability." },
      { name: "Flowergirl", icon: "🌸", desc: "Each night*, you learn if a Demon voted today." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." },
      { name: "Juggler", icon: "🤹", desc: "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Farmer", icon: "🌾", desc: "When you die at night, an alive good player becomes a Farmer." },
      { name: "Magician", icon: "🎩", desc: "The Demon thinks you are a Minion. Minions think you are a Demon." },
      { name: "Cannibal", icon: "🍰", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Puzzlemaster", icon: "🧩", desc: "1 player is drunk, even if you die. If you guess (once) who it is, learn the Demon player, but guess wrong and get false info." },
      { name: "Golem", icon: "🗿", desc: "You may only nominate once per game. When you do, if the nominee is not the Demon, they die." },
      { name: "Klutz", icon: "🍌", desc: "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses." },
      { name: "Snitch", icon: "👄", desc: "Each Minion gets 3 bluffs." }
    ],
    minions: [
      { name: "Widow", icon: "🕷️", desc: "On your 1st night, look at the Grimoire and choose a player: they are poisoned. 1 good player knows a Widow is in play." },
      { name: "Psychopath", icon: "🪓", desc: "Each day, before nominations, you may publicly choose a player: they die. If executed, you only die if you lose roshambo." },
      { name: "Goblin", icon: "👺", desc: "If you publicly claim to be the Goblin when nominated and are executed that day, your team wins." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" }
    ],
    demons: [
      { name: "Lleech", icon: "🧙‍♂️", desc: "Each night*, choose a player: they die. You start by choosing a player: they are poisoned. You die if and only if they are dead." },
      { name: "Kazali", icon: "🌪️", desc: "Each night*, choose a player: they die. [You choose which players are which Minions. -? to +? Outsiders]" },
      { name: "Fang Gu", icon: "🐉", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu and you die instead. [+1 Outsider]" },
      { name: "Legion", icon: "✋", desc: "Each night*, a player might die. Executions fail if only evil voted. You register as a Minion too. [Most players are Legion]" }
    ]
  },
  punchy: {
    name: "Punchy",
    townsfolk: [
      { name: "Steward", icon: "📜", desc: "You start knowing 1 good player." },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "General", icon: "🎖️", desc: "Each night, you learn which alignment the Storyteller believes is winning: good, evil, or neither." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Philosopher", icon: "📜", desc: "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk." },
      { name: "Huntsman", icon: "🏹", desc: "Once per game, at night, choose a living player: the Damsel, if chosen, becomes a not-in-play Townsfolk. [+the Damsel]" },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Princess", icon: "👑", desc: "On your 1st day, if you nominated and executed a player, the Demon doesn't kill tonight." },
      { name: "Alchemist", icon: "⚗️", desc: "You have a Minion ability. When using this, the Storyteller may prompt you to choose differently." },
      { name: "Cannibal", icon: "🍰", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." }
    ],
    outsiders: [
      { name: "Ogre", icon: "🪵", desc: "On your 1st night, choose a player (not yourself): you become their alignment (you don't know which) even if drunk or poisoned." },
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Damsel", icon: "👠", desc: "All Minions know a Damsel is in play. If a Minion publicly guesses you (once), your team loses." }
    ],
    minions: [
      { name: "Harpy", icon: "🦅", desc: "Each night, choose 2 players: tomorrow, the 1st player is mad that the 2nd is evil, or one or both might die." },
      { name: "Psychopath", icon: "🪓", desc: "Each day, before nominations, you may publicly choose a player: they die. If executed, you only die if you lose roshambo." },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Vizier", icon: "👑", desc: "All players know you are the Vizier. You cannot die during the day. If good voted, you may choose to execute immediately." }
    ],
    demons: [
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." },
      { name: "Kazali", icon: "🌪️", desc: "Each night*, choose a player: they die. [You choose which players are which Minions. -? to +? Outsiders]" },
      { name: "Ojo", icon: "👁️‍🗨️", desc: "Each night*, choose a character: they die. If they are not in play, the Storyteller chooses who dies." },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" }
    ]
  },
  ib: {
    name: "Irrational Behaviour",
    townsfolk: [
      { name: "Noble", icon: "👑", desc: "You start knowing 3 players, 1 and only 1 of which is evil." },
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Shugenja", icon: "⛩️", desc: "You start knowing if your closest evil player is clockwise or anti-clockwise. If equidistant, this info is arbitrary." },
      { name: "High Priestess", icon: "📿", desc: "Each night, learn which player the Storyteller believes you should talk to most." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Village Idiot", icon: "🍭", desc: "Each night, choose a player: you learn their alignment. [+0 to +2 Village Idiots. 1 of the extras is drunk]" },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Oracle", icon: "👁️", desc: "Each night*, you learn how many dead players are evil." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Alsaahir", icon: "👳", desc: "Each day, if you publicly guess which players are Minion(s) and which are Demon(s), good wins." },
      { name: "Banshee", icon: "📢", desc: "If the Demon kills you, all players learn this. From now on, you may nominate twice per day and vote twice per nomination." },
      { name: "Cannibal", icon: "🍰", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Hermit", icon: "🗼", desc: "You have all Outsider abilities. [-0 or -1 Outsider]" },
      { name: "Zealot", icon: "🔫", desc: "If there are 5 or more players alive, you must vote for every nomination." },
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Puzzlemaster", icon: "🧩", desc: "1 player is drunk, even if you die. If you guess (once) who it is, learn the Demon player, but guess wrong and get false info." }
    ],
    minions: [
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Wraith", icon: "💀", desc: "You may choose to open your eyes at night. You wake when other evil players do." },
      { name: "Witch", icon: "🧙‍♀️", desc: "Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability." },
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Wizard", icon: "🔮", desc: "Once per game, choose to make a wish. If granted, it might have a price and leave a clue as to its nature." }
    ],
    demons: [
      { name: "Lord of Typhon", icon: "🐂", desc: "Each night*, choose a player: they die. [Evil characters are in a line. You are in the middle. +1 Minion. -? to +? Outsiders]" },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" },
      { name: "Fang Gu", icon: "🐉", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu and you die instead. [+1 Outsider]" }
    ]
  },
  tmo: {
    name: "The Midnight Oasis",
    townsfolk: [
      { name: "Noble", icon: "👑", desc: "You start knowing 3 players, 1 and only 1 of which is evil." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Snake Charmer", icon: "🐍", desc: "Each night, choose an alive player: a chosen Demon swaps characters and alignments with you and is then poisoned." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." },
      { name: "Engineer", icon: "⚙️", desc: "Once per game, at night, choose which Minions or which Demon is in play." },
      { name: "Huntsman", icon: "🏹", desc: "Once per game, at night, choose a living player: the Damsel, if chosen, becomes a not-in-play Townsfolk. [+the Damsel]" },
      { name: "Professor", icon: "🔬", desc: "Once per game, at night*, choose a dead player: if they are a Townsfolk, they are resurrected." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Farmer", icon: "🌾", desc: "When you die at night, an alive good player becomes a Farmer." },
      { name: "Poppy Grower", icon: "🌺", desc: "Minions and Demons do not know each other. If you die, they learn who each other are that night." },
      { name: "Cannibal", icon: "🍰", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." },
      { name: "Atheist", icon: "🪐", desc: "The Storyteller can break the game rules, and if executed, good wins, even if you are dead. [No evil characters]" }
    ],
    outsiders: [
      { name: "Damsel", icon: "👠", desc: "All Minions know a Damsel is in play. If a Minion publicly guesses you (once), your team loses." },
      { name: "Golem", icon: "🗿", desc: "You may only nominate once per game. When you do, if the nominee is not the Demon, they die." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Barber", icon: "💈", desc: "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters." }
    ],
    minions: [
      { name: "Mezepheles", icon: "🪶", desc: "You start knowing a secret word. The 1st good player to say this word becomes evil that night." },
      { name: "Pit-Hag", icon: "🍲", desc: "Each night*, choose a player and a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary." },
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Psychopath", icon: "🪓", desc: "Each day, before nominations, you may publicly choose a player: they die. If executed, you only die if you lose roshambo." }
    ],
    demons: [
      { name: "Al-Hadikhia", icon: "🎪", desc: "Each night*, you may choose 3 players (all players learn who): each silently chooses to live or die, but if all live, all die." },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" }
    ]
  },
  ad: {
    name: "Anonymous Dishonesty",
    townsfolk: [
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Grandmother", icon: "👵", desc: "You start knowing a good player and their character. If the Demon kills them, you die too." },
      { name: "Shugenja", icon: "⛩️", desc: "You start knowing if your closest evil player is clockwise or anti-clockwise. If equidistant, this info is arbitrary." },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "High Priestess", icon: "📿", desc: "Each night, learn which player the Storyteller believes you should talk to most." },
      { name: "General", icon: "🎖️", desc: "Each night, you learn which alignment the Storyteller believes is winning: good, evil, or neither." },
      { name: "Flowergirl", icon: "🌸", desc: "Each night*, you learn if a Demon voted today." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Alsaahir", icon: "👳", desc: "Each day, if you publicly guess which players are Minion(s) and which are Demon(s), good wins." },
      { name: "Farmer", icon: "🌾", desc: "When you die at night, an alive good player becomes a Farmer." },
      { name: "Atheist", icon: "🪐", desc: "The Storyteller can break the game rules, and if executed, good wins, even if you are dead. [No evil characters]" },
      { name: "Banshee", icon: "📢", desc: "If the Demon kills you, all players learn this. From now on, you may nominate twice per day and vote twice per nomination." }
    ],
    outsiders: [
      { name: "Ogre", icon: "🪵", desc: "On your 1st night, choose a player (not yourself): you become their alignment (you don't know which) even if drunk or poisoned." },
      { name: "Sweetheart", icon: "🎀", desc: "When you die, 1 player is drunk from now on." },
      { name: "Barber", icon: "💈", desc: "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Hatter", icon: "🎩", desc: "If you died today or tonight, the Minion and Demon players may choose new Minion and Demon characters to be." }
    ],
    minions: [
      { name: "Godfather", icon: "🎩", desc: "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]" },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" },
      { name: "Harpy", icon: "🦅", desc: "Each night, choose 2 players: tomorrow, the 1st player is mad that the 2nd is evil, or one or both might die." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive and the Demon dies, you become the Demon. (Travellers don't count.)" }
    ],
    demons: [
      { name: "Ojo", icon: "👁️‍🗨️", desc: "Each night*, choose a character: they die. If they are not in play, the Storyteller chooses who dies." }
    ]
  },
  rotmv: {
    name: "Revenge of the Martian Vampires",
    townsfolk: [
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "General", icon: "🎖️", desc: "Each night, you learn which alignment the Storyteller believes is winning: good, evil, or neither." },
      { name: "Snake Charmer", icon: "🐍", desc: "Each night, choose an alive player: a chosen Demon swaps characters and alignments with you and is then poisoned." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Innkeeper", icon: "🍺", desc: "Each night*, choose 2 players: they can't die tonight, but 1 is drunk until dusk." },
      { name: "Exorcist", icon: "✝️", desc: "Each night*, choose a player (different to last night): the Demon, if chosen, learns who you are then doesn't wake tonight." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Courtier", icon: "👑", desc: "Once per game, at night, choose a character: they are drunk for 3 nights and 3 days." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Mayor", icon: "🏛️", desc: "If only 3 players live and no execution occurs, your team wins. If you die at night, another player might die instead." },
      { name: "Cannibal", icon: "🍰", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Politician", icon: "🏛️", desc: "If you were the player most responsible for your team losing, you change alignment and win, even if dead." },
      { name: "Saint", icon: "😇", desc: "If you die by execution, your team loses." },
      { name: "Heretic", icon: "✝️", desc: "Whoever wins, loses and whoever loses, wins, even if you are dead." }
    ],
    minions: [
      { name: "Evil Twin", icon: "👥", desc: "You and an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live." },
      { name: "Mastermind", icon: "🍷", desc: "If the Demon dies by execution (ending the game), play for 1 more day. If a player is then executed, their team loses." },
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive and the Demon dies, you become the Demon. (Travellers don't count.)" }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." },
      { name: "Fang Gu", icon: "🐉", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu and you die instead. [+1 Outsider]" },
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." }
    ]
  },
  qm: {
    name: "Quick Maths",
    townsfolk: [
      { name: "Noble", icon: "👑", desc: "You start knowing 3 players, 1 and only 1 of which is evil." },
      { name: "Shugenja", icon: "⛩️", desc: "You start knowing if your closest evil player is clockwise or anti-clockwise. If equidistant, this info is arbitrary." },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "High Priestess", icon: "📿", desc: "Each night, learn which player the Storyteller believes you should talk to most." },
      { name: "General", icon: "🎖️", desc: "Each night, you learn which alignment the Storyteller believes is winning: good, evil, or neither." },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Alsaahir", icon: "👳", desc: "Each day, if you publicly guess which players are Minion(s) and which are Demon(s), good wins." },
      { name: "Nightwatchman", icon: "🕯️", desc: "Once per game, at night, choose a player: they learn you are the Nightwatchman." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Philosopher", icon: "📜", desc: "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Juggler", icon: "🤹", desc: "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct." }
    ],
    outsiders: [
      { name: "Ogre", icon: "🪵", desc: "On your 1st night, choose a player (not yourself): you become their alignment (you don't know which) even if drunk or poisoned." },
      { name: "Snitch", icon: "👄", desc: "Each Minion gets 3 bluffs." },
      { name: "Politician", icon: "🏛️", desc: "If you were the player most responsible for your team losing, you change alignment and win, even if dead." },
      { name: "Puzzlemaster", icon: "🧩", desc: "1 player is drunk, even if you die. If you guess (once) who it is, learn the Demon player, but guess wrong and get false info." }
    ],
    minions: [
      { name: "Spy", icon: "👁️", desc: "Each night, you see the Grimoire. You might register as good and as a Townsfolk or Outsider, even if dead." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" },
      { name: "Xaan", icon: "♾️", desc: "On night X, all Townsfolk are poisoned until dusk. [X Outsiders]" },
      { name: "Boffin", icon: "🧪", desc: "The Demon (even if drunk or poisoned) has a not-in-play good character's ability. You both know which." }
    ],
    demons: [
      { name: "Riot", icon: "🔥", desc: "On day 3, Minions become Riot and nominees die but nominate an alive player immediately. This must happen." }
    ]
  },
  ec: {
    name: "Extension Cord",
    townsfolk: [
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good & 1 evil character, 1 of which is correct." },
      { name: "Mathematician", icon: "📐", desc: "Each night, you learn how many players' abilities worked abnormally (since dawn) due to another character's ability." },
      { name: "Oracle", icon: "🪞", desc: "Each night*, you learn how many dead players are evil." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Huntsman", icon: "🏹", desc: "Once per game, at night, choose a living player: the Damsel, if chosen, becomes a not-in-play Townsfolk. [+the Damsel]" },
      { name: "Soldier", icon: "⚔️", desc: "You are safe from the Demon." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Cannibal", icon: "🍽️", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Recluse", icon: "🏚️", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Mutant", icon: "🧬", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Damsel", icon: "👠", desc: "All Minions know a Damsel is in play. If a Minion publicly guesses you (once), your team loses." },
      { name: "Barber", icon: "💈", desc: "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters." },
      { name: "Puzzlemaster", icon: "🧩", desc: "1 player is drunk, even if you die. If you guess (once) who it is, learn the Demon player, but guess wrong & get false info." }
    ],
    minions: [
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Spy", icon: "👁️", desc: "Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Boomdandy", icon: "💣", desc: "If you are executed, all but 3 players die. After a 10 to 1 countdown, the player with the most players pointing at them, dies." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" }
    ],
    demons: [
      { name: "No Dashii", icon: "🐙", desc: "Each night*, choose a player: they die. Your 2 Townsfolk neighbors are poisoned." }
    ]
  },
  cf: {
    name: "Catfishing",
    townsfolk: [
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Grandmother", icon: "👵", desc: "You start knowing a good player & their character. If the Demon kills them, you die too." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good & 1 evil character, 1 of which is correct." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Snake Charmer", icon: "🐍", desc: "Each night, choose an alive player: a chosen Demon swaps characters & alignments with you & is then poisoned." },
      { name: "Gambler", icon: "🎲", desc: "Each night*, choose a player & guess their character: if you guess wrong, you die." },
      { name: "Savant", icon: "📖", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true & 1 is false." },
      { name: "Philosopher", icon: "📜", desc: "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." },
      { name: "Cannibal", icon: "🍽️", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Recluse", icon: "🏚️", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Sweetheart", icon: "💖", desc: "When you die, 1 player is drunk from now on." },
      { name: "Mutant", icon: "🧬", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." }
    ],
    minions: [
      { name: "Godfather", icon: "🎩", desc: "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]" },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player & a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Pit-Hag", icon: "🧪", desc: "Each night*, choose a player & a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary." },
      { name: "Widow", icon: "🕷️", desc: "On your 1st night, look at the Grimoire & choose a player: they are poisoned. 1 good player knows a Widow is in play." }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." },
      { name: "Vigormortis", icon: "⚰️", desc: "Each night*, choose a player: they die. Minions you kill keep their ability & poison 1 Townsfolk neighbor. [-1 Outsider]" },
      { name: "Fang Gu", icon: "🦇", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu & you die instead. [+1 Outsider]" }
    ]
  },
  sp: {
    name: "Strings Pulling",
    townsfolk: [
      { name: "Washerwoman", icon: "🧺", desc: "You start knowing that 1 of 2 players is a particular Townsfolk." },
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Undertaker", icon: "🪦", desc: "Each night*, you learn which character died by execution today." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Virgin", icon: "🕊️", desc: "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Soldier", icon: "⚔️", desc: "You are safe from the Demon." },
      { name: "Mayor", icon: "🏛️", desc: "If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead." }
    ],
    outsiders: [
      { name: "Butler", icon: "🤵", desc: "Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Recluse", icon: "🏚️", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Saint", icon: "😇", desc: "If you die by execution, your team loses." }
    ],
    minions: [
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Spy", icon: "👁️", desc: "Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Baron", icon: "🎩", desc: "There are extra Outsiders in play. [+2 Outsiders]" },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." }
    ]
  },
  ngj: {
    name: "No Greater Joy",
    townsfolk: [
      { name: "Clockmaker", icon: "🕰️", desc: "You start knowing how many steps from the Demon to its nearest Minion." },
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Chambermaid", icon: "🛏️", desc: "Each night, choose 2 alive players (not yourself): you learn how many woke tonight due to their ability." },
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Sage", icon: "🧙", desc: "If the Demon kills you, you learn that it is 1 of 2 players." }
    ],
    outsiders: [
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Klutz", icon: "🤡", desc: "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses." }
    ],
    minions: [
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Baron", icon: "🎩", desc: "There are extra Outsiders in play. [+2 Outsiders]" }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." }
    ]
  },
  luf: {
    name: "Laissez un Faire",
    townsfolk: [
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Savant", icon: "📖", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true & 1 is false." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Cannibal", icon: "🍽️", desc: "You have the ability of the recently killed executee. If they are evil, you are poisoned until a good player dies by execution." }
    ],
    outsiders: [
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." },
      { name: "Sweetheart", icon: "💖", desc: "When you die, 1 player is drunk from now on." }
    ],
    minions: [
      { name: "Goblin", icon: "👺", desc: "If you publicly claim to be the Goblin when nominated & are executed that day, your team wins." },
      { name: "Widow", icon: "🕷️", desc: "On your 1st night, look at the Grimoire & choose a player: they are poisoned. 1 good player knows a Widow is in play." }
    ],
    demons: [
      { name: "Leviathan", icon: "🐋", desc: "If more than 1 good player is executed, evil wins. All players know you are in play. After day 5, evil wins." }
    ]
  },
  oti: {
    name: "On Thin Ice",
    townsfolk: [
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Philosopher", icon: "📜", desc: "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk." },
      { name: "Professor", icon: "🔬", desc: "Once per game, at night*, choose a dead player: if they are a Townsfolk, they are resurrected." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Virgin", icon: "🕊️", desc: "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately." }
    ],
    outsiders: [
      { name: "Klutz", icon: "🤡", desc: "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses." },
      { name: "Moonchild", icon: "🌙", desc: "When you learn that you died, publicly choose 1 alive player. Tonight, if it was a good player, they die." }
    ],
    minions: [
      { name: "Evil Twin", icon: "👥", desc: "You & an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live." },
      { name: "Mastermind", icon: "🎩", desc: "If the Demon dies by execution (ending the game), play for 1 more day. If a player is then executed, their team loses." }
    ],
    demons: [
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." }
    ]
  },
  twv: {
    name: "Trouble with Violets",
    townsfolk: [
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Virgin", icon: "🕊️", desc: "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Soldier", icon: "⚔️", desc: "You are safe from the Demon." },
      { name: "Mayor", icon: "🏛️", desc: "If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead." }
    ],
    outsiders: [
      { name: "Sweetheart", icon: "🎀", desc: "When you die, 1 player is drunk from now on." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Recluse", icon: "🦎", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Saint", icon: "😇", desc: "If you die by execution, your team loses." }
    ],
    minions: [
      { name: "Witch", icon: "🧙‍♀️", desc: "Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability." },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Pit-Hag", icon: "🍲", desc: "Each night*, choose a player & a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary." },
      { name: "Evil Twin", icon: "👥", desc: "You & an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live." }
    ],
    demons: [
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." },
      { name: "No Dashii", icon: "👺", desc: "Each night*, choose a player: they die. Your 2 Townsfolk neighbors are poisoned." },
      { name: "Vortox", icon: "🌀", desc: "Each night*, choose a player: they die. Townsfolk abilities yield false info. Each day, if no-one is executed, evil wins." },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" },
      { name: "Fang Gu", icon: "🐉", desc: "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu & you die instead. [+1 Outsider]" }
    ]
  },
  ud: {
    name: "Uncertain Death",
    townsfolk: [
      { name: "Clockmaker", icon: "🕰️", desc: "You start knowing how many steps from the Demon to its nearest Minion." },
      { name: "Grandmother", icon: "👵", desc: "You start knowing a good player & their character. If the Demon kills them, you die too." },
      { name: "Librarian", icon: "📚", desc: "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)" },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Flowergirl", icon: "🌸", desc: "Each night*, you learn if a Demon voted today." },
      { name: "Oracle", icon: "🪞", desc: "Each night*, you learn how many dead players are evil." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Artist", icon: "🎨", desc: "Once per game, during the day, privately ask the Storyteller any yes/no question." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." }
    ],
    outsiders: [
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Recluse", icon: "🦎", desc: "You might register as evil & as a Minion or Demon, even if dead." },
      { name: "Sweetheart", icon: "🎀", desc: "When you die, 1 player is drunk from now on." }
    ],
    minions: [
      { name: "Godfather", icon: "🎩", desc: "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]" },
      { name: "Assassin", icon: "🗡️", desc: "Once per game, at night*, choose a player: they die, even if for some reason they could not." },
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" }
    ],
    demons: [
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." },
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." },
      { name: "No Dashii", icon: "👺", desc: "Each night*, choose a player: they die. Your 2 Townsfolk neighbors are poisoned." },
      { name: "Po", icon: "👹", desc: "Each night*, you may choose a player: they die. If your last choice was no-one, choose 3 players tonight." }
    ]
  },
  hhr: {
    name: "Harold Holt's Revenge",
    townsfolk: [
      { name: "Shugenja", icon: "⛩️", desc: "You start knowing if your closest evil player is clockwise or anti-clockwise. If equidistant, this info is arbitrary." },
      { name: "Balloonist", icon: "🎈", desc: "Each night, you learn a player of a different character type than last night. [+0 or +1 Outsider]" },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct." },
      { name: "Snake Charmer", icon: "🐍", desc: "Each night, choose an alive player: a chosen Demon swaps characters and alignments with you and is then poisoned." },
      { name: "Town Crier", icon: "📢", desc: "Each night*, you learn if a Minion nominated today." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Savant", icon: "🦼", desc: "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true and 1 is false." },
      { name: "Amnesiac", icon: "❓", desc: "You do not know what your ability is. Each day, privately guess what it is: you learn how accurate you are." },
      { name: "Seamstress", icon: "🪡", desc: "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment." },
      { name: "Courtier", icon: "👑", desc: "Once per game, at night, choose a character: they are drunk for 3 nights & 3 days." },
      { name: "Magician", icon: "🎩", desc: "The Demon thinks you are a Minion. Minions think you are a Demon." }
    ],
    outsiders: [
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Damsel", icon: "👠", desc: "All Minions know a Damsel is in play. If a Minion publicly guesses you (once), your team loses." },
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." },
      { name: "Politician", icon: "🏛️", desc: "If you were the player most responsible for your team losing, you change alignment and win, even if dead." }
    ],
    minions: [
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." },
      { name: "Pit-Hag", icon: "🍲", desc: "Each night*, choose a player & a character they become (if not in play). If a Demon is made, deaths tonight are arbitrary." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" },
      { name: "Baron", icon: "🎩", desc: "There are extra Outsiders in play. [+2 Outsiders]" }
    ],
    demons: [
      { name: "Leviathan", icon: "🐋", desc: "If more than 1 good player is executed, evil wins. All players know you are in play. After day 5, evil wins." }
    ]
  },
  has: {
    name: "Hide and Seek",
    townsfolk: [
      { name: "Washerwoman", icon: "🧺", desc: "You start knowing that 1 of 2 players is a particular Townsfolk." },
      { name: "Investigator", icon: "🔍", desc: "You start knowing that 1 of 2 players is a particular Minion." },
      { name: "Chef", icon: "👨‍🍳", desc: "You start knowing how many pairs of evil players there are." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Fortune Teller", icon: "🔮", desc: "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Monk", icon: "🛡️", desc: "Each night*, choose a player (not yourself): they are safe from the Demon tonight." },
      { name: "Ravenkeeper", icon: "🦅", desc: "If you die at night, you are woken to choose a player: you learn their character." },
      { name: "Virgin", icon: "🕊️", desc: "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately." },
      { name: "Huntsman", icon: "🏹", desc: "Once per game, at night, choose a living player: the Damsel, if chosen, becomes a not-in-play Townsfolk. [+the Damsel]" }
    ],
    outsiders: [
      { name: "Damsel", icon: "👠", desc: "All Minions know a Damsel is in play. If a Minion publicly guesses you (once), your team loses." },
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Mutant", icon: "🎪", desc: "If you are 'mad' about being an Outsider, you might be executed." },
      { name: "Goon", icon: "🥊", desc: "Each night, the 1st player to choose you with their ability is drunk until dusk. You become their alignment." }
    ],
    minions: [
      { name: "Godfather", icon: "🎩", desc: "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]" },
      { name: "Mezepheles", icon: "🪶", desc: "You start knowing a secret word. The 1st good player to say this word becomes evil that night." },
      { name: "Poisoner", icon: "🧪", desc: "Each night, choose a player: they are poisoned tonight and tomorrow day." },
      { name: "Cerenovus", icon: "🧠", desc: "Each night, choose a player and a good character: they are 'mad' they are this character tomorrow, or might be executed." }
    ],
    demons: [
      { name: "Pukka", icon: "🐍", desc: "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy." },
      { name: "Vigormortis", icon: "💀", desc: "Each night*, choose a player: they die. Minions you kill keep their ability and poison 1 Townsfolk neighbor. [-1 Outsider]" },
      { name: "Imp", icon: "👹", desc: "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp." },
      { name: "Ojo", icon: "👁️‍🗨️", desc: "Each night*, choose a character: they die. If they are not in play, the Storyteller chooses who dies." }
    ]
  },
  rtb: {
    name: "Race to the Bottom",
    townsfolk: [
      { name: "Clockmaker", icon: "🕰️", desc: "You start knowing how many steps from the Demon to its nearest Minion." },
      { name: "Empath", icon: "🤝", desc: "Each night, you learn how many of your 2 alive neighbors are evil." },
      { name: "Dreamer", icon: "🌙", desc: "Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Courtier", icon: "👑", desc: "Once per game, at night, choose a character: they are drunk for 3 nights & 3 days." },
      { name: "Mayor", icon: "🏛️", desc: "If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead." }
    ],
    outsiders: [
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." },
      { name: "Klutz", icon: "🍌", desc: "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses." }
    ],
    minions: [
      { name: "Scarlet Woman", icon: "💃", desc: "If there are 5 or more players alive & the Demon dies, you become the Demon. (Travellers don't count.)" },
      { name: "Spy", icon: "👁️", desc: "Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead." }
    ],
    demons: [
      { name: "Vortox", icon: "🌀", desc: "Each night*, choose a player: they die. Townsfolk abilities yield false info. Each day, if no-one is executed, evil wins." }
    ]
  },
  alod: {
    name: "A Lleech of Distrust",
    townsfolk: [
      { name: "Pixie", icon: "🧸", desc: "You start knowing 1 in-play Townsfolk. If you were mad that you were this character, you gain their ability when they die." },
      { name: "Undertaker", icon: "⚰️", desc: "Each night*, you learn which character died by execution today." },
      { name: "Exorcist", icon: "✝️", desc: "Each night*, choose a player (different to last night): the Demon, if chosen, learns who you are then doesn't wake tonight." },
      { name: "Fisherman", icon: "🎣", desc: "Once per game, during the day, visit the Storyteller for some advice to help your team win." },
      { name: "Slayer", icon: "🏹", desc: "Once per game, during the day, publicly choose a player: if they are the Demon, they die." },
      { name: "Juggler", icon: "🤹", desc: "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct." }
    ],
    outsiders: [
      { name: "Drunk", icon: "🍺", desc: "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not." },
      { name: "Lunatic", icon: "🌘", desc: "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night." }
    ],
    minions: [
      { name: "Devil's Advocate", icon: "⚖️", desc: "Each night, choose a living player (different to last night): they survive execution tomorrow." },
      { name: "Marionette", icon: "🎎", desc: "You think you are a good character, but you are not. The Demon knows who you are. [You neighbor the Demon]" }
    ],
    demons: [
      { name: "Lleech", icon: "🧙‍♂️", desc: "Each night*, choose a player: they die. You start by choosing a player: they are poisoned. You die if and only if they are dead." }
    ]
  }
};

// 3. Official Wake Sequences for First Night and Other Nights
window.NIGHT_ORDERS = {
  tb: {
    name: "Trouble Brewing",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake all Minions together. Show them each other, and who the Demon is." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake the Demon. Show them who the Minions are and 3 not-in-play good character bluffs." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Washerwoman", type: "townsfolk", icon: "🧺", prompt: "Show 2 players and 1 Townsfolk character token. One of them is that character." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider character token (or 0 if no Outsiders)." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token. One of them is that Minion." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers (0, 1, 2...) for number of pairs of evil players sitting adjacent." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Butler", type: "outsider", icon: "🤵", prompt: "Points to 1 player to be their Master for tomorrow." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + Demon token." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill (if self, they die and a Minion becomes the new Imp)." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show that player's true character." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Butler", type: "outsider", icon: "🤵", prompt: "Points to 1 player to be their Master for tomorrow." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." }
    ]
  },
  bmr: {
    name: "Bad Moon Rising",
    first: [
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Gnome", type: "traveler", icon: "🍄", prompt: "If Gnome is in play: all players learn a player of the Gnome's alignment." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other and the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions and 3 good bluffs." },
      { role: "Sailor", type: "townsfolk", icon: "⚓", prompt: "Chooses a living player. One of them is drunk; the other cannot die." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character. If chosen, that character is drunk for 3 nights & 3 days." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "Show which Outsiders are in play." },
      { role: "Devil's Advocate", type: "minion", icon: "⚖️", prompt: "Chooses a living player (cannot repeat). That player survives execution tomorrow." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "Show their Grandchild and their character." },
      { role: "Chambermaid", type: "townsfolk", icon: "🛏️", prompt: "Points to 2 living players. Show fingers for how many wake tonight due to ability." }
    ],
    other: [
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + a Townsfolk token (if good) or Minion token (if evil)." },
      { role: "Sailor", type: "townsfolk", icon: "⚓", prompt: "Chooses a living player. One is drunk; neither can die tonight." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character to make drunk for 3 nights & 3 days." },
      { role: "Innkeeper", type: "townsfolk", icon: "🍺", prompt: "Chooses 2 players: safe from Demon tonight. 1 of them is drunk." },
      { role: "Gambler", type: "townsfolk", icon: "🎲", prompt: "Guesses 1 player and character. Dies if wrong." },
      { role: "Devil's Advocate", type: "minion", icon: "⚖️", prompt: "Chooses 1 player to survive execution tomorrow." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If Lunatic attacks: wakes and chooses target(s). Tell the real Demon who they chose." },
      { role: "Exorcist", type: "townsfolk", icon: "✝️", prompt: "Chooses 1 player (different to last night). If Demon, Demon learns who Exorcist is and does not wake." },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Zombuul / Pukka / Shabaloth / Po attacks according to rules." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "If an Outsider died today: chooses 1 player to die tonight." },
      { role: "Assassin", type: "minion", icon: "🗡️", prompt: "Once per game, may choose 1 player to die (bypasses all protection)." },
      { role: "Gossip", type: "townsfolk", icon: "🗣️", prompt: "If today's public Gossip statement was true, a player dies tonight." },
      { role: "Tinker", type: "outsider", icon: "🔧", prompt: "The Tinker might die at any time." },
      { role: "Moonchild", type: "outsider", icon: "🌙", prompt: "If Moonchild died today and chose a good player, that player dies tonight." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "If the Demon killed their Grandchild tonight, the Grandmother dies too." },
      { role: "Professor", type: "townsfolk", icon: "🔬", prompt: "May choose 1 dead player. If Townsfolk, resurrects them." },
      { role: "Chambermaid", type: "townsfolk", icon: "🛏️", prompt: "Points to 2 living players. Show how many woke tonight." }
    ]
  },
  snv: {
    name: "Sects & Violets",
    first: [
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober, healthy & true info) or 2 fingers (ability works twice)." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other and the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions and 3 good bluffs." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain their ability." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, swaps characters and Demon becomes poisoned." },
      { role: "Evil Twin", type: "minion", icon: "👥", prompt: "Wake Evil Twin & Good Twin. Show them each other and the good twin's role." },
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player. If they nominate tomorrow, they die immediately." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role. They must madly claim to be that role tomorrow." },
      { role: "Clockmaker", type: "townsfolk", icon: "🕰️", prompt: "Show fingers for how many steps from Demon to nearest Minion." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good and 1 evil role; one is correct." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "May choose 2 players. Nod 'yes' if same alignment, 'no' if different." },
      { role: "Juggler", type: "townsfolk", icon: "🤹", prompt: "Only acts on first day, but note if they woke." }
    ],
    other: [
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober, healthy & true info) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: that player regains their ability until dusk." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain their ability." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, they swap alignments and characters!" },
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player to curse if they nominate tomorrow." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role to force madness." },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Fang Gu / Vigormortis / No Dashii / Vortox attacks and acts." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good & 1 evil role." },
      { role: "Flowergirl", type: "townsfolk", icon: "🌸", prompt: "Nod 'yes' if the Demon voted today, else 'no'." },
      { role: "Town Crier", type: "townsfolk", icon: "📢", prompt: "Nod 'yes' if a Minion nominated today, else 'no'." },
      { role: "Oracle", type: "townsfolk", icon: "🪞", prompt: "Show fingers for how many dead players are evil." }
    ]
  },
  devout: {
    name: "Devout Theists",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Kazali", type: "demon", icon: "🌪️", prompt: "Chooses which players become which Minions. Wake chosen players & show them their new roles." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together (if not Snitch/Poppy Grower). Show them each other & the Demon (mind Magician)." },
      { role: "Snitch Bluffs", type: "outsider", icon: "👄", prompt: "If Snitch in play: show each Minion 3 not-in-play good character bluffs." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions (mind Magician) and 3 good character bluffs." },
      { role: "Widow", type: "minion", icon: "🕷️", prompt: "Show Grimoire. Widow chooses 1 player to poison. Wake 1 Good player: show 'A Widow is in play'." },
      { role: "Lleech", type: "demon", icon: "🧙‍♂️", prompt: "Lleech chooses 1 host player. That player is poisoned." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Noble", type: "townsfolk", icon: "👑", prompt: "Point to 3 players (1 and only 1 is evil)." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers (0, 1, 2...) for pairs of evil players sitting adjacent." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to 1 player the Storyteller believes they should talk to most." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Fang Gu / Lleech / Kazali / Legion attacks. If Fang Gu hits 1st Outsider, Outsider becomes Fang Gu." },
      { role: "Farmer", type: "townsfolk", icon: "🌾", prompt: "If Farmer died tonight, choose 1 alive good player: wake & show 'You are the Farmer'." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to 1 player the Storyteller believes they should talk to most." },
      { role: "Flowergirl", type: "townsfolk", icon: "🌸", prompt: "Nod 'yes' if a Demon voted today, else shake head 'no'." },
      { role: "Juggler", type: "townsfolk", icon: "🤹", prompt: "If day 1 guesses occurred, show fingers for total correct character guesses." },
      { role: "Mathematician", type: "townsfolk", icon: "📐", prompt: "Show fingers for how many abilities worked abnormally since dawn due to another ability." }
    ]
  },
  punchy: {
    name: "Punchy",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Kazali", type: "demon", icon: "🌪️", prompt: "Chooses players to become Minions. Wake each chosen player & show their Minion role token." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain their ability (if in play, they become drunk)." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other & Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions & 3 character bluffs." },
      { role: "Damsel Ping", type: "outsider", icon: "👠", prompt: "If Damsel is in play: wake all Minions and show the Damsel token." },
      { role: "Harpy", type: "minion", icon: "🦅", prompt: "Chooses 2 players: 1st must be mad tomorrow that the 2nd is evil, or 1 or both might die." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good character. They must madly claim that character tomorrow." },
      { role: "Alchemist", type: "townsfolk", icon: "⚗️", prompt: "If Harpy/Cerenovus ability, Alchemist wakes and selects their target(s)." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Chooses 1 player: that player is poisoned." },
      { role: "Ogre", type: "outsider", icon: "🪵", prompt: "Points to 1 player (not self). Ogre becomes that player's alignment secretly." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "May choose 1 living player. If Damsel, they become a not-in-play Townsfolk." },
      { role: "Steward", type: "townsfolk", icon: "📜", prompt: "Point to 1 good player." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of character type 1 (Townsfolk/Outsider/Minion/Demon)." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up (good winning), thumbs down (evil winning), or flat (neither)." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain ability." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self): safe from Demon attacks tonight." },
      { role: "Harpy", type: "minion", icon: "🦅", prompt: "Chooses 2 players: madness assignment for tomorrow." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role for tomorrow's madness." },
      { role: "Alchemist", type: "townsfolk", icon: "⚗️", prompt: "If Alchemist holds a wakeable Minion power, they wake and use it." },
      { role: "Princess Check", type: "townsfolk", icon: "👑", prompt: "If Princess successfully nominated & executed today, Demon cannot kill tonight!" },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Ojo / Vigormortis / Kazali attacks. (Ojo names character; Vigormortis minion kill poisons Townsfolk neighbor)." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Points to 1 player to poison. Previously poisoned player dies, then becomes healthy." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "If not used yet: may choose 1 player to turn Damsel into a Townsfolk." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of a different character type than previous night." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up, thumbs down, or flat for winning alignment." }
    ]
  },
  ib: {
    name: "Irrational Behaviour",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Lord of Typhon Info", type: "demon", icon: "🐂", prompt: "Ensure evil team is seated in an unbroken line with Lord of Typhon in the middle (+1 Minion)." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other & the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions and 3 good character bluffs." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player: cursed to die if they nominate tomorrow." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role: mad they are that role tomorrow." },
      { role: "Wizard", type: "minion", icon: "🔮", prompt: "May choose to make a wish (once per game). Storyteller grants it with a price/clue." },
      { role: "Noble", type: "townsfolk", icon: "👑", prompt: "Point to 3 players (1 and only 1 is evil)." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider token (or 0 if no Outsiders)." },
      { role: "Shugenja", type: "townsfolk", icon: "⛩️", prompt: "Point clockwise or anti-clockwise towards closest evil player (arbitrary if equidistant)." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to 1 player Storyteller believes they should talk to most." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is Demon (or Red Herring)." },
      { role: "Village Idiot", type: "townsfolk", icon: "🍭", prompt: "Points to 1 player: show thumbs up (good) or thumbs down (evil). Mind the drunk extra!" },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "Once per game, choose 2 players (not self): nod if same alignment, shake head if different." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of character type 1." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self): safe from Demon attacks tonight." },
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player: dies if they nominate tomorrow (inactive at 3 alive)." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role for tomorrow's madness." },
      { role: "Wizard", type: "minion", icon: "🔮", prompt: "May make a wish if not yet used." },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Lord of Typhon / Vigormortis / Fang Gu chooses player to die. (Fang Gu jump if 1st Outsider; Banshee alert if killed)." },
      { role: "Banshee Alert", type: "townsfolk", icon: "📢", prompt: "If Demon killed Banshee tonight: wake town immediately or announce at dawn that Banshee died to Demon." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to 1 player Storyteller believes they should talk to most." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players: nod 'yes' if Demon (or Red Herring)." },
      { role: "Village Idiot", type: "townsfolk", icon: "🍭", prompt: "Each Village Idiot wakes: chooses 1 player to learn alignment." },
      { role: "Oracle", type: "townsfolk", icon: "👁️", prompt: "Show fingers for how many dead players are evil." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "If not used yet: choose 2 players to learn if same alignment." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of a different character type than previous nights." }
    ]
  },
  tmo: {
    name: "The Midnight Oasis",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Atheist Check", type: "townsfolk", icon: "🪐", prompt: "If Atheist is in play: Storyteller can break game rules; no evil characters exist." },
      { role: "Poppy Grower Check", type: "townsfolk", icon: "🌺", prompt: "If Poppy Grower in play: DO NOT wake Minions or Demon together!" },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "If NO Poppy Grower: wake Minions together, show each other and the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "If NO Poppy Grower: wake Demon, show Minions and 3 good bluffs." },
      { role: "Damsel Ping", type: "outsider", icon: "👠", prompt: "If Damsel in play: wake all Minions and show Damsel character token." },
      { role: "Mezepheles", type: "minion", icon: "🪶", prompt: "Show the Mezepheles secret trigger word to them." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Engineer", type: "townsfolk", icon: "⚙️", prompt: "Once per game, may choose which Minions OR which Demon is in play." },
      { role: "Noble", type: "townsfolk", icon: "👑", prompt: "Point to 3 players (1 and only 1 is evil)." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, swap alignments/roles and Demon poisoned." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "May choose 1 living player: if Damsel, they become a not-in-play Townsfolk." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of character type 1." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Pit-Hag", type: "minion", icon: "🍲", prompt: "Chooses 1 player and 1 character. They become that character. (If Demon created, deaths tonight are arbitrary)." },
      { role: "Engineer", type: "townsfolk", icon: "⚙️", prompt: "May choose which Minions OR Demon is in play (once per game)." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, swaps characters & alignments!" },
      { role: "Al-Hadikhia", type: "demon", icon: "🎪", prompt: "Chooses 3 players. Storyteller announces all 3 publicly; each silently chooses live or die. If all choose live, ALL die." },
      { role: "Vigormortis", type: "demon", icon: "💀", prompt: "Chooses 1 player to die. Minions killed this way keep ability and poison 1 Townsfolk neighbor." },
      { role: "Barber Swap", type: "outsider", icon: "💈", prompt: "If Barber died today or tonight: wake Demon to choose 2 players to swap characters." },
      { role: "Farmer", type: "townsfolk", icon: "🌾", prompt: "If Farmer died tonight, 1 alive good player becomes a Farmer." },
      { role: "Professor", type: "townsfolk", icon: "🔬", prompt: "Once per game, choose 1 dead player: if Townsfolk, resurrects them." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "May choose 1 living player to transform Damsel." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of a different character type." },
      { role: "Poppy Grower Death", type: "townsfolk", icon: "🌺", prompt: "If Poppy Grower died today/tonight: wake Minions and Demon to learn each other." }
    ]
  },
  ad: {
    name: "Anonymous Dishonesty",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Atheist Check", type: "townsfolk", icon: "🪐", prompt: "If Atheist in play: Storyteller can break rules; no evil characters." },
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors the Demon. Show Demon who Marionette is." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show each other and Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions, Marionette neighbor, and 3 bluffs." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "Show which Outsiders are in play." },
      { role: "Harpy", type: "minion", icon: "🦅", prompt: "Chooses 2 players: 1st mad that 2nd is evil tomorrow." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role for tomorrow's madness." },
      { role: "Ogre", type: "outsider", icon: "🪵", prompt: "Points to 1 player (not self): secretly becomes their alignment." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "Show Grandchild and their character token." },
      { role: "Shugenja", type: "townsfolk", icon: "⛩️", prompt: "Point clockwise or anti-clockwise towards closest evil player." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to player Storyteller believes they should talk to most." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up (good), thumbs down (evil), or flat (neither)." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "If an Outsider died today, choose a player: they die tonight." },
      { role: "Harpy", type: "minion", icon: "🦅", prompt: "Chooses 2 players for tomorrow's madness." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role for madness." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If Demon died today & 5+ live: show 'You are' + Demon token." },
      { role: "Ojo", type: "demon", icon: "👁️‍🗨️", prompt: "Names a character: that character dies. If not in play, Storyteller chooses who dies." },
      { role: "Banshee", type: "townsfolk", icon: "📢", prompt: "If Demon killed Banshee tonight: wake Town to announce Banshee died (has 2 votes & may nominate)." },
      { role: "Grandmother Check", type: "townsfolk", icon: "👵", prompt: "If Demon killed the Grandchild tonight, Grandmother dies too." },
      { role: "Barber Swap", type: "outsider", icon: "💈", prompt: "If Barber died today or tonight: Demon chooses 2 players to swap characters." },
      { role: "Hatter", type: "outsider", icon: "🎩", prompt: "If Hatter died today/tonight: Minion & Demon players choose new evil roles." },
      { role: "Farmer", type: "townsfolk", icon: "🌾", prompt: "If Farmer died tonight, 1 alive good player becomes a Farmer." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to recommended player to talk to." },
      { role: "Flowergirl", type: "townsfolk", icon: "🌸", prompt: "Nod 'yes' if Demon voted today, else 'no'." },
      { role: "Undertaker", type: "townsfolk", icon: "⚰️", prompt: "Show character of player executed today." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up, thumbs down, or flat for winning team." }
    ]
  },
  rotmv: {
    name: "Revenge of the Martian Vampires",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Evil Twin", type: "minion", icon: "👥", prompt: "Wake Evil Twin & Good Twin together. Show each other and good twin's role." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other & the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions and 3 good character bluffs." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "Once per game, choose 1 character to be drunk for 3 nights and 3 days." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player: if Demon, swap alignments & roles; Demon poisoned." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Points to 1 player: that player is poisoned." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider token (or 0 if none in play)." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for alive evil neighbors." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of character type 1." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up (good), down (evil), or flat (neither)." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player: poisoned tonight and tomorrow day." },
      { role: "Innkeeper", type: "townsfolk", icon: "🍺", prompt: "Chooses 2 players: safe from Demon tonight, 1 is drunk." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character to make drunk for 3 nights/days." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player: if Demon, swap character & alignment!" },
      { role: "Exorcist", type: "townsfolk", icon: "✝️", prompt: "Chooses 1 player (different to last night): if Demon, they do NOT wake tonight." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If Demon died today & 5+ live: show 'You are' + Demon token." },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Imp (can star-pass) / Fang Gu (jump on 1st Outsider) attacks. (Mayor bounce check)." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Points to 1 player to poison. Previously poisoned player dies, then becomes healthy." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for alive evil neighbors." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of a different character type." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up, down, or flat for winning alignment." }
    ]
  },
  qm: {
    name: "Quick Maths",
    first: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Boffin", type: "minion", icon: "🧪", prompt: "Demon gains a not-in-play good ability. Wake Demon & Boffin to show each other that good ability." },
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors Demon. Show Demon who Marionette is." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show each other & Demon." },
      { role: "Snitch Bluffs", type: "outsider", icon: "👄", prompt: "If Snitch in play: show each Minion 3 not-in-play good bluffs." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions, Marionette, & 3 good bluffs." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain ability (in-play role becomes drunk)." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Ogre", type: "outsider", icon: "🪵", prompt: "Points to 1 player (not self): secretly becomes their alignment." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Nightwatchman", type: "townsfolk", icon: "🕯️", prompt: "May choose 1 player: wake that player & show 'This player is the Nightwatchman'." },
      { role: "Noble", type: "townsfolk", icon: "👑", prompt: "Point to 3 players (1 and only 1 is evil)." },
      { role: "Shugenja", type: "townsfolk", icon: "⛩️", prompt: "Point clockwise or anti-clockwise towards closest evil player." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to player Storyteller believes they should talk to most." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good and 1 evil role; 1 is correct." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "Once per game, choose 2 players: nod if same alignment, shake head if different." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up (good), down (evil), or flat (neither)." }
    ],
    other: [
      { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
      { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
      { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + Townsfolk or Minion token." },
      { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober/healthy) or 2 fingers (ability works twice)." },
      { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
      { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: they regain their ability until dusk." },
      { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain ability." },
      { role: "Riot Day 3 Check", type: "demon", icon: "🔥", prompt: "On Day 3, Minions become Riot and nominees die but nominate an alive player immediately. This must happen." },
      { role: "Xaan Day X Check", type: "minion", icon: "♾️", prompt: "On Night X (where X = # of Outsiders): all Townsfolk are poisoned until dusk." },
      { role: "Nightwatchman", type: "townsfolk", icon: "🕯️", prompt: "If not used yet: choose 1 player to learn you are Nightwatchman." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good and 1 evil role." },
      { role: "High Priestess", type: "townsfolk", icon: "📿", prompt: "Point to player to talk to." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "If not used yet: choose 2 players to learn alignment match." },
      { role: "Juggler", type: "townsfolk", icon: "🤹", prompt: "If Day 1 guesses occurred: show fingers for total correct guesses." },
      { role: "General", type: "townsfolk", icon: "🎖️", prompt: "Show thumbs up, down, or flat for winning alignment." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." }
    ]
  },
  ec: {
    name: "Extension Cord",
    first: [
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors Demon. Show Demon who Marionette is." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together (not Marionette). Show each other & Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions, Marionette, & 3 good bluffs." },
      { role: "Damsel Ping", type: "outsider", icon: "👠", prompt: "If Damsel is in play: wake all Minions and show the Damsel token." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "Once per game: may choose 1 alive player. If Damsel, turns into not-in-play Townsfolk." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token. One of them is that Minion." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good and 1 evil character; one is correct." },
      { role: "Mathematician", type: "townsfolk", icon: "📐", prompt: "Show fingers for how many abilities worked abnormally tonight due to another ability." }
    ],
    other: [
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + No Dashii token." },
      { role: "No Dashii", type: "demon", icon: "🐙", prompt: "Points to 1 player to kill (2 Townsfolk neighbors are poisoned)." },
      { role: "Barber", type: "outsider", icon: "💈", prompt: "If Barber died today/tonight: wake Demon to choose 2 players to swap characters." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show their character." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "If not used yet: may choose 1 alive player to rescue Damsel." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good & 1 evil character." },
      { role: "Oracle", type: "townsfolk", icon: "🪞", prompt: "Show fingers for how many dead players are evil." },
      { role: "Mathematician", type: "townsfolk", icon: "📐", prompt: "Show fingers for how many abilities worked abnormally since dawn." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." }
    ]
  },
  cf: {
    name: "Catfishing",
    first: [
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If 7+ players: show fake Minions & 3 bluffs. Lunatic chooses 1st night if applicable, then show Demon who Lunatic is." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together. Show them each other & the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions, 3 good bluffs, and who the Lunatic is." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain their ability (in-play role becomes drunk)." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 alive player. If Demon, swaps characters & alignments and Demon is poisoned." },
      { role: "Widow", type: "minion", icon: "🕷️", prompt: "Show Grimoire. Widow chooses 1 player to poison. Wake 1 Good player: show 'A Widow is in play'." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "Show which Outsiders are in play." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player & 1 good character. They must be 'mad' they are that character tomorrow." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers for pairs of adjacent evil players." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "Show their Grandchild and their character." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is a Demon (or Red Herring)." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good & 1 evil character; one is correct." },
      { role: "Amnesiac", type: "townsfolk", icon: "❓", prompt: "If Amnesiac has a 1st-night ability: wake and resolve their secret ability." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Point to 1 player of any character type." }
    ],
    other: [
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "If not used yet: may choose 1 good character to gain ability." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 alive player. If Demon, swap characters & alignments." },
      { role: "Pit-Hag", type: "minion", icon: "🧪", prompt: "Chooses 1 player & 1 character they become (if not in play)." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player & 1 good character to force madness tomorrow." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "Wake Lunatic to choose a player to attack; remember to show the real Demon who Lunatic chose!" },
      { role: "Demon Attack", type: "demon", icon: "👹", prompt: "Imp / Vigormortis / Fang Gu chooses a player to die (show Lunatic's choice first if in play)." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "If an Outsider died today: Godfather chooses 1 player to die." },
      { role: "Gambler", type: "townsfolk", icon: "🎲", prompt: "Chooses 1 player & guesses their character. Dies if wrong." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show their character." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is a Demon (or Red Herring)." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player: show 1 good & 1 evil character." },
      { role: "Amnesiac", type: "townsfolk", icon: "❓", prompt: "If Amnesiac has a nightly ability: wake and resolve their secret ability." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Point to 1 player of a different character type than last night." }
    ]
  },
  sp: {
    name: "Strings Pulling",
    first: [
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors Demon. Show Demon who Marionette is." },
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake Minions together (not Marionette). Show them each other & the Demon." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake Demon. Show Minions, Marionette, & 3 not-in-play good bluffs." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Washerwoman", type: "townsfolk", icon: "🧺", prompt: "Show 2 players and 1 Townsfolk character token." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider character token (or 0 if none)." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers for pairs of adjacent evil players." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring)." },
      { role: "Butler", type: "outsider", icon: "🤵", prompt: "Points to 1 player to be their Master for tomorrow." }
    ],
    other: [
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + Imp token." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill (if self, a Minion becomes the new Imp)." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show their character." },
      { role: "Undertaker", type: "townsfolk", icon: "🪦", prompt: "If a player died by execution today: show their character token." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring)." },
      { role: "Butler", type: "outsider", icon: "🤵", prompt: "Points to 1 player to be their Master for tomorrow." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." }
    ]
  },
  ngj: {
    name: "No Greater Joy",
    first: [
      { role: "Teensyville Setup", type: "system", icon: "🏘️", prompt: "5–6 players: Minions & Demon do NOT wake to learn each other or bluffs (unless Toymaker Fabled is in play)." },
      { role: "Clockmaker", type: "townsfolk", icon: "🕰️", prompt: "Show fingers for how many steps from Demon to nearest Minion." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Chambermaid", type: "townsfolk", icon: "🛏️", prompt: "Points to 2 alive players. Show fingers for how many woke tonight due to ability." }
    ],
    other: [
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + Imp token." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill." },
      { role: "Sage", type: "townsfolk", icon: "🧙", prompt: "If killed by the Demon tonight: wake Sage and point to 2 players (1 is the Demon)." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Chambermaid", type: "townsfolk", icon: "🛏️", prompt: "Points to 2 alive players. Show how many woke tonight due to ability." }
    ]
  },
  luf: {
    name: "Laissez un Faire",
    first: [
      { role: "Teensyville Setup", type: "system", icon: "🏘️", prompt: "5–6 players: Minions & Demon do NOT wake for Minion/Demon Info (unless Toymaker is in play)." },
      { role: "Leviathan", type: "demon", icon: "🐋", prompt: "Announce to all players that the Leviathan is in play!" },
      { role: "Widow", type: "minion", icon: "🕷️", prompt: "Show Grimoire. Widow chooses 1 player to poison. Wake 1 Good player: show 'A Widow is in play'." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Point to 1 player of any character type." }
    ],
    other: [
      { role: "Leviathan", type: "demon", icon: "🐋", prompt: "Remind players of Day count. Evil wins after Day 5 or if >1 good player is executed." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If Lunatic thinks they are a Demon that wakes: wake Lunatic to choose a target, then tell real Demon." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Point to 1 player of a different character type than last night." }
    ]
  },
  oti: {
    name: "On Thin Ice",
    first: [
      { role: "Teensyville Setup", type: "system", icon: "🏘️", prompt: "5–6 players: Minions & Demon do NOT wake for Minion/Demon Info (unless Toymaker is in play)." },
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "May choose 1 good character to gain their ability (in-play role becomes drunk)." },
      { role: "Evil Twin", type: "minion", icon: "👥", prompt: "Wake Evil Twin & Good Twin. Show them each other and the good twin's role." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Chooses 1 player: that player is poisoned." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "Once per game, choose 2 players: nod 'yes' if same alignment, 'no' if different." }
    ],
    other: [
      { role: "Philosopher", type: "townsfolk", icon: "📜", prompt: "If not used yet: may choose 1 good character to gain ability." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Chooses 1 player to poison. Previously poisoned player dies & becomes healthy." },
      { role: "Moonchild", type: "outsider", icon: "🌙", prompt: "If Moonchild died today & chose a good player: that player dies tonight." },
      { role: "Professor", type: "townsfolk", icon: "🔬", prompt: "Once per game, choose 1 dead player: if Townsfolk, they are resurrected." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "If not used yet: choose 2 players to learn alignment match." }
    ]
  },
  twv: {
    name: "Trouble with Violets",
    first: [
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake all Minions together. Show them each other, and who the Demon is." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake the Demon. Show them who the Minions are and 3 not-in-play good character bluffs." },
      { role: "Evil Twin", type: "minion", icon: "👥", prompt: "Wake Evil Twin & Good Twin. Show them each other and the good twin's role." },
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player. If they nominate tomorrow, they die immediately." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role. They must madly claim to be that role tomorrow." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider character token (or 0 if no Outsiders)." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token. One of them is that Minion." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers (0, 1, 2...) for number of pairs of evil players sitting adjacent." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." }
    ],
    other: [
      { role: "Witch", type: "minion", icon: "🧙‍♀️", prompt: "Points to 1 player to curse if they nominate tomorrow." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role to force madness." },
      { role: "Pit-Hag", type: "minion", icon: "🍲", prompt: "Chooses 1 player and 1 character. They become that character. (If Demon created, deaths tonight are arbitrary)." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill (if self, they die and a Minion becomes the new Imp)." },
      { role: "No Dashii", type: "demon", icon: "🐙", prompt: "Points to 1 player to kill (2 Townsfolk neighbors are poisoned)." },
      { role: "Vortox", type: "demon", icon: "🌀", prompt: "Points to 1 player: that player dies." },
      { role: "Vigormortis", type: "demon", icon: "💀", prompt: "Chooses 1 player to die. Minions killed this way keep ability and poison 1 Townsfolk neighbor." },
      { role: "Fang Gu", type: "demon", icon: "👾", prompt: "Points to 1 player: that player dies (if Outsider, becomes evil Fang Gu & old Fang Gu dies)." },
      { role: "Undertaker", type: "townsfolk", icon: "⚰️", prompt: "Show character of player executed today." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show that player's true character." }
    ]
  },
  ud: {
    name: "Uncertain Death",
    first: [
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake all Minions together. Show them each other, and who the Demon is." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake the Demon. Show them who the Minions are and 3 not-in-play good character bluffs." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "Show which Outsiders are in play." },
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors the Demon. Show Demon who Marionette is." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Chooses 1 player: that player is poisoned." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "Show their Grandchild and their character." },
      { role: "Clockmaker", type: "townsfolk", icon: "🕰️", prompt: "Show fingers for how many steps from Demon to nearest Minion." },
      { role: "Librarian", type: "townsfolk", icon: "📚", prompt: "Show 2 players and 1 Outsider character token (or 0 if no Outsiders)." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "May choose 2 players. Nod 'yes' if same alignment, 'no' if different." }
    ],
    other: [
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + Demon token." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "If an Outsider died today: chooses 1 player to die tonight." },
      { role: "Assassin", type: "minion", icon: "🗡️", prompt: "Once per game, may choose 1 player to die (bypasses all protection)." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Points to 1 player to poison. Previously poisoned player dies, then becomes healthy." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill (if self, they die and a Minion becomes the new Imp)." },
      { role: "No Dashii", type: "demon", icon: "🐙", prompt: "Points to 1 player to kill (2 Townsfolk neighbors are poisoned)." },
      { role: "Po", type: "demon", icon: "👹", prompt: "Points to 1 player (or 3 if charged last night), or nobody to charge." },
      { role: "Grandmother", type: "townsfolk", icon: "👵", prompt: "If the Demon killed their Grandchild tonight, the Grandmother dies too." },
      { role: "Undertaker", type: "townsfolk", icon: "⚰️", prompt: "Show character of player executed today." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Flowergirl", type: "townsfolk", icon: "🌸", prompt: "Nod 'yes' if the Demon voted today, else 'no'." },
      { role: "Oracle", type: "townsfolk", icon: "🪞", prompt: "Show fingers for how many dead players are evil." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show that player's true character." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "If not used yet: choose 2 players to learn if same alignment." }
    ]
  },
  hhr: {
    name: "Harold Holt's Revenge",
    first: [
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake all Minions together. Show them each other, and who the Demon is." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake the Demon. Show them who the Minions are and 3 not-in-play good character bluffs." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role. They must madly claim to be that role tomorrow." },
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors the Demon. Show Demon who Marionette is." },
      { role: "Leviathan", type: "demon", icon: "🐋", prompt: "Announce to all players that the Leviathan is in play!" },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If 7+ players: show fake Minions & 3 bluffs. Lunatic chooses 1st night if applicable, then show Demon who Lunatic is." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good and 1 evil role; one is correct." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, swaps characters and Demon becomes poisoned." },
      { role: "Shugenja", type: "townsfolk", icon: "⛩️", prompt: "Point clockwise or anti-clockwise towards closest evil player (arbitrary if equidistant)." },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of character type 1 (Townsfolk/Outsider/Minion/Demon)." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character. If chosen, that character is drunk for 3 nights & 3 days." },
      { role: "Amnesiac", type: "townsfolk", icon: "❓", prompt: "If Amnesiac has a 1st-night ability: wake and resolve their secret ability." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "May choose 2 players. Nod 'yes' if same alignment, 'no' if different." }
    ],
    other: [
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role to force madness." },
      { role: "Pit-Hag", type: "minion", icon: "🍲", prompt: "Chooses 1 player and 1 character. They become that character. (If Demon created, deaths tonight are arbitrary)." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character to make drunk for 3 nights & 3 days." },
      { role: "Leviathan", type: "demon", icon: "🐋", prompt: "Remind players of Day count. Evil wins after Day 5 or if >1 good player is executed." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If Lunatic attacks: wakes and chooses target(s). Tell the real Demon who they chose." },
      { role: "Town Crier", type: "townsfolk", icon: "📢", prompt: "Nod 'yes' if a Minion nominated today, else 'no'." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good & 1 evil role." },
      { role: "Snake Charmer", type: "townsfolk", icon: "🐍", prompt: "Chooses 1 player. If Demon, they swap alignments and characters!" },
      { role: "Balloonist", type: "townsfolk", icon: "🎈", prompt: "Show 1 player of a different character type than previous night." },
      { role: "Amnesiac", type: "townsfolk", icon: "❓", prompt: "If Amnesiac has a nightly ability: wake and resolve their secret ability." },
      { role: "Seamstress", type: "townsfolk", icon: "🪡", prompt: "If not used yet: choose 2 players to learn if same alignment." }
    ]
  },
  has: {
    name: "Hide and Seek",
    first: [
      { role: "Minion Info", type: "system", icon: "🗡️", prompt: "Wake all Minions together. Show them each other, and who the Demon is." },
      { role: "Demon Info", type: "system", icon: "👹", prompt: "Wake the Demon. Show them who the Minions are and 3 not-in-play good character bluffs." },
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role. They must madly claim to be that role tomorrow." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "Show which Outsiders are in play." },
      { role: "Mezepheles", type: "minion", icon: "🪶", prompt: "Show the Mezepheles secret trigger word to them." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Chooses 1 player: that player is poisoned." },
      { role: "Washerwoman", type: "townsfolk", icon: "🧺", prompt: "Show 2 players and 1 Townsfolk character token. One of them is that character." },
      { role: "Investigator", type: "townsfolk", icon: "🔍", prompt: "Show 2 players and 1 Minion character token. One of them is that Minion." },
      { role: "Chef", type: "townsfolk", icon: "👨‍🍳", prompt: "Show fingers (0, 1, 2...) for number of pairs of evil players sitting adjacent." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "May choose 1 living player. If Damsel, they become a not-in-play Townsfolk." }
    ],
    other: [
      { role: "Poisoner", type: "minion", icon: "🧪", prompt: "Points to 1 player. That player is poisoned tonight and tomorrow day." },
      { role: "Cerenovus", type: "minion", icon: "🧠", prompt: "Chooses 1 player and 1 good role to force madness." },
      { role: "Godfather", type: "minion", icon: "🎩", prompt: "If an Outsider died today: chooses 1 player to die tonight." },
      { role: "Monk", type: "townsfolk", icon: "🛡️", prompt: "Points to 1 player (not self). Protected from Demon attacks tonight." },
      { role: "Pukka", type: "demon", icon: "🐍", prompt: "Points to 1 player to poison. Previously poisoned player dies, then becomes healthy." },
      { role: "Imp", type: "demon", icon: "👹", prompt: "Points to 1 player to kill (if self, they die and a Minion becomes the new Imp)." },
      { role: "Vigormortis", type: "demon", icon: "💀", prompt: "Chooses 1 player to die. Minions killed this way keep ability and poison 1 Townsfolk neighbor." },
      { role: "Ojo", type: "demon", icon: "👁️‍🗨️", prompt: "Names a character: that character dies. If not in play, Storyteller chooses who dies." },
      { role: "Undertaker", type: "townsfolk", icon: "⚰️", prompt: "Show character of player executed today." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Fortune Teller", type: "townsfolk", icon: "🔮", prompt: "Points to 2 players. Nod 'yes' if either is the Demon (or Red Herring), else 'no'." },
      { role: "Ravenkeeper", type: "townsfolk", icon: "🦅", prompt: "If killed tonight: wakes, points to 1 player. Show that player's true character." },
      { role: "Huntsman", type: "townsfolk", icon: "🏹", prompt: "If not used yet: may choose 1 player to turn Damsel into a Townsfolk." }
    ]
  },
  rtb: {
    name: "Race to the Bottom",
    first: [
      { role: "Teensyville Setup", type: "system", icon: "🏘️", prompt: "5–6 players: Minions & Demon do NOT wake to learn each other or bluffs (unless Toymaker Fabled is in play)." },
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If 7+ players: show fake Minions & 3 bluffs. Lunatic chooses 1st night if applicable, then show Demon who Lunatic is." },
      { role: "Clockmaker", type: "townsfolk", icon: "🕰️", prompt: "Show fingers for how many steps from Demon to nearest Minion." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good and 1 evil role; one is correct." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character. If chosen, that character is drunk for 3 nights & 3 days." }
    ],
    other: [
      { role: "Spy", type: "minion", icon: "👁️", prompt: "Show the Grimoire for as long as they need." },
      { role: "Scarlet Woman", type: "minion", icon: "💃", prompt: "If the Demon died today and 5+ players live, show 'You are' + Demon token." },
      { role: "Courtier", type: "townsfolk", icon: "👑", prompt: "May choose 1 character to make drunk for 3 nights & 3 days." },
      { role: "Vortox", type: "demon", icon: "🌀", prompt: "Points to 1 player: that player dies." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If Lunatic attacks: wakes and chooses target(s). Tell the real Demon who they chose." },
      { role: "Empath", type: "townsfolk", icon: "🤝", prompt: "Show fingers (0, 1, 2) for how many alive neighbors are evil." },
      { role: "Dreamer", type: "townsfolk", icon: "🌙", prompt: "Chooses 1 player. Show 1 good & 1 evil role." }
    ]
  },
  alod: {
    name: "A Lleech of Distrust",
    first: [
      { role: "Teensyville Setup", type: "system", icon: "🏘️", prompt: "5–6 players: Minions & Demon do NOT wake to learn each other or bluffs (unless Toymaker Fabled is in play)." },
      { role: "Devil's Advocate", type: "minion", icon: "⚖️", prompt: "Chooses a living player (cannot repeat). That player survives execution tomorrow." },
      { role: "Marionette", type: "minion", icon: "🎎", prompt: "Marionette thinks they are good and neighbors the Demon. Show Demon who Marionette is." },
      { role: "Lleech", type: "demon", icon: "🧙‍♂️", prompt: "Lleech chooses 1 host player. That player is poisoned." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If 7+ players: show fake Minions & 3 bluffs. Lunatic chooses 1st night if applicable, then show Demon who Lunatic is." },
      { role: "Pixie", type: "townsfolk", icon: "🧸", prompt: "Show 1 in-play Townsfolk character token." }
    ],
    other: [
      { role: "Devil's Advocate", type: "minion", icon: "⚖️", prompt: "Chooses 1 player to survive execution tomorrow." },
      { role: "Exorcist", type: "townsfolk", icon: "✝️", prompt: "Chooses 1 player (different to last night). If Demon, Demon learns who Exorcist is and does not wake." },
      { role: "Lleech", type: "demon", icon: "🪱", prompt: "Points to 1 player: that player dies." },
      { role: "Lunatic", type: "outsider", icon: "🌘", prompt: "If Lunatic attacks: wakes and chooses target(s). Tell the real Demon who they chose." },
      { role: "Undertaker", type: "townsfolk", icon: "⚰️", prompt: "Show character of player executed today." },
      { role: "Juggler", type: "townsfolk", icon: "🤹", prompt: "If day 1 guesses occurred, show fingers for total correct character guesses." }
    ]
  }
};

window.TRAVELER_NIGHT_STEPS = {
  first: [
    { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
    { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
    { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "Show 'You are' + a Townsfolk token (if good) or Minion token (if evil). They gain that ability." },
    { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober, healthy & true info) or 2 fingers (ability works twice)." },
    { role: "Gnome", type: "traveler", icon: "🍄", prompt: "All players learn a player of the Gnome's alignment." }
  ],
  other: [
    { role: "Bureaucrat", type: "traveler", icon: "📋", prompt: "Points to 1 player (not self). Their vote counts as 3 votes tomorrow." },
    { role: "Thief", type: "traveler", icon: "🦹", prompt: "Points to 1 player (not self). Their vote counts negatively tomorrow." },
    { role: "Apprentice", type: "traveler", icon: "🛠️", prompt: "If Apprentice joined today (their 1st night): show 'You are' + a Townsfolk token (if good) or Minion token (if evil)." },
    { role: "Barista", type: "traveler", icon: "☕", prompt: "Choose a player: wake them and show Barista token + 1 finger (sober, healthy & true info) or 2 fingers (ability works twice)." },
    { role: "Harlot", type: "traveler", icon: "💋", prompt: "Points to a living player. Wake chosen player & show Harlot token: if they nod yes, show Harlot their character token (both might die)." },
    { role: "Bone Collector", type: "traveler", icon: "💀", prompt: "Once per game, points to a dead player: that player regains their ability until dusk." },
    { role: "Cacklejack", type: "traveler", icon: "🃏", prompt: "Tonight, choose a player different from the one Cacklejack chose today: swap their character token & wake them to show their new character." }
  ]
};

window.TRAVELER_CHARACTERS = [
  // Trouble Brewing Travelers
  { name: "Thief",          edition: "tb",  editionName: "Trouble Brewing",        scriptKey: "tb",  icon: "🦹", desc: "Each night, choose a player (not yourself): their vote counts negatively tomorrow." },
  { name: "Bureaucrat",     edition: "tb",  editionName: "Trouble Brewing",        scriptKey: "tb",  icon: "📋", desc: "Each night, choose a player (not yourself): their vote counts as 3 votes tomorrow." },
  { name: "Gunslinger",     edition: "tb",  editionName: "Trouble Brewing",        scriptKey: "tb",  icon: "🤠", desc: "Each day, after the 1st vote has been tallied, you may choose a player that voted: they die." },
  { name: "Scapegoat",      edition: "tb",  editionName: "Trouble Brewing",        scriptKey: "tb",  icon: "🐐", desc: "If a player of your alignment is executed, you might be executed instead." },
  { name: "Beggar",         edition: "tb",  editionName: "Trouble Brewing",        scriptKey: "tb",  icon: "🥣", desc: "You must use a vote token to vote. If a dead player gives you theirs, you learn their alignment. You are sober and healthy." },

  // Bad Moon Rising Travelers
  { name: "Apprentice",     edition: "bmr", editionName: "Bad Moon Rising",        scriptKey: "bmr", icon: "🛠️", desc: "On your 1st night, you gain a Townsfolk ability (if good), or a Minion ability (if evil)." },
  { name: "Matron",         edition: "bmr", editionName: "Bad Moon Rising",        scriptKey: "bmr", icon: "👵", desc: "Each day, you may choose up to 3 sets of 2 players to swap seats. Players may not leave their seats to talk in private." },
  { name: "Judge",          edition: "bmr", editionName: "Bad Moon Rising",        scriptKey: "bmr", icon: "⚖️", desc: "Once per game, if another player nominated, you may choose to force the current execution to pass or fail." },
  { name: "Voudon",         edition: "bmr", editionName: "Bad Moon Rising",        scriptKey: "bmr", icon: "🦴", desc: "Only you & the dead can vote. They don't need a vote token to do so. A 50% majority isn't required." },
  { name: "Bishop",         edition: "bmr", editionName: "Bad Moon Rising",        scriptKey: "bmr", icon: "⛪", desc: "Only the Storyteller can nominate. At least 1 opposing player must be nominated each day." },

  // Sects & Violets Travelers
  { name: "Barista",        edition: "snv", editionName: "Sects & Violets",        scriptKey: "snv", icon: "☕", desc: "Each night, until dusk, 1) a player becomes sober, healthy & gets true info, or 2) their ability works twice. They learn which." },
  { name: "Harlot",         edition: "snv", editionName: "Sects & Violets",        scriptKey: "snv", icon: "💋", desc: "Each night*, choose a living player: if they agree, you learn their character, but you both might die." },
  { name: "Butcher",        edition: "snv", editionName: "Sects & Violets",        scriptKey: "snv", icon: "🥩", desc: "Each day, after the 1st execution, you may nominate again." },
  { name: "Deviant",        edition: "snv", editionName: "Sects & Violets",        scriptKey: "snv", icon: "🤪", desc: "If you were funny today, you cannot die by exile." },
  { name: "Bone Collector", edition: "snv", editionName: "Sects & Violets",        scriptKey: "snv", icon: "💀", desc: "Once per game, at night*, choose a dead player: they regain their ability until dusk." },

  // Experimental / Carousel Travelers
  { name: "Gangster",       edition: "exp", editionName: "Experimental / Carousel", scriptKey: "",    icon: "🕴️", desc: "Once per day, you may choose to kill an alive neighbor, if your other alive neighbor agrees." },
  { name: "Gnome",          edition: "exp", editionName: "Experimental / Carousel", scriptKey: "",    icon: "🍄", desc: "All players start knowing a player of your alignment. You may choose to kill anyone who nominates them." },
  { name: "Cacklejack",     edition: "exp", editionName: "Experimental / Carousel", scriptKey: "",    icon: "🃏", desc: "Each day, choose a player: a different player changes character tonight." }
];

// Shared renderer for script_*.html reference pages
window.renderScriptReferencePage = function(scriptKey) {
  const script = (window.SCRIPT_CHARACTERS && window.SCRIPT_CHARACTERS[scriptKey]) || null;
  const container = document.getElementById('characterContainer');
  const countBadge = document.getElementById('roleCountBadge');
  if (!container) return;

  if (!script) {
    container.innerHTML = '<div class="p-6 rounded-xl bg-stone-900 border border-stone-800 text-center text-stone-400">Script data could not be loaded from botc_data.js.</div>';
    return;
  }

  const totalRoles = (script.townsfolk?.length || 0) + (script.outsiders?.length || 0) + (script.minions?.length || 0) + (script.demons?.length || 0);
  if (countBadge) countBadge.textContent = totalRoles + ' Characters';

  const sections = [
    { title: "Townsfolk", subtitle: "Good players with abilities that help the town", items: script.townsfolk, border: "border-blue-900/60", headerBg: "bg-blue-950/80 text-blue-300 border-blue-800/70", cardBg: "bg-stone-900/90 border-blue-950/80 hover:border-blue-600/80 hover:bg-stone-900", accent: "text-blue-400 group-hover:text-blue-300" },
    { title: "Outsiders", subtitle: "Good players whose abilities may hinder the town", items: script.outsiders, border: "border-cyan-900/60", headerBg: "bg-cyan-950/80 text-cyan-300 border-cyan-800/70", cardBg: "bg-stone-900/90 border-cyan-950/80 hover:border-cyan-600/80 hover:bg-stone-900", accent: "text-cyan-400 group-hover:text-cyan-300" },
    { title: "Minions",   subtitle: "Evil players who sow chaos and protect the Demon", items: script.minions,   border: "border-amber-900/60", headerBg: "bg-amber-950/80 text-amber-300 border-amber-800/70", cardBg: "bg-stone-900/90 border-amber-950/80 hover:border-amber-600/80 hover:bg-stone-900", accent: "text-amber-400 group-hover:text-amber-300" },
    { title: "Demons",    subtitle: "Evil players who kill at night and must be executed for good to win", items: script.demons, border: "border-rose-900/60", headerBg: "bg-rose-950/80 text-rose-300 border-rose-800/70", cardBg: "bg-stone-900/90 border-rose-950/80 hover:border-rose-600/80 hover:bg-stone-900", accent: "text-rose-400 group-hover:text-rose-300" }
  ];

  sections.forEach(sec => {
    if (!sec.items || sec.items.length === 0) return;

    const secBox = document.createElement('section');
    secBox.className = 'border rounded-2xl p-4 ' + sec.border + ' bg-stone-900/40 shadow-lg';

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wider mb-3 border ' + sec.headerBg;
    header.innerHTML = '<div><span class="cinzel">' + sec.title + '</span> <span class="text-[11px] font-normal opacity-75 normal-case hidden sm:inline ml-2">— ' + sec.subtitle + '</span></div><span class="text-xs font-mono">(' + sec.items.length + ')</span>';
    secBox.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';

    sec.items.forEach(c => {
      const card = document.createElement('a');
      const teamKey = sec.title.toLowerCase();
      card.href = 'botc_character.html?char=' + encodeURIComponent(c.name) + '&from=' + encodeURIComponent(scriptKey);
      card.setAttribute('data-botc-team', teamKey);
      card.className = 'botc-script-char-card group p-3.5 rounded-xl border ' + sec.cardBg + ' flex flex-col justify-between gap-2 shadow transition active:scale-[0.99] cursor-pointer';
      card.innerHTML = '<div><div class="flex items-center justify-between border-b border-stone-800/80 pb-2 mb-2"><div class="flex items-center gap-2.5 min-w-0"><span class="botc-char-medallion w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0">' + window.renderBotcIcon(c.name, c.icon, 'w-5 h-5') + '</span><span class="cinzel font-bold text-[15px] tracking-wide text-stone-100 group-hover:text-white transition-colors truncate">' + c.name + '</span></div><span class="text-[10px] font-semibold ' + sec.accent + ' opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0">Almanac →</span></div><p class="text-xs text-stone-300 leading-relaxed">' + c.desc + '</p></div>';
      grid.appendChild(card);
    });

    secBox.appendChild(grid);
    container.appendChild(secBox);
  });
};

// Shared GridStack Dashboard Initializer (Display & Grimoire)
window.initBotcDashboard = function(opts = {}) {
  if (typeof GridStack === 'undefined') return null;
  const {
    selector = '#botcDashboardGrid',
    storageKey = 'botc_dashboard_layout_v1',
    pageKey = '',
    column = 12,
    columnOpts = null,
    circleSelector = '#stageViewport',
    onCircleResize = null,
    resetBtnId = 'resetLayoutBtn',
    onSaveLayout = null,
    lockBtnId = 'lockLayoutBtn',
    onLockChange = null
  } = opts;

  const gridEl = document.querySelector(selector);
  if (!gridEl) return null;

  if (!document.getElementById('botc-gridstack-style')) {
    const style = document.createElement('style');
    style.id = 'botc-gridstack-style';
    style.textContent = `
      .grid-stack { width: 100%; }
      .grid-stack-item-content {
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        inset: 0 !important;
        touch-action: pan-y;
      }
      @media (max-width: 900px) {
        #botcDashboardGrid {
          display: flex !important;
          flex-direction: column !important;
          gap: 0.75rem !important;
          height: auto !important;
        }
        #botcDashboardGrid > .grid-stack-item {
          position: relative !important;
          top: auto !important;
          left: auto !important;
          width: 100% !important;
          height: auto !important;
          min-width: 0 !important;
        }
        #botcDashboardGrid > .grid-stack-item > .grid-stack-item-content {
          position: relative !important;
          height: auto !important;
          overflow: visible !important;
        }
        #botcDashboardGrid #stageViewport,
        #botcDashboardGrid #grimoireStageViewport {
          min-height: 360px;
        }
      }
      .botc-drag-handle { cursor: grab; user-select: none; touch-action: none; }
      .botc-drag-handle:active { cursor: grabbing; }
      .botc-grid-locked .botc-drag-handle { cursor: default !important; touch-action: pan-y !important; }
      .botc-grid-locked .ui-resizable-handle { display: none !important; }
      .ui-resizable-handle { touch-action: none; }
      .botc-drag-handle button,
      .botc-drag-handle input,
      .botc-drag-handle select,
      .botc-drag-handle a { cursor: pointer; }
      .grid-stack-placeholder > .placeholder-content {
        background: rgba(244, 63, 94, 0.14) !important;
        border: 2px dashed rgba(244, 63, 94, 0.55) !important;
        border-radius: 0.75rem !important;
      }
      .grid-stack-item > .ui-resizable-handle {
        opacity: 0;
        transition: opacity 0.15s ease;
        z-index: 30;
      }
      .grid-stack-item:hover > .ui-resizable-handle {
        opacity: 0.65;
      }
      .grid-stack-item > .ui-resizable-se {
        width: 14px;
        height: 14px;
        right: 3px;
        bottom: 3px;
        background: radial-gradient(circle at 100% 100%, rgba(251, 191, 36, 0.8) 0%, transparent 70%);
      }
      @media (hover: none), (pointer: coarse) {
        .grid-stack-item > .ui-resizable-se {
          opacity: 0.6;
          width: 18px;
          height: 18px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // Capture default layout from DOM attributes before applying saved state
  const defaultLayout = [];
  gridEl.querySelectorAll(':scope > .grid-stack-item').forEach(el => {
    const id = el.getAttribute('gs-id');
    if (!id) return;
    defaultLayout.push({
      id,
      x: parseInt(el.getAttribute('gs-x') || '0', 10),
      y: parseInt(el.getAttribute('gs-y') || '0', 10),
      w: parseInt(el.getAttribute('gs-w') || '4', 10),
      h: parseInt(el.getAttribute('gs-h') || '4', 10)
    });
  });

  // Apply saved local layout if valid
  let localSavedAt = 0;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      const saved = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.nodes) ? parsed.nodes : null);
      if (parsed && typeof parsed.updatedAt === 'number') localSavedAt = parsed.updatedAt;
      if (Array.isArray(saved)) {
        const looksCorrupted = saved.some(item =>
          item && ((item.id === 'tile-circle' && Number(item.w) < 5) ||
                   (item.id === 'tile-census' && Number(item.w) < 4))
        );
        if (looksCorrupted) {
          localStorage.removeItem(storageKey);
          localSavedAt = 0;
        } else {
          saved.forEach(item => {
            if (!item || !item.id) return;
            const el = gridEl.querySelector(`:scope > .grid-stack-item[gs-id="${item.id}"]`);
            if (el) {
              if (Number.isFinite(item.x)) el.setAttribute('gs-x', String(item.x));
              if (Number.isFinite(item.y)) el.setAttribute('gs-y', String(item.y));
              if (Number.isFinite(item.w)) el.setAttribute('gs-w', String(item.w));
              if (Number.isFinite(item.h)) el.setAttribute('gs-h', String(item.h));
            }
          });
        }
      }
    }
  } catch (e) {}

  const gridOpts = {
    column,
    cellHeight: 24,
    margin: 5,
    float: false,
    animate: true,
    draggable: {
      handle: '.botc-drag-handle',
      cancel: 'button, input, select, textarea, a, label'
    },
    resizable: {
      handles: 'all'
    }
  };
  if (columnOpts) gridOpts.columnOpts = columnOpts;
  const grid = GridStack.init(gridOpts, gridEl);

  const getNodesSnapshot = () => (grid.engine?.nodes || []).map(n => ({
    id: n.id,
    x: n.x,
    y: n.y,
    w: n.w,
    h: n.h
  })).filter(n => n.id);

  const saveLayout = (updatedAt = localSavedAt || Date.now()) => {
    try {
      localSavedAt = updatedAt;
      localStorage.setItem(storageKey, JSON.stringify({ updatedAt, nodes: getNodesSnapshot() }));
    } catch (e) {}
  };

  const applyLayoutNodes = (nodes) => {
    if (!Array.isArray(nodes) || nodes.length === 0) return;
    grid.batchUpdate();
    nodes.forEach(item => {
      if (!item || !item.id) return;
      const el = gridEl.querySelector(`:scope > .grid-stack-item[gs-id="${item.id}"]`);
      if (el) {
        grid.update(el, {
          x: Number(item.x),
          y: Number(item.y),
          w: Number(item.w),
          h: Number(item.h)
        });
      }
    });
    grid.batchUpdate(false);
    triggerCircleResize();
  };

  let resizeRaf = null;
  let pendingCircleResize = false;
  const circleEl = document.querySelector(circleSelector);
  const isEditingInsideCircle = () => {
    const active = document.activeElement;
    if (!active || !circleEl || !circleEl.contains(active)) return false;
    const tag = (active.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  };
  const triggerCircleResize = () => {
    if (typeof onCircleResize !== 'function') return;
    if (isEditingInsideCircle()) {
      pendingCircleResize = true;
      return;
    }
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      if (isEditingInsideCircle()) {
        pendingCircleResize = true;
        return;
      }
      pendingCircleResize = false;
      onCircleResize();
    });
  };

  grid.on('change', () => {
    saveLayout(Date.now());
    triggerCircleResize();
  });
  grid.on('resizestop', triggerCircleResize);
  grid.on('dragstop', triggerCircleResize);

  if (circleEl) {
    circleEl.addEventListener('focusout', () => {
      if (!pendingCircleResize) return;
      setTimeout(() => {
        if (pendingCircleResize && !isEditingInsideCircle()) {
          triggerCircleResize();
        }
      }, 100);
    });
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(triggerCircleResize);
      ro.observe(circleEl);
    }
  }

  // Load server-saved default layout if available (syncs across machines)
  if (pageKey && window.location.protocol !== 'file:') {
    fetch(`botc_sync.php?layout=${encodeURIComponent(pageKey)}&_t=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data && data.ok && Array.isArray(data.layout) && data.layout.length > 0) {
          const remoteTs = typeof data.updatedAt === 'number' ? data.updatedAt : 0;
          if (!localSavedAt || remoteTs >= localSavedAt) {
            applyLayoutNodes(data.layout);
            localSavedAt = remoteTs || Date.now();
            try {
              localStorage.setItem(storageKey, JSON.stringify({ updatedAt: localSavedAt, nodes: data.layout }));
            } catch (e) {}
          }
        }
      })
      .catch(() => {});
  }

  const resetBtn = document.getElementById(resetBtnId);
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      const nodes = getNodesSnapshot();
      const now = Date.now();
      saveLayout(now);
      if (pageKey && window.location.protocol !== 'file:') {
        fetch(`botc_sync.php?layout=${encodeURIComponent(pageKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ layout: nodes })
        })
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            const savedRemote = !!(data && data.ok);
            if (savedRemote && typeof data.updatedAt === 'number') {
              saveLayout(data.updatedAt);
            }
            if (typeof onSaveLayout === 'function') onSaveLayout(savedRemote);
          })
          .catch(() => {
            if (typeof onSaveLayout === 'function') onSaveLayout(false);
          });
      } else {
        if (typeof onSaveLayout === 'function') onSaveLayout(false);
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      setTimeout(() => {
        if (typeof grid.onParentResize === 'function') grid.onParentResize();
        if (typeof onCircleResize === 'function') onCircleResize();
      }, 60);
    }
  });

  const lockBtn = document.getElementById(lockBtnId);
  const lockStorageKey = `${storageKey}_locked_v2`;
  let isLocked = true;
  try {
    const savedLock = localStorage.getItem(lockStorageKey);
    if (savedLock !== null) isLocked = savedLock === '1';
  } catch (e) {}

  const applyLockState = (locked, notify = false) => {
    isLocked = !!locked;
    if (notify) {
      try { localStorage.setItem(lockStorageKey, isLocked ? '1' : '0'); } catch (e) {}
    }
    grid.enableMove(!isLocked);
    grid.enableResize(!isLocked);
    gridEl.classList.toggle('botc-grid-locked', isLocked);
    if (lockBtn) {
      lockBtn.title = isLocked ? 'Layout locked — tap to unlock dragging & resizing' : 'Lock tile layout to prevent accidental moves/scrolling';
      const iconEl = lockBtn.querySelector('[data-lock-icon]');
      const textEl = lockBtn.querySelector('[data-lock-text]');
      if (iconEl) iconEl.innerHTML = window.botcSvg ? window.botcSvg(isLocked ? 'lock' : 'unlock', 'w-3.5 h-3.5') : (isLocked ? '🔒' : '🔓');
      else lockBtn.innerHTML = window.botcSvg ? window.botcSvg(isLocked ? 'lock' : 'unlock', 'w-3.5 h-3.5') : (isLocked ? '🔒' : '🔓');
      if (textEl) textEl.textContent = isLocked ? 'Locked' : 'Lock';
      lockBtn.classList.toggle('border-amber-600/80', isLocked);
      lockBtn.classList.toggle('text-amber-300', isLocked);
      lockBtn.classList.toggle('bg-amber-950/60', isLocked);
    }
    if (notify && typeof onLockChange === 'function') onLockChange(isLocked);
  };

  applyLockState(isLocked, false);
  if (lockBtn) {
    lockBtn.addEventListener('click', () => applyLockState(!isLocked, true));
  }

  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      if (typeof onCircleResize === 'function') onCircleResize();
    }, 180);
  });

  return grid;
};

// Shared Room Password Auth Helper (Index, Display, Grimoire, Phone)
window.botcRoomAuth = (function() {
  const key = (room) => `botc_room_auth_${String(room || 'town-square-1')}`;
  let activePromptRoom = null;

  function getToken(room) {
    try { return sessionStorage.getItem(key(room)) || ''; } catch (e) { return ''; }
  }

  function setToken(room, token) {
    try {
      if (token) sessionStorage.setItem(key(room), token);
      else sessionStorage.removeItem(key(room));
    } catch (e) {}
  }

  function syncUrl(room, active = true) {
    const r = room || 'town-square-1';
    const tok = getToken(r);
    return `botc_sync.php?room=${encodeURIComponent(r)}${active ? '&active=1' : ''}${tok ? '&auth=' + encodeURIComponent(tok) : ''}`;
  }

  function promptUnlock(room, onUnlocked) {
    const r = room || 'town-square-1';
    if (activePromptRoom === r && document.getElementById('botcRoomUnlockModal')) return;
    const existing = document.getElementById('botcRoomUnlockModal');
    if (existing) existing.remove();
    activePromptRoom = r;

    const modal = document.createElement('div');
    modal.id = 'botcRoomUnlockModal';
    modal.className = 'fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="w-full max-w-sm rounded-2xl bg-stone-900 border border-amber-700/70 shadow-2xl p-5 space-y-4 text-left">
        <div class="flex items-center gap-2.5">
          <span class="text-2xl">🔒</span>
          <div>
            <h3 class="text-sm font-extrabold uppercase tracking-wider text-amber-200">Password-Protected Room</h3>
            <p class="text-xs text-stone-400">Room <code class="text-amber-300 font-mono">${String(r).replace(/[<>&"]/g, '')}</code> requires a password.</p>
          </div>
        </div>
        <form id="botcRoomUnlockForm" class="space-y-3">
          <input id="botcRoomUnlockInput" type="password" autocomplete="off" placeholder="Enter room password..."
                 class="w-full px-3 py-2 rounded-xl bg-stone-950 border border-stone-700 focus:border-amber-500 focus:outline-none text-sm text-stone-100">
          <div id="botcRoomUnlockErr" class="hidden text-xs text-rose-400 font-semibold"></div>
          <div class="flex items-center justify-end gap-2">
            <button type="button" id="botcRoomUnlockCancel" class="px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-bold">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-600 text-stone-950 text-xs font-extrabold">Unlock Room</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(modal);

    const input = document.getElementById('botcRoomUnlockInput');
    const errEl = document.getElementById('botcRoomUnlockErr');
    const cancelBtn = document.getElementById('botcRoomUnlockCancel');
    const form = document.getElementById('botcRoomUnlockForm');
    if (input) setTimeout(() => input.focus(), 30);

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        activePromptRoom = null;
        modal.remove();
      });
    }

    if (form) {
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const pw = input ? input.value : '';
        if (!pw) {
          if (errEl) { errEl.textContent = 'Please enter the room password.'; errEl.classList.remove('hidden'); }
          return;
        }
        try {
          const res = await fetch(`botc_sync.php?room=${encodeURIComponent(r)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'verify_room_password', password: pw })
          });
          const json = await res.json();
          if (json && json.authorized) {
            setToken(r, json.authToken || '');
            activePromptRoom = null;
            modal.remove();
            if (typeof onUnlocked === 'function') onUnlocked(json.authToken || '');
          } else {
            if (errEl) { errEl.textContent = (json && json.error) || 'Incorrect password.'; errEl.classList.remove('hidden'); }
          }
        } catch (e) {
          if (errEl) { errEl.textContent = 'Network error verifying password.'; errEl.classList.remove('hidden'); }
        }
      });
    }
  }

  return { getToken, setToken, syncUrl, promptUnlock };
})();

// Shared Parchment Light / Dark Theme Toggle (E-Ink & Daylight Friendly)
window.botcTheme = (function() {
  const THEME_KEY = 'botc_theme_v1';

  function injectStyles() {
    if (document.getElementById('botc-parchment-theme-css')) return;
    const style = document.createElement('style');
    style.id = 'botc-parchment-theme-css';
    style.textContent = `
      html.botc-parchment,
      html.botc-parchment body {
        background-color: #f4ebd9 !important;
        color: #1c1917 !important;
      }
      html.botc-parchment .glow-backdrop,
      html.botc-parchment [class*="bg-[radial-gradient"] {
        opacity: 0.12 !important;
      }
      html.botc-parchment [class*="bg-gradient-to-"] {
        background-image: none !important;
        background-color: #fbf6ec !important;
      }
      html.botc-parchment :not(body)[class*="bg-stone-950"] {
        background-color: #efe4ce !important;
      }
      html.botc-parchment [class*="bg-stone-900"] {
        background-color: #fbf6ec !important;
      }
      html.botc-parchment [class*="bg-stone-800"] {
        background-color: #e8dac0 !important;
      }
      html.botc-parchment [class*="border-stone-800"],
      html.botc-parchment [class*="border-stone-700"] {
        border-color: #c2ae8a !important;
      }
      html.botc-parchment .text-white,
      html.botc-parchment [class*="text-stone-100"],
      html.botc-parchment [class*="text-stone-200"] {
        color: #1c1917 !important;
      }
      html.botc-parchment [class*="text-stone-300"] {
        color: #292524 !important;
      }
      html.botc-parchment [class*="text-stone-400"],
      html.botc-parchment [class*="text-stone-500"] {
        color: #57534e !important;
      }
      html.botc-parchment input,
      html.botc-parchment select,
      html.botc-parchment textarea {
        background-color: #fffdf8 !important;
        color: #1c1917 !important;
        border-color: #a89474 !important;
      }
      html.botc-parchment :not(body)[class*="bg-rose-950"],
      html.botc-parchment :not(body)[class*="bg-red-950"],
      html.botc-parchment :not(body)[class*="bg-rose-900"] {
        background-color: #fde8ea !important;
        border-color: #be123c !important;
      }
      html.botc-parchment [class*="text-rose-100"],
      html.botc-parchment [class*="text-rose-200"],
      html.botc-parchment [class*="text-rose-300"],
      html.botc-parchment [class*="text-rose-400"],
      html.botc-parchment [class*="text-red-100"],
      html.botc-parchment [class*="text-red-200"],
      html.botc-parchment [class*="text-red-300"],
      html.botc-parchment [class*="text-red-400"] {
        color: #881337 !important;
      }
      html.botc-parchment :not(body)[class*="bg-red-900"] {
        background-color: #fde8ea !important;
        border-color: #be123c !important;
      }
      html.botc-parchment [class*="bg-purple-950"],
      html.botc-parchment [class*="bg-purple-900"] {
        background-color: #f3e8ff !important;
        border-color: #7e22ce !important;
      }
      html.botc-parchment [class*="text-purple-100"],
      html.botc-parchment [class*="text-purple-200"],
      html.botc-parchment [class*="text-purple-300"],
      html.botc-parchment [class*="text-purple-400"] {
        color: #581c87 !important;
      }
      html.botc-parchment [class*="bg-indigo-950"],
      html.botc-parchment [class*="bg-indigo-900"] {
        background-color: #e0e7ff !important;
        border-color: #4338ca !important;
      }
      html.botc-parchment [class*="text-indigo-100"],
      html.botc-parchment [class*="text-indigo-200"],
      html.botc-parchment [class*="text-indigo-300"],
      html.botc-parchment [class*="text-indigo-400"] {
        color: #312e81 !important;
      }
      html.botc-parchment [class*="bg-emerald-950"],
      html.botc-parchment [class*="bg-emerald-900"],
      html.botc-parchment [class*="bg-emerald-800"],
      html.botc-parchment [class*="bg-teal-950"] {
        background-color: #dcfce7 !important;
        border-color: #15803d !important;
      }
      html.botc-parchment [class*="text-emerald-100"],
      html.botc-parchment [class*="text-emerald-200"],
      html.botc-parchment [class*="text-emerald-300"],
      html.botc-parchment [class*="text-emerald-400"],
      html.botc-parchment [class*="text-teal-200"],
      html.botc-parchment [class*="text-teal-300"] {
        color: #14532d !important;
      }
      html.botc-parchment [class*="bg-amber-950"],
      html.botc-parchment [class*="bg-amber-900"],
      html.botc-parchment [class*="bg-yellow-950"],
      html.botc-parchment [class*="bg-orange-950"] {
        background-color: #fef3c7 !important;
        border-color: #b45309 !important;
      }
      html.botc-parchment [class*="text-amber-100"],
      html.botc-parchment [class*="text-amber-200"],
      html.botc-parchment [class*="text-amber-300"],
      html.botc-parchment [class*="text-amber-400"],
      html.botc-parchment [class*="text-yellow-100"],
      html.botc-parchment [class*="text-yellow-200"],
      html.botc-parchment [class*="text-yellow-300"],
      html.botc-parchment [class*="text-orange-200"],
      html.botc-parchment [class*="text-orange-300"] {
        color: #78350f !important;
      }
      html.botc-parchment [class*="bg-sky-950"],
      html.botc-parchment [class*="bg-blue-950"],
      html.botc-parchment [class*="bg-cyan-950"] {
        background-color: #e0f2fe !important;
        border-color: #0369a1 !important;
      }
      html.botc-parchment [class*="text-sky-100"],
      html.botc-parchment [class*="text-sky-200"],
      html.botc-parchment [class*="text-sky-300"],
      html.botc-parchment [class*="text-sky-400"],
      html.botc-parchment [class*="text-blue-100"],
      html.botc-parchment [class*="text-blue-200"],
      html.botc-parchment [class*="text-blue-300"],
      html.botc-parchment [class*="text-blue-400"],
      html.botc-parchment [class*="text-cyan-100"],
      html.botc-parchment [class*="text-cyan-200"],
      html.botc-parchment [class*="text-cyan-300"],
      html.botc-parchment [class*="text-cyan-400"] {
        color: #0c4a6e !important;
      }
      html.botc-parchment .almanac-list li,
      html.botc-parchment .almanac-prose p {
        color: #292524 !important;
      }
      html.botc-parchment .almanac-prose strong {
        color: #78350f !important;
      }
      html.botc-parchment .almanac-prose i,
      html.botc-parchment .almanac-prose em {
        color: #57534e !important;
      }
      html.botc-parchment [class*="bg-gradient-to-r"] {
        background-image: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  let queryThemeApplied = false;
  function isParchment() {
    if (!queryThemeApplied) {
      queryThemeApplied = true;
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('theme');
        if (q === 'parchment' || q === 'dark') {
          localStorage.setItem(THEME_KEY, q);
          return q === 'parchment';
        }
      } catch (e) {}
    }
    try { return localStorage.getItem(THEME_KEY) !== 'dark'; } catch (e) { return true; }
  }

  function updateButtons(parchment) {
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      const iconEl = btn.querySelector('[data-theme-icon]');
      const textEl = btn.querySelector('[data-theme-text]');
      if (iconEl) iconEl.innerHTML = window.botcSvg ? window.botcSvg(parchment ? 'moon' : 'scroll', 'w-3.5 h-3.5') : (parchment ? '🌙' : '📜');
      else btn.innerHTML = window.botcSvg ? window.botcSvg(parchment ? 'moon' : 'scroll', 'w-3.5 h-3.5') : (parchment ? '🌙' : '📜');
      if (textEl) textEl.textContent = parchment ? 'Dark' : 'Parchment';
      btn.title = parchment ? 'Switch back to Dark mode' : 'Switch to Light Parchment mode (e-ink friendly)';
    });
  }

  function apply(mode) {
    injectStyles();
    const parchment = mode ? (mode === 'parchment') : isParchment();
    document.documentElement.classList.toggle('botc-parchment', parchment);
    updateButtons(parchment);
  }

  function toggle() {
    const currentlyParchment = document.documentElement.classList.contains('botc-parchment');
    const next = currentlyParchment ? 'dark' : 'parchment';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    apply(next);
  }

  function bindAll() {
    apply();
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      if (btn.dataset.themeBound) return;
      btn.dataset.themeBound = '1';
      btn.addEventListener('click', toggle);
    });
  }

  if (document.readyState === 'loading') {
    apply();
    document.addEventListener('DOMContentLoaded', bindAll);
  } else {
    bindAll();
  }

  return { apply, toggle, isParchment };
})();

// Shared Circle Seat Auto-Scaling & Per-Tile Zoom Helper
window.computeCircleSeatLayout = function(W, H, count, baseW, baseH, userZoom = 1) {
  const rx0 = Math.max(40, (W / 2) - 12);
  const ry0 = Math.max(40, (H / 2) - 14);
  const arcFrac = 310 / 360;
  const perimeter = Math.PI * (3 * (rx0 + ry0) - Math.sqrt(Math.max(0, (3 * rx0 + ry0) * (rx0 + 3 * ry0)))) * arcFrac;
  const arcSlot = count > 1 ? perimeter / (count - 1) : perimeter;
  const slotFactor = count >= 10 ? 1.06 : 0.88;
  let autoScale = count > 5 ? Math.min(1, arcSlot / (Math.max(baseW, baseH) * slotFactor)) : 1;
  if (W < 420) {
    autoScale = Math.min(autoScale, Math.max(0.48, (W - 24) / (baseW * 2.55)));
  }
  autoScale = Math.max(0.45, Math.min(1, autoScale));
  const scale = Math.max(0.4, Math.min(1.5, autoScale * (userZoom || 1)));
  const visW = baseW * scale;
  const visH = baseH * scale;
  const cx = W / 2;
  const cy = H / 2;
  const rx = Math.max(40, (W / 2) - (visW / 2) - 8);
  const ry = Math.max(40, (H / 2) - (visH / 2) - 10);
  return { scale, cx, cy, rx, ry };
};

window.initCircleZoomControls = function(storageKey, onZoomChange) {
  let zoom = 1;
  try {
    const saved = parseFloat(localStorage.getItem(storageKey));
    if (Number.isFinite(saved) && saved >= 0.5 && saved <= 1.5) zoom = saved;
  } catch (e) {}

  const outBtn = document.getElementById('circleZoomOutBtn');
  const resetBtn = document.getElementById('circleZoomResetBtn');
  const inBtn = document.getElementById('circleZoomInBtn');

  const updateLabel = () => {
    if (resetBtn) resetBtn.textContent = `${Math.round(zoom * 100)}%`;
  };
  const setZoom = (next) => {
    zoom = Math.max(0.5, Math.min(1.5, Math.round(next * 100) / 100));
    try { localStorage.setItem(storageKey, String(zoom)); } catch (e) {}
    updateLabel();
    if (typeof onZoomChange === 'function') onZoomChange(zoom);
  };

  if (outBtn) outBtn.addEventListener('click', () => setZoom(zoom - 0.1));
  if (inBtn) inBtn.addEventListener('click', () => setZoom(zoom + 0.1));
  if (resetBtn) resetBtn.addEventListener('click', () => setZoom(1));
  updateLabel();

  return {
    getZoom: () => zoom,
    setZoom
  };
};

// Scroll focused inputs/textareas into view when on-screen keyboard opens
(function() {
  const scrollFocusedIntoView = (el) => {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    const tag = (el.tagName || '').toLowerCase();
    if (tag !== 'textarea' && tag !== 'input') return;
    setTimeout(() => {
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (e) {
        el.scrollIntoView(false);
      }
    }, 280);
  };
  document.addEventListener('focusin', (e) => scrollFocusedIntoView(e.target));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      if (document.activeElement) scrollFocusedIntoView(document.activeElement);
    });
  }
})();

// Global Community Disclaimer Footer (All Pages)
(function() {
  const injectDisclaimer = () => {
    if (!document.body || document.getElementById('botcFanDisclaimer')) return;
    const footer = document.createElement('footer');
    footer.id = 'botcFanDisclaimer';
    footer.className = 'w-full text-center text-[10px] leading-snug py-1.5 px-3 mt-2 border-t border-stone-800/60 flex-shrink-0';
    footer.textContent = 'Unofficial community-made fan tool. Not affiliated with, endorsed by, or associated with The Pandemonium Institute. Blood on the Clocktower is a trademark of Steven Medway and The Pandemonium Institute.';
    document.body.appendChild(footer);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectDisclaimer);
  } else {
    injectDisclaimer();
  }
})();

// Version 2.0 Gothic Brass & Wax Medallions Design System
(function() {
  if (document.getElementById('botc-v2-gothic-brass-css')) return;
  const style = document.createElement('style');
  style.id = 'botc-v2-gothic-brass-css';
  style.textContent = `
    /* Subtle obsidian-brass dashboard tiles with ornate corner filigree */
    html:not(.botc-parchment) .grid-stack-item-content,
    html:not(.botc-parchment) .botc-brass-card {
      background-color: #181514 !important;
      background-image:
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M1 14V4a3 3 0 0 1 3-3h10M4 4l3 3M4 8c2 0 4-2 4-4' fill='none' stroke='rgba(205,165,95,0.62)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='4' cy='4' r='1.4' fill='rgba(225,188,120,0.75)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M21 14V4a3 3 0 0 0-3-3H8M18 4l-3 3M18 8c-2 0-4-2-4-4' fill='none' stroke='rgba(205,165,95,0.62)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='18' cy='4' r='1.4' fill='rgba(225,188,120,0.75)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M1 8v10a3 3 0 0 0 3 3h10M4 18l3-3M4 14c2 0 4 2 4 4' fill='none' stroke='rgba(205,165,95,0.62)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='4' cy='18' r='1.4' fill='rgba(225,188,120,0.75)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M21 8v10a3 3 0 0 1-3 3H8M18 18l-3-3M18 14c-2 0-4 2-4 4' fill='none' stroke='rgba(205,165,95,0.62)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='18' cy='18' r='1.4' fill='rgba(225,188,120,0.75)'/%3E%3C/svg%3E"),
        linear-gradient(180deg, rgba(42, 34, 28, 0.38) 0%, rgba(16, 13, 12, 0.92) 100%) !important;
      background-position: 3px 3px, calc(100% - 3px) 3px, 3px calc(100% - 3px), calc(100% - 3px) calc(100% - 3px), 0 0 !important;
      background-size: 22px 22px, 22px 22px, 22px 22px, 22px 22px, 100% 100% !important;
      background-repeat: no-repeat !important;
      border: 1px solid rgba(160, 122, 62, 0.65) !important;
      box-shadow: inset 0 0 0 1px rgba(180, 142, 78, 0.16), inset 0 1px 0 rgba(235, 198, 130, 0.14), 0 8px 24px rgba(0, 0, 0, 0.55) !important;
    }

    html.botc-parchment .grid-stack-item-content,
    html.botc-parchment .botc-brass-card {
      background-color: #fbf6ec !important;
      background-image:
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M1 14V4a3 3 0 0 1 3-3h10M4 4l3 3M4 8c2 0 4-2 4-4' fill='none' stroke='rgba(146,108,52,0.52)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='4' cy='4' r='1.4' fill='rgba(146,108,52,0.68)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M21 14V4a3 3 0 0 0-3-3H8M18 4l-3 3M18 8c-2 0-4-2-4-4' fill='none' stroke='rgba(146,108,52,0.52)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='18' cy='4' r='1.4' fill='rgba(146,108,52,0.68)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M1 8v10a3 3 0 0 0 3 3h10M4 18l3-3M4 14c2 0 4 2 4 4' fill='none' stroke='rgba(146,108,52,0.52)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='4' cy='18' r='1.4' fill='rgba(146,108,52,0.68)'/%3E%3C/svg%3E"),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M21 8v10a3 3 0 0 1-3 3H8M18 18l-3-3M18 14c-2 0-4 2-4 4' fill='none' stroke='rgba(146,108,52,0.52)' stroke-width='1.2' stroke-linecap='round'/%3E%3Ccircle cx='18' cy='18' r='1.4' fill='rgba(146,108,52,0.68)'/%3E%3C/svg%3E") !important;
      background-position: 3px 3px, calc(100% - 3px) 3px, 3px calc(100% - 3px), calc(100% - 3px) calc(100% - 3px) !important;
      background-size: 22px 22px !important;
      background-repeat: no-repeat !important;
      border: 1px solid rgba(146, 108, 52, 0.58) !important;
      box-shadow: inset 0 0 0 1px rgba(146, 108, 52, 0.16), inset 0 1px 0 rgba(255, 248, 228, 0.7), 0 6px 18px rgba(45, 32, 16, 0.12) !important;
    }

    html:not(.botc-parchment) .botc-recessed {
      background: #0c0a09 !important;
      border-color: rgba(120, 92, 46, 0.42) !important;
      box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.65);
    }
    html.botc-parchment .botc-recessed {
      background: #efe4ce !important;
      border-color: rgba(146, 108, 52, 0.42) !important;
      color: #1c1917 !important;
    }

    .botc-phase-hdr {
      container-type: inline-size;
    }
    .botc-phase-title {
      font-size: clamp(10px, 6.2cqi, 15px);
      line-height: 1.15;
      white-space: nowrap;
    }
    .botc-phase-desc {
      font-size: clamp(8px, 3.6cqi, 10px);
      line-height: 1.2;
      white-space: nowrap;
    }

    /* Gothic Brass Seat Card (Engraved Double-Hairline & Rivets) */
    html:not(.botc-parchment) .botc-seat-card {
      background-color: #181514;
      background-image:
        radial-gradient(circle at 5px 5px, rgba(205, 165, 95, 0.72) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) 5px, rgba(205, 165, 95, 0.72) 1.2px, transparent 1.6px),
        radial-gradient(circle at 5px calc(100% - 5px), rgba(205, 165, 95, 0.72) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) calc(100% - 5px), rgba(205, 165, 95, 0.72) 1.2px, transparent 1.6px),
        linear-gradient(180deg, #211c19 0%, #13100f 100%);
      border: 1px solid rgba(182, 140, 74, 0.72);
      box-shadow:
        inset 0 0 0 2px #141110,
        inset 0 0 0 3px rgba(182, 140, 74, 0.28),
        0 4px 12px rgba(0, 0, 0, 0.65);
    }
    html.botc-parchment .botc-seat-card {
      background: linear-gradient(180deg, #fffaf0 0%, #efe4ce 100%);
      border: 1px solid rgba(146, 108, 52, 0.68);
      color: #1c1917;
      box-shadow:
        inset 0 0 0 2px #f6ecd8,
        inset 0 0 0 3px rgba(146, 108, 52, 0.25),
        0 3px 10px rgba(45, 32, 16, 0.14);
    }
    html:not(.botc-parchment) .botc-seat-card.botc-seat-dead {
      background-image:
        radial-gradient(circle at 5px 5px, rgba(220, 110, 120, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) 5px, rgba(220, 110, 120, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at 5px calc(100% - 5px), rgba(220, 110, 120, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) calc(100% - 5px), rgba(220, 110, 120, 0.6) 1.2px, transparent 1.6px),
        linear-gradient(180deg, #45161b 0%, #260c0f 100%);
      border-color: rgba(190, 62, 74, 0.85);
      box-shadow:
        inset 0 0 0 2px #21090c,
        inset 0 0 0 3px rgba(205, 78, 90, 0.25),
        0 4px 10px rgba(0, 0, 0, 0.6);
    }
    html.botc-parchment .botc-seat-card.botc-seat-dead {
      background: linear-gradient(180deg, #f3dadd 0%, #e5bfc4 100%);
      border-color: rgba(159, 18, 57, 0.65);
      color: #4c0519;
    }
    html:not(.botc-parchment) .botc-seat-card.botc-seat-night {
      background-image:
        radial-gradient(circle at 5px 5px, rgba(215, 130, 175, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) 5px, rgba(215, 130, 175, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at 5px calc(100% - 5px), rgba(215, 130, 175, 0.6) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) calc(100% - 5px), rgba(215, 130, 175, 0.6) 1.2px, transparent 1.6px),
        linear-gradient(180deg, #42162b 0%, #230b17 100%);
      border-color: rgba(192, 82, 136, 0.85);
      box-shadow:
        inset 0 0 0 2px #1e0913,
        inset 0 0 0 3px rgba(205, 95, 150, 0.25),
        0 4px 10px rgba(0, 0, 0, 0.6);
    }
    html.botc-parchment .botc-seat-card.botc-seat-night {
      background: linear-gradient(180deg, #f5d8ea 0%, #e8bdd7 100%);
      border-color: rgba(157, 23, 77, 0.65);
      color: #500724;
    }
    html:not(.botc-parchment) .botc-seat-card.botc-seat-block {
      background-image:
        radial-gradient(circle at 5px 5px, rgba(252, 165, 165, 0.75) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) 5px, rgba(252, 165, 165, 0.75) 1.2px, transparent 1.6px),
        radial-gradient(circle at 5px calc(100% - 5px), rgba(252, 165, 165, 0.75) 1.2px, transparent 1.6px),
        radial-gradient(circle at calc(100% - 5px) calc(100% - 5px), rgba(252, 165, 165, 0.75) 1.2px, transparent 1.6px),
        linear-gradient(180deg, #421418 0%, #20090b 100%) !important;
      border-color: rgba(248, 113, 113, 0.95) !important;
      box-shadow:
        0 0 18px rgba(239, 68, 68, 0.55),
        inset 0 0 0 2px #260a0d,
        inset 0 0 0 3px rgba(248, 113, 113, 0.35) !important;
    }
    html.botc-parchment .botc-seat-card.botc-seat-block {
      background: linear-gradient(180deg, #ffe4e6 0%, #fecdd3 100%) !important;
      border-color: #be123c !important;
      color: #881337 !important;
      box-shadow: 0 0 14px rgba(190, 18, 60, 0.35) !important;
    }
    html:not(.botc-parchment) .botc-seat-card.botc-seat-mine {
      border-color: rgba(251, 191, 36, 0.96) !important;
      box-shadow:
        0 0 18px rgba(245, 158, 11, 0.5),
        inset 0 0 0 2px #1c1610,
        inset 0 0 0 3px rgba(251, 191, 36, 0.42) !important;
    }
    html.botc-parchment .botc-seat-card.botc-seat-mine {
      border-color: #b45309 !important;
      box-shadow: 0 0 14px rgba(180, 83, 9, 0.35) !important;
    }

    /* Wax Seal Medallion Badge */
    .botc-wax-seal {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 9999px;
      font-family: 'Cinzel', serif;
      font-weight: 900;
      box-shadow: inset 0 1px 2px rgba(255, 240, 200, 0.28), inset 0 -2px 3px rgba(0, 0, 0, 0.55), 0 2px 5px rgba(0, 0, 0, 0.5);
    }
    .botc-wax-brass {
      background: radial-gradient(circle at 35% 30%, #9c793e, #5a421e 78%);
      border: 1px solid #c59b52;
      color: #fef3c7;
    }
    .botc-wax-crimson {
      background: radial-gradient(circle at 35% 30%, #9f2631, #5a1118 78%);
      border: 1px solid #dc4b59;
      color: #ffe4e6;
    }
    .botc-wax-emerald {
      background: radial-gradient(circle at 35% 30%, #177a58, #0c4431 78%);
      border: 1px solid #34d399;
      color: #d1fae5;
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.55), inset 0 1px 2px rgba(255, 255, 255, 0.25);
    }
    .botc-wax-muted {
      background: radial-gradient(circle at 35% 30%, #44403c, #262321 78%);
      border: 1px solid #78716c;
      color: #d6d3d1;
    }

    /* Center Nomination Plaque (Double-Hairline Brass & Crimson) */
    html:not(.botc-parchment) .botc-nom-plaque {
      background: radial-gradient(circle at 50% 0%, rgba(127, 29, 29, 0.35), rgba(18, 14, 13, 0.97) 75%) !important;
      border: 1.5px solid rgba(195, 152, 82, 0.85) !important;
      box-shadow:
        0 0 28px rgba(185, 28, 28, 0.35),
        inset 0 0 0 3px #141110,
        inset 0 0 0 4px rgba(195, 152, 82, 0.45) !important;
    }
    html.botc-parchment .botc-nom-plaque {
      background: radial-gradient(circle at 50% 0%, rgba(190, 18, 60, 0.12), #fbf6ec 75%) !important;
      border: 1.5px solid rgba(146, 108, 52, 0.8) !important;
      box-shadow: 0 6px 20px rgba(45, 32, 16, 0.2) !important;
    }

    /* Astrolabe Circle Watermark (Concentric Brass Rings & Crosshairs) */
    .botc-astrolabe-ring {
      position: absolute;
      inset: 8%;
      border-radius: 9999px;
      border: 1.5px solid rgba(195, 155, 82, 0.32);
      background-image:
        radial-gradient(circle at center, transparent 48%, rgba(195, 155, 82, 0.22) 48.3%, transparent 48.8%),
        radial-gradient(circle at center, transparent 62%, rgba(195, 155, 82, 0.16) 62.3%, transparent 62.8%),
        linear-gradient(0deg, transparent 49.7%, rgba(195, 155, 82, 0.1) 50%, transparent 50.3%),
        linear-gradient(90deg, transparent 49.7%, rgba(195, 155, 82, 0.1) 50%, transparent 50.3%),
        linear-gradient(45deg, transparent 49.7%, rgba(195, 155, 82, 0.08) 50%, transparent 50.3%),
        linear-gradient(-45deg, transparent 49.7%, rgba(195, 155, 82, 0.08) 50%, transparent 50.3%);
      box-shadow: 0 0 0 6px rgba(195, 155, 82, 0.08), inset 0 0 0 10px rgba(195, 155, 82, 0.06);
      pointer-events: none;
    }

    /* Gothic Brass Buttons & Gold Primary CTA */
    html:not(.botc-parchment) .botc-brass-btn {
      background: linear-gradient(180deg, #27211d 0%, #171311 100%) !important;
      border: 1px solid rgba(182, 140, 74, 0.6) !important;
      color: #f5e6c8 !important;
      box-shadow: inset 0 1px 0 rgba(255, 232, 185, 0.14), 0 2px 6px rgba(0, 0, 0, 0.45);
    }
    html:not(.botc-parchment) .botc-brass-btn:hover {
      border-color: rgba(215, 172, 98, 0.85) !important;
    }
    html.botc-parchment .botc-brass-btn {
      background: linear-gradient(180deg, #fffaf0 0%, #ede0c8 100%) !important;
      border: 1px solid rgba(146, 108, 52, 0.65) !important;
      color: #292524 !important;
    }
    html:not(.botc-parchment) .botc-gold-btn {
      background: linear-gradient(180deg, #dfb468 0%, #a5772f 100%) !important;
      border: 1px solid #f4d392 !important;
      color: #1a1207 !important;
      box-shadow: 0 0 12px rgba(217, 165, 75, 0.4), inset 0 1px 0 rgba(255, 248, 225, 0.55) !important;
    }
    html.botc-parchment .botc-gold-btn {
      background: linear-gradient(180deg, #e7ba66 0%, #bd862b 100%) !important;
      border: 1px solid #8a5e14 !important;
      color: #1c1204 !important;
      box-shadow: 0 2px 6px rgba(92, 62, 14, 0.25), inset 0 1px 0 rgba(255, 248, 220, 0.65) !important;
    }

    /* Two-Tone Census Card & Highlighted Execution Plaque */
    html:not(.botc-parchment) .botc-census-box {
      background: #0c0a09 !important;
      border: 1px solid rgba(145, 110, 56, 0.52) !important;
      overflow: hidden;
    }
    html.botc-parchment .botc-census-box {
      background: #fbf6ec !important;
      border: 1px solid rgba(146, 108, 52, 0.5) !important;
      overflow: hidden;
    }
    html:not(.botc-parchment) .botc-exec-highlight {
      background: radial-gradient(circle at 50% 0%, rgba(185, 28, 28, 0.25), #0c0a09 75%) !important;
      border: 1px solid rgba(235, 150, 75, 0.8) !important;
      box-shadow: 0 0 14px rgba(220, 38, 38, 0.28), inset 0 1px 0 rgba(254, 215, 170, 0.16) !important;
    }
    html.botc-parchment .botc-exec-highlight {
      background: #fde8ea !important;
      border: 1.5px solid #be123c !important;
    }

    /* High-Visibility Unread Tab Highlight (Dark & Parchment) */
    html:not(.botc-parchment) .botc-tab-unread {
      background: linear-gradient(180deg, rgba(217, 119, 6, 0.34) 0%, rgba(146, 64, 14, 0.42) 100%) !important;
      border: 1px solid rgba(251, 191, 36, 0.9) !important;
      color: #fef3c7 !important;
      box-shadow: 0 0 12px rgba(245, 158, 11, 0.45) !important;
    }
    html.botc-parchment .botc-tab-unread {
      background: #fef3c7 !important;
      border: 1.5px solid #b45309 !important;
      color: #78350f !important;
      box-shadow: 0 0 10px rgba(180, 83, 9, 0.28) !important;
    }

    /* Accessible Keyboard Focus Rings */
    button:focus-visible, select:focus-visible, input:focus-visible, textarea:focus-visible, a:focus-visible {
      outline: 2px solid rgba(251, 191, 36, 0.85) !important;
      outline-offset: 2px !important;
    }
  `;
  document.head.appendChild(style);
})();

(function initBotcSvgIcons() {
  const P = {
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    scroll: '<path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    circle: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    card: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 10h8M8 14h5"/>',
    gavel: '<path d="m14 13-7.5 7.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L11 10"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
    skull: '<circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><path d="M8 20v2h8v-2"/><path d="m12.5 17-.5-1-.5 1h1z"/><path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    ghost: '<path d="M9 10h.01M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>',
    hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
    tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    thumbsUp: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
    thumbsDown: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    rotateCw: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    rotateCcw: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    skipForward: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>',
    sunrise: '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
    tv: '<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>',
    smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    mask: '<path d="M2 12a5 5 0 0 0 5 5 8 8 0 0 1 5 2 8 8 0 0 1 5-2 5 5 0 0 0 5-5V7h-5a8 8 0 0 0-5 2 8 8 0 0 0-5-2H2Z"/><path d="M6 11c1.5 0 3 .5 3 2-2 0-3 0-3-2Z"/><path d="M18 11c-1.5 0-3 .5-3 2 2 0 3 0 3-2Z"/>'
  };
  window.botcSvg = function(name, cls = 'w-3.5 h-3.5') {
    const d = P[name];
    if (!d) return '';
    return `<svg class="${cls} inline-block shrink-0 align-middle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  };
  window.hydrateBotcSvgIcons = function(root = document) {
    (root || document).querySelectorAll('[data-botc-icon]').forEach(el => {
      const name = el.getAttribute('data-botc-icon');
      const cls = el.getAttribute('data-botc-icon-class') || 'w-3.5 h-3.5';
      const svg = window.botcSvg(name, cls);
      if (svg) el.innerHTML = svg;
    });
  };
  window.bindBotcEscapeClose = function(modalRules) {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      for (const rule of (modalRules || [])) {
        const el = document.getElementById(rule.id);
        if (el && !el.classList.contains('hidden')) {
          if (typeof rule.onClose === 'function') rule.onClose(el);
          else el.classList.add('hidden');
          e.preventDefault();
          break;
        }
      }
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.hydrateBotcSvgIcons());
  } else {
    window.hydrateBotcSvgIcons();
  }
})();


/* === Shared Victorian Parlor Tabletop Theme (ALL DEV PAGES) === */
(function initDevParlorTabletopTheme() {
  if (document.getElementById('botc-parlor-tabletop-dev-css')) return;
  const style = document.createElement('style');
  style.id = 'botc-parlor-tabletop-dev-css';
  style.textContent = `
    /* 1. Aged-Walnut Parlor Desk Backdrop on Every Page */
    html.botc-parchment body {
      background-color: #5b4028 !important;
      background-image:
        radial-gradient(ellipse at 50% 35%, rgba(255, 224, 170, 0.16) 0%, transparent 56%),
        radial-gradient(ellipse at 50% 100%, rgba(24, 14, 6, 0.45) 0%, transparent 62%),
        repeating-linear-gradient(0deg, rgba(28, 16, 8, 0.18) 0px, rgba(28, 16, 8, 0.18) 1.5px, transparent 1.5px, transparent 48px),
        repeating-linear-gradient(0deg, rgba(255, 220, 175, 0.04) 0px, rgba(255, 220, 175, 0.04) 2px, transparent 2px, transparent 9px),
        linear-gradient(180deg, #6b4b30 0%, #573d26 52%, #47301c 100%) !important;
      background-attachment: fixed !important;
    }
    html:not(.botc-parchment) body {
      background-color: #140e0a !important;
      background-image:
        radial-gradient(circle at 12% 10%, rgba(245, 162, 66, 0.14) 0%, transparent 34%),
        radial-gradient(circle at 88% 12%, rgba(245, 162, 66, 0.12) 0%, transparent 32%),
        radial-gradient(ellipse at 50% 100%, rgba(0, 0, 0, 0.7) 0%, transparent 62%),
        repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0px, rgba(0, 0, 0, 0.28) 1.5px, transparent 1.5px, transparent 48px),
        repeating-linear-gradient(0deg, rgba(255, 214, 153, 0.025) 0px, rgba(255, 214, 153, 0.025) 2px, transparent 2px, transparent 10px),
        linear-gradient(180deg, #241912 0%, #17100b 55%, #0e0906 100%) !important;
      background-attachment: fixed !important;
    }

    /* 2. Brass-Riveted Parlor Lintel Header */
    body > header {
      padding: 0.5rem 0.85rem !important;
      border-radius: 0.55rem;
      position: relative;
    }
    html.botc-parchment body > header {
      background:
        radial-gradient(circle at 7px 7px, #8c6430 0 2.2px, transparent 2.8px),
        radial-gradient(circle at calc(100% - 7px) 7px, #8c6430 0 2.2px, transparent 2.8px),
        radial-gradient(circle at 7px calc(100% - 7px), #8c6430 0 2.2px, transparent 2.8px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #8c6430 0 2.2px, transparent 2.8px),
        linear-gradient(180deg, rgba(252, 242, 220, 0.42) 0%, rgba(224, 198, 152, 0.48) 100%),
        url('img/parchment_tile_tex.jpg?v=3') !important;
      background-size: auto, auto, auto, auto, auto, 420px 420px !important;
      border: 2px solid #7c582b !important;
      box-shadow: 0 8px 18px rgba(18, 10, 4, 0.42), inset 0 0 0 1px rgba(255, 252, 244, 0.52), inset 0 0 18px rgba(108, 68, 28, 0.24) !important;
    }
    html:not(.botc-parchment) body > header {
      background:
        radial-gradient(circle at 7px 7px, #c9a055 0 2.2px, transparent 2.8px),
        radial-gradient(circle at calc(100% - 7px) 7px, #c9a055 0 2.2px, transparent 2.8px),
        radial-gradient(circle at 7px calc(100% - 7px), #c9a055 0 2.2px, transparent 2.8px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #c9a055 0 2.2px, transparent 2.8px),
        linear-gradient(180deg, #2f2319 0%, #1d150f 100%) !important;
      border: 2px solid #8a6634 !important;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(235, 198, 130, 0.18), inset 0 0 0 3px rgba(186, 142, 76, 0.12) !important;
    }

    /* 3. Brass-Riveted Double-Bordered Ledger Cards (Portal, Phone Sheet, Manual, Guide, Characters, Scripts, GridStack) */
    #botcPhoneSheet {
      border-radius: 0.6rem;
      padding: 0.4rem 0.45rem !important;
      position: relative;
      box-sizing: border-box !important;
      max-width: min(100%, 36rem) !important;
    }
    html.botc-parchment .botc-brass-card,
    html.botc-parchment #botcPhoneSheet,
    html.botc-parchment #botcDashboardGrid.botc-grid-locked .grid-stack-item-content {
      background:
        radial-gradient(circle at 7px 7px, #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) 7px, #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at 7px calc(100% - 7px), #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        linear-gradient(180deg, rgba(226, 200, 154, 0.48) 0%, rgba(252, 242, 222, 0.34) 10%, rgba(250, 238, 214, 0.28) 50%, rgba(232, 208, 166, 0.38) 90%, rgba(206, 174, 124, 0.56) 100%),
        url('img/parchment_tile_tex.jpg?v=3') !important;
      background-size: auto, auto, auto, auto, auto, 420px 420px !important;
      border: 2px solid #755327 !important;
      border-radius: 6px !important;
      box-shadow:
        0 10px 22px rgba(20, 10, 4, 0.45),
        inset 0 0 0 1px rgba(255, 250, 236, 0.46),
        inset 0 0 0 3px rgba(138, 98, 48, 0.22),
        inset 0 0 28px rgba(108, 68, 28, 0.26) !important;
    }
    html:not(.botc-parchment) .botc-brass-card,
    html:not(.botc-parchment) #botcPhoneSheet,
    html:not(.botc-parchment) #botcDashboardGrid.botc-grid-locked .grid-stack-item-content {
      background:
        radial-gradient(circle at 7px 7px, #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) 7px, #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at 7px calc(100% - 7px), #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        linear-gradient(180deg, #211811 0%, #2f241b 7%, #33271d 50%, #261d15 93%, #1a130d 100%) !important;
      border: 2px solid #8a6634 !important;
      border-radius: 6px !important;
      box-shadow:
        0 12px 26px rgba(0, 0, 0, 0.65),
        inset 0 0 0 1px rgba(235, 198, 130, 0.2),
        inset 0 0 0 3px rgba(186, 142, 76, 0.14),
        inset 0 8px 12px -8px rgba(0, 0, 0, 0.62),
        inset 0 -8px 12px -8px rgba(0, 0, 0, 0.58) !important;
    }

    /* 4. Consistent GridStack padding so Lock/Unlock never shifts tile contents */
    #botcDashboardGrid .grid-stack-item-content {
      box-sizing: border-box !important;
      padding: 0.42rem 0.52rem !important;
    }
    .botc-census-hdr {
      font-size: 0.7rem !important;
      padding-left: 0.25rem !important;
      padding-right: 0.25rem !important;
    }

    /* 5. Readable cream disclaimer footer & top-level headings resting on the walnut wood desk */
    html.botc-parchment body footer,
    html.botc-parchment body footer p,
    html.botc-parchment body footer span,
    html.botc-parchment body footer a {
      color: #f3e6cc !important;
      text-shadow: 0 1px 2px rgba(24, 12, 4, 0.85);
    }
    html:not(.botc-parchment) body footer,
    html:not(.botc-parchment) body footer p,
    html:not(.botc-parchment) body footer span,
    html:not(.botc-parchment) body footer a {
      color: #c9b799 !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
    }

    /* 6. Crisp readable section cards on Manual / Guide / Characters / Character Detail / Script pages */
    html.botc-parchment main:not(.botc-brass-card) > section,
    html.botc-parchment main:not(.botc-brass-card) section.rounded-2xl,
    html.botc-parchment main:not(.botc-brass-card) > div.bg-stone-900,
    html.botc-parchment main:not(.botc-brass-card) section.space-y-3 {
      background:
        radial-gradient(circle at 7px 7px, #9c7236 0 2px, transparent 2.6px),
        radial-gradient(circle at calc(100% - 7px) 7px, #9c7236 0 2px, transparent 2.6px),
        radial-gradient(circle at 7px calc(100% - 7px), #9c7236 0 2px, transparent 2.6px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #9c7236 0 2px, transparent 2.6px),
        linear-gradient(180deg, rgba(228, 204, 160, 0.44) 0%, rgba(252, 242, 222, 0.3) 8%, rgba(250, 238, 214, 0.26) 50%, rgba(232, 208, 166, 0.36) 92%, rgba(210, 178, 130, 0.5) 100%),
        url('img/parchment_tile_tex.jpg?v=3') !important;
      background-size: auto, auto, auto, auto, auto, 420px 420px !important;
      border: 2px solid #755327 !important;
      border-radius: 6px !important;
      box-shadow: 0 8px 20px rgba(20, 10, 4, 0.4), inset 0 0 0 1px rgba(255, 250, 236, 0.46), inset 0 0 24px rgba(108, 68, 28, 0.24) !important;
    }
    /* Subtle textured vellum tint for Parchment scrolls, sub-cards, and night rows */
    html.botc-parchment .botc-census-box,
    html.botc-parchment .botc-exec-stat {
      background: linear-gradient(180deg, rgba(255, 248, 230, 0.62) 0%, rgba(236, 214, 174, 0.58) 100%) !important;
      border-color: rgba(132, 92, 42, 0.52) !important;
      box-shadow: 0 2px 5px rgba(48, 30, 12, 0.14), inset 0 0 12px rgba(120, 76, 30, 0.14) !important;
    }
    html.botc-parchment .botc-seat-card:not(.botc-seat-dead):not(.botc-seat-night):not(.botc-seat-block) {
      background-image:
        linear-gradient(180deg, rgba(216, 186, 136, 0.52) 0%, rgba(252, 244, 224, 0.4) 16%, rgba(255, 248, 232, 0.34) 50%, rgba(236, 214, 172, 0.44) 86%, rgba(208, 176, 124, 0.58) 100%),
        url('img/parchment_tile_tex.jpg?v=3') !important;
      background-size: auto, 260px 260px !important;
    }
    html:not(.botc-parchment) main:not(.botc-brass-card) > section,
    html:not(.botc-parchment) main:not(.botc-brass-card) section.rounded-2xl,
    html:not(.botc-parchment) main:not(.botc-brass-card) > div.bg-stone-900,
    html:not(.botc-parchment) main:not(.botc-brass-card) section.space-y-3 {
      background:
        radial-gradient(circle at 7px 7px, #cfa55a 0 2px, transparent 2.6px),
        radial-gradient(circle at calc(100% - 7px) 7px, #cfa55a 0 2px, transparent 2.6px),
        radial-gradient(circle at 7px calc(100% - 7px), #cfa55a 0 2px, transparent 2.6px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #cfa55a 0 2px, transparent 2.6px),
        linear-gradient(180deg, #211811 0%, #2f241b 6%, #33271d 50%, #261d15 94%, #1a130d 100%) !important;
      border: 2px solid #8a6634 !important;
      border-radius: 6px !important;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.62), inset 0 0 0 1px rgba(235, 198, 130, 0.16) !important;
    }

    /* 7. Hide dark-mode atmospheric glow backdrop on walnut desk */
    .glow-backdrop { opacity: 0.08 !important; }

    /* 8. Readable helper subtitle sitting directly on the walnut desk (script pages) */
    html.botc-parchment body > p,
    html.botc-parchment body > div.max-w-6xl > p,
    html.botc-parchment body > div.max-w-6xl > span {
      color: #f3e6cc !important;
      text-shadow: 0 1px 2px rgba(24, 12, 4, 0.85);
    }
    html:not(.botc-parchment) body > p,
    html:not(.botc-parchment) body > div.max-w-6xl > p,
    html:not(.botc-parchment) body > div.max-w-6xl > span {
      color: #d6c5a5 !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
    }

    /* 9. Embossed Parlor Character Cards on All 22 Script Pages */
    html.botc-parchment .botc-script-char-card {
      position: relative;
      background:
        radial-gradient(circle at 6px 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        linear-gradient(180deg, rgba(255, 250, 238, 0.94) 0%, rgba(244, 230, 200, 0.88) 100%) !important;
      border: 1.5px solid #8a6432 !important;
      border-left-width: 4.5px !important;
      border-radius: 0.65rem !important;
      box-shadow:
        0 4px 10px rgba(42, 24, 10, 0.18),
        inset 0 1px 0 rgba(255, 255, 255, 0.82),
        inset 0 -2px 0 rgba(124, 86, 36, 0.18) !important;
      transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease !important;
    }
    html.botc-parchment .botc-script-char-card:hover {
      transform: translateY(-2px);
      filter: brightness(1.03);
      box-shadow:
        0 7px 16px rgba(42, 24, 10, 0.26),
        inset 0 1px 0 rgba(255, 255, 255, 0.92),
        inset 0 0 0 1px rgba(212, 168, 92, 0.35) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="townsfolk"] {
      border-left-color: #1d4ed8 !important;
      border-color: #6b88b8 !important;
      background:
        radial-gradient(circle at 6px 6px, #6c7f9e 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #6c7f9e 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #6c7f9e 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #6c7f9e 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(244, 248, 255, 0.95) 0%, rgba(224, 234, 246, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="outsiders"] {
      border-left-color: #0e7490 !important;
      border-color: #5b93a3 !important;
      background:
        radial-gradient(circle at 6px 6px, #5b8794 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #5b8794 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #5b8794 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #5b8794 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(240, 250, 252, 0.95) 0%, rgba(214, 236, 242, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="minions"] {
      border-left-color: #b45309 !important;
      border-color: #a67e46 !important;
      background:
        radial-gradient(circle at 6px 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(255, 249, 234, 0.95) 0%, rgba(244, 224, 184, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="demons"] {
      border-left-color: #9f1239 !important;
      border-color: #a3646e !important;
      background:
        radial-gradient(circle at 6px 6px, #8c4a52 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #8c4a52 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #8c4a52 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #8c4a52 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(255, 244, 245, 0.95) 0%, rgba(242, 214, 216, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="travelers"] {
      border-left-color: #6d28d9 !important;
      border-color: #846ea8 !important;
      background:
        radial-gradient(circle at 6px 6px, #6e5a8f 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #6e5a8f 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #6e5a8f 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #6e5a8f 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(248, 244, 255, 0.95) 0%, rgba(228, 218, 244, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="fabled"] {
      border-left-color: #a16207 !important;
      border-color: #9e7c36 !important;
      background:
        radial-gradient(circle at 6px 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) 6px, #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at 6px calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        radial-gradient(circle at calc(100% - 6px) calc(100% - 6px), #8c6430 0 1.4px, transparent 1.85px),
        linear-gradient(135deg, rgba(255, 251, 232, 0.95) 0%, rgba(242, 224, 174, 0.9) 100%) !important;
    }
    html.botc-parchment .botc-script-char-card .botc-char-medallion {
      background: radial-gradient(circle at 35% 30%, #ffffff 0%, #f0e6d2 100%);
      border: 1.5px solid rgba(138, 100, 50, 0.52);
      box-shadow: 0 2px 5px rgba(42, 24, 10, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85);
      transition: transform 0.16s ease;
    }
    html.botc-parchment .botc-script-char-card[data-botc-team="townsfolk"] .botc-char-medallion { border-color: rgba(29, 78, 216, 0.45); background: radial-gradient(circle at 35% 30%, #ffffff 0%, #dbeafe 100%); }
    html.botc-parchment .botc-script-char-card[data-botc-team="outsiders"] .botc-char-medallion { border-color: rgba(14, 116, 144, 0.45); background: radial-gradient(circle at 35% 30%, #ffffff 0%, #cffafe 100%); }
    html.botc-parchment .botc-script-char-card[data-botc-team="minions"] .botc-char-medallion { border-color: rgba(180, 83, 9, 0.48); background: radial-gradient(circle at 35% 30%, #fffdf5 0%, #fef3c7 100%); }
    html.botc-parchment .botc-script-char-card[data-botc-team="demons"] .botc-char-medallion { border-color: rgba(159, 18, 57, 0.48); background: radial-gradient(circle at 35% 30%, #fff5f5 0%, #ffe4e6 100%); }
    html.botc-parchment .botc-script-char-card[data-botc-team="travelers"] .botc-char-medallion { border-color: rgba(109, 40, 217, 0.45); background: radial-gradient(circle at 35% 30%, #ffffff 0%, #ede9fe 100%); }
    html.botc-parchment .botc-script-char-card[data-botc-team="fabled"] .botc-char-medallion { border-color: rgba(161, 98, 7, 0.5); background: radial-gradient(circle at 35% 30%, #fffef5 0%, #fef08a 100%); }
    html.botc-parchment .botc-script-char-card:hover .botc-char-medallion { transform: scale(1.07); }
    html.botc-parchment .botc-script-char-card[data-botc-team="townsfolk"] .cinzel { color: #1e3a5f !important; }
    html.botc-parchment .botc-script-char-card[data-botc-team="outsiders"] .cinzel { color: #155e75 !important; }
    html.botc-parchment .botc-script-char-card[data-botc-team="minions"] .cinzel { color: #78350f !important; }
    html.botc-parchment .botc-script-char-card[data-botc-team="demons"] .cinzel { color: #881337 !important; }
    html.botc-parchment .botc-script-char-card[data-botc-team="travelers"] .cinzel { color: #4c1d95 !important; }
    html.botc-parchment .botc-script-char-card[data-botc-team="fabled"] .cinzel { color: #713f12 !important; }

    /* Dark Mode Matching Embossed Character Cards */
    html:not(.botc-parchment) .botc-script-char-card {
      border-left-width: 4.5px !important;
      border-radius: 0.65rem !important;
      box-shadow: 0 5px 12px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 224, 160, 0.16) !important;
      transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease !important;
    }
    html:not(.botc-parchment) .botc-script-char-card:hover { transform: translateY(-2px); }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="townsfolk"] { border-left-color: #3b82f6 !important; }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="outsiders"] { border-left-color: #06b6d4 !important; }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="minions"] { border-left-color: #f59e0b !important; }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="demons"] { border-left-color: #f43f5e !important; }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="travelers"] { border-left-color: #a855f7 !important; }
    html:not(.botc-parchment) .botc-script-char-card[data-botc-team="fabled"] { border-left-color: #eab308 !important; }
    html:not(.botc-parchment) .botc-script-char-card .botc-char-medallion {
      background: rgba(255, 255, 255, 0.08);
      border: 1.5px solid rgba(235, 198, 130, 0.3);
      transition: transform 0.16s ease;
    }
    html:not(.botc-parchment) .botc-script-char-card:hover .botc-char-medallion { transform: scale(1.07); }

    /* 10. Standardized Typography Scale across ALL dev pages (index.html = 17px baseline) */
    html {
      font-size: 17px !important;
    }
    body [class*="text-[9px]"],
    body [class*="text-[10px]"],
    body [class*="text-[11px]"] {
      font-size: 0.78rem !important;
      line-height: 1.35 !important;
    }
    body .text-xs {
      font-size: 0.88rem !important;
      line-height: 1.4 !important;
    }
    body .text-sm {
      font-size: 0.98rem !important;
      line-height: 1.45 !important;
    }
    /* Keep ultra-compact tabletop seat scrolls, census headers & narrow Phone sheet crisp without overflowing */
    #botcDashboardGrid .botc-seat-card [class*="text-[9px]"],
    #botcDashboardGrid .botc-seat-card [class*="text-[10px]"],
    #botcDashboardGrid .botc-seat-card [class*="text-[11px]"],
    #botcDashboardGrid .botc-census-hdr {
      font-size: 0.62rem !important;
      letter-spacing: 0.01em !important;
      padding-left: 0.15rem !important;
      padding-right: 0.15rem !important;
      line-height: 1.2 !important;
    }
    #botcPhoneSheet [class*="text-[9px]"],
    #botcPhoneSheet [class*="text-[10px]"],
    #botcPhoneSheet [class*="text-[11px]"] {
      font-size: 0.68rem !important;
      line-height: 1.25 !important;
    }
    #botcPhoneSheet .text-xs {
      font-size: 0.78rem !important;
      line-height: 1.3 !important;
    }
    #botcPhoneSheet .text-sm {
      font-size: 0.88rem !important;
      line-height: 1.35 !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
})();


/* Live Animated Clocktower Rug Hands (shared by Display, Grimoire & Phone) */
(function () {
  function injectClockStyles() {
    if (document.getElementById('botc-rug-clock-css')) return;
    const s = document.createElement('style');
    s.id = 'botc-rug-clock-css';
    s.textContent = `
      .botc-rug-clock-svg {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        pointer-events: none;
        z-index: 2;
        overflow: visible;
      }
      html.botc-parchment .botc-clock-hand {
        fill: #2c1b0e;
        stroke: #b08846;
        stroke-width: 1.2;
        filter: drop-shadow(0 1px 2px rgba(20, 10, 4, 0.45));
      }
      html.botc-parchment .botc-clock-pin-outer { fill: #8c6430; stroke: #2c1b0e; stroke-width: 1; }
      html.botc-parchment .botc-clock-pin-inner { fill: #f3d796; }

      html:not(.botc-parchment) .botc-clock-hand {
        fill: #e8c474;
        stroke: #1c1208;
        stroke-width: 1.1;
        filter: drop-shadow(0 0 4px rgba(245, 190, 90, 0.55)) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.85));
      }
      html:not(.botc-parchment) .botc-clock-pin-outer { fill: #c9a055; stroke: #1a1006; stroke-width: 1; }
      html:not(.botc-parchment) .botc-clock-pin-inner { fill: #fff3cf; }

      .botc-clock-hand-group {
        transform-origin: 100px 100px;
        transition: transform 0.65s cubic-bezier(0.35, 0.05, 0.25, 1);
      }
    `;
    (document.head || document.documentElement).appendChild(s);
  }

  window.botcUpdateRugClockHands = function (viewportEl, st) {
    if (!viewportEl || !st) return;
    injectClockStyles();

    let svg = viewportEl.querySelector('.botc-rug-clock-svg');
    if (!svg) {
      const ns = 'http://www.w3.org/2000/svg';
      svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'botc-rug-clock-svg');
      svg.setAttribute('viewBox', '0 0 200 200');
      svg.innerHTML =
        '<g class="botc-clock-hand-group botc-clock-hour-group">' +
          '<path class="botc-clock-hand" d="M100,112 L94.5,100 L97.2,52 L100,44 L102.8,52 L105.5,100 Z"/>' +
        '</g>' +
        '<g class="botc-clock-hand-group botc-clock-min-group">' +
          '<path class="botc-clock-hand" d="M100,116 L96.2,100 L98.3,30 L100,20 L101.7,30 L103.8,100 Z"/>' +
        '</g>' +
        '<circle class="botc-clock-pin-outer" cx="100" cy="100" r="6.2"/>' +
        '<circle class="botc-clock-pin-inner" cx="100" cy="100" r="2.6"/>';
      viewportEl.appendChild(svg);

      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => window.botcUpdateRugClockHands(viewportEl, window.__botcLastClockState || st));
        ro.observe(viewportEl);
      }
    }
    window.__botcLastClockState = st;

    // Match the 1:1 background-size: cover rug dial ring precisely
    const w = viewportEl.clientWidth || 0;
    const h = viewportEl.clientHeight || 0;
    const coverSize = Math.max(w, h);
    if (coverSize > 0) {
      const isParch = document.documentElement.classList.contains('botc-parchment');
      const dialRatio = isParch ? 0.255 : 0.225;
      const px = Math.round(coverSize * dialRatio);
      svg.style.width = px + 'px';
      svg.style.height = px + 'px';
    }

    // Exact hour schedule:
    //   Day   (0):  6:00 -> 16:00 (6 AM -> 4 PM)
    //   Dusk  (1): 16:00 -> 18:00 (4 PM -> 6 PM)
    //   Noms  (2): 18:00 -> 21:00 (6 PM -> 9 PM)
    //   Night (3 / First Night / !isDay): 21:00 (9:00, fixed since Night has no duration)
    const timer = st.timer || {};
    const stageIdx = (typeof timer.stageIndex === 'number') ? timer.stageIndex : 0;
    const durations = Array.isArray(timer.durations) ? timer.durations : [5, 4, 3];
    const isNight = (st.dayNumber === 0) || !st.isDay || (stageIdx === 3);

    let hour = 21; // 9:00
    if (!isNight) {
      const ranges = [
        [6, 16],   // Day: 6 -> 4
        [16, 18],  // Dusk: 4 -> 6
        [18, 21]   // Noms: 6 -> 9
      ];
      const [startH, endH] = ranges[stageIdx] || [6, 16];
      const totalSec = Math.max(1, (Number(durations[stageIdx]) || 5) * 60);
      const leftSec = (typeof timer.secondsLeft === 'number') ? timer.secondsLeft : totalSec;
      const progress = Math.max(0, Math.min(1, 1 - (leftSec / totalSec)));
      hour = startH + (endH - startH) * progress;
    }

    const hourDeg = ((hour % 12) * 30);
    const minDeg = (hour - Math.floor(hour)) * 360;

    const hourG = svg.querySelector('.botc-clock-hour-group');
    const minG = svg.querySelector('.botc-clock-min-group');
    if (hourG) hourG.style.transform = 'rotate(' + hourDeg.toFixed(2) + 'deg)';
    if (minG) minG.style.transform = 'rotate(' + minDeg.toFixed(2) + 'deg)';
  };
})();
/* Keep corner wax seal round and header height consistent across Dark & Parchment */
(function(){
  if (document.getElementById('botc-wax-seal-home-fix')) return;
  const s = document.createElement('style');
  s.id = 'botc-wax-seal-home-fix';
  s.textContent = `
    #portalHomeLink.botc-wax-seal {
      border-radius: 9999px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 !important;
      background: radial-gradient(circle at 32% 28%, #b91c1c 0%, #7f1d1d 55%, #450a0a 100%) !important;
      border: 1.5px solid rgba(254, 202, 202, 0.55) !important;
      color: #ffe4e6 !important;
      box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35), inset 0 1px 2px rgba(255, 255, 255, 0.28) !important;
    }
    html.botc-parchment body > header,
    html:not(.botc-parchment) body > header {
      padding: 0.45rem 0.75rem !important;
    }
    #themeToggleBtn {
      min-width: 6.4rem !important;
      justify-content: center !important;
    }
  `;
  (document.head || document.documentElement).appendChild(s);
})();

/* Unified Parlor Brass & Aged-Parchment Styling for ALL Modals (incl. Night Card #showCardModal) */
(function(){
  if (document.getElementById('botc-all-modals-parlor-css')) return;
  const s = document.createElement('style');
  s.id = 'botc-all-modals-parlor-css';
  s.textContent = `
    /* Full-screen Night Card backdrop matches the parlor desk in both themes */
    html.botc-parchment #showCardModal {
      background-color: #4f3722 !important;
      background-image:
        radial-gradient(ellipse at 50% 42%, rgba(255, 224, 170, 0.14) 0%, transparent 60%),
        radial-gradient(ellipse at 50% 100%, rgba(20, 10, 4, 0.55) 0%, transparent 65%),
        repeating-linear-gradient(0deg, rgba(24, 14, 6, 0.18) 0px, rgba(24, 14, 6, 0.18) 1.5px, transparent 1.5px, transparent 48px),
        linear-gradient(180deg, #5d422a 0%, #4b331e 55%, #3a2615 100%) !important;
    }
    html:not(.botc-parchment) #showCardModal {
      background-color: #120c08 !important;
      background-image:
        radial-gradient(circle at 18% 12%, rgba(245, 162, 66, 0.12) 0%, transparent 38%),
        radial-gradient(circle at 82% 14%, rgba(245, 162, 66, 0.1) 0%, transparent 36%),
        radial-gradient(ellipse at 50% 100%, rgba(0, 0, 0, 0.72) 0%, transparent 65%),
        linear-gradient(180deg, #211610 0%, #140d09 58%, #0b0705 100%) !important;
    }
    html.botc-parchment #showCardBannerText {
      color: #fde68a !important;
      text-shadow: 0 2px 6px rgba(24, 10, 2, 0.88), 0 0 18px rgba(180, 118, 28, 0.35);
    }

    /* Every modal card across Display, Grimoire, Phone & Night Card Controls */
    html.botc-parchment div.fixed.inset-0 > div.bg-stone-900.rounded-2xl,
    html.botc-parchment #showCardControls {
      background:
        radial-gradient(circle at 7px 7px, #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) 7px, #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at 7px calc(100% - 7px), #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #9c7236 0 2.2px, #593d18 2.6px, transparent 3.2px),
        linear-gradient(180deg, rgba(226, 200, 154, 0.48) 0%, rgba(252, 242, 222, 0.34) 10%, rgba(250, 238, 214, 0.28) 50%, rgba(232, 208, 166, 0.38) 90%, rgba(206, 174, 124, 0.56) 100%),
        url('img/parchment_tile_tex.jpg?v=3') !important;
      background-size: auto, auto, auto, auto, auto, 420px 420px !important;
      border: 2px solid #755327 !important;
      border-radius: 0.65rem !important;
      box-shadow:
        0 18px 42px rgba(16, 8, 2, 0.58),
        inset 0 0 0 1px rgba(255, 250, 236, 0.52),
        inset 0 0 28px rgba(108, 68, 28, 0.24) !important;
    }
    html:not(.botc-parchment) div.fixed.inset-0 > div.bg-stone-900.rounded-2xl,
    html:not(.botc-parchment) #showCardControls {
      background:
        radial-gradient(circle at 7px 7px, #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) 7px, #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at 7px calc(100% - 7px), #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        radial-gradient(circle at calc(100% - 7px) calc(100% - 7px), #cfa55a 0 2.2px, #6e4e20 2.6px, transparent 3.2px),
        linear-gradient(180deg, #241912 0%, #31251b 8%, #34281e 50%, #261d15 92%, #19120c 100%) !important;
      border: 2px solid #8a6634 !important;
      border-radius: 0.65rem !important;
      box-shadow:
        0 20px 46px rgba(0, 0, 0, 0.78),
        inset 0 0 0 1px rgba(235, 198, 130, 0.22),
        inset 0 0 0 3px rgba(186, 142, 76, 0.12) !important;
    }
  `;
  (document.head || document.documentElement).appendChild(s);
})();

/* Crisp warm-cream & antique-gold readability for ALL footer / bottom-nav text sitting on the walnut desk */
(function(){
  if (document.getElementById('botc-footer-contrast-fix')) return;
  const s = document.createElement('style');
  s.id = 'botc-footer-contrast-fix';
  s.textContent = `
    html.botc-parchment footer,
    html.botc-parchment footer p,
    html.botc-parchment footer span,
    html.botc-parchment footer div,
    html.botc-parchment #manualPartIndicator,
    html.botc-parchment #manualPartLabel,
    html.botc-parchment .botc-disclaimer,
    html.botc-parchment body > div.border-t span,
    html.botc-parchment body > div.border-t p,
    html.botc-parchment body > div.border-t div:not(.botc-brass-card),
    html.botc-parchment .border-t[class*="max-w-"] > span,
    html.botc-parchment .border-t[class*="max-w-"] > div > span,
    html.botc-parchment #manualBottomNav > span,
    html.botc-parchment #manualBottomNav > div {
      color: #f6ebd2 !important;
      text-shadow: 0 1px 2px rgba(18, 9, 2, 0.92) !important;
    }
    html.botc-parchment footer a,
    html.botc-parchment footer a span,
    html.botc-parchment .botc-disclaimer a {
      color: #fde68a !important;
      text-shadow: 0 1px 2px rgba(18, 9, 2, 0.92) !important;
    }
    html.botc-parchment footer a:hover {
      color: #ffffff !important;
    }
    /* Keep text INSIDE the main portal brass card dark on parchment */
    html.botc-parchment main.botc-brass-card footer,
    html.botc-parchment main.botc-brass-card footer span,
    html.botc-parchment main.botc-brass-card footer a {
      color: #5a4228 !important;
      text-shadow: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(s);
})();
/* High-contrast #botcFanDisclaimer on ALL pages in both Parchment & Dark modes */
(function(){
  if (document.getElementById('botc-disclaimer-bright-fix')) return;
  const s = document.createElement('style');
  s.id = 'botc-disclaimer-bright-fix';
  s.textContent = `
    html.botc-parchment body footer#botcFanDisclaimer {
      color: #f6ebd2 !important;
      opacity: 1 !important;
      text-shadow: 0 1px 3px rgba(16, 8, 2, 0.95) !important;
      border-top-color: rgba(212, 172, 102, 0.38) !important;
    }
    html:not(.botc-parchment) body footer#botcFanDisclaimer {
      color: #d6c5a5 !important;
      opacity: 1 !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9) !important;
    }
  `;
  (document.head || document.documentElement).appendChild(s);
})();