/* Pure game logic for 《五代十国·朱温》 — usable in browser and Node tests */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ZWEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STAT_KEYS = ['troops', 'supplies', 'favor', 'dread'];
  const ALL_KEYS = ['troops', 'supplies', 'favor', 'dread', 'alignment'];
  const LABELS = { troops: '兵势', supplies: '钱粮', favor: '圣眷', dread: '忌惮', alignment: '历史契合度' };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function statValue(ctx, key) {
    if (key === 'alignment') return typeof ctx.alignment === 'number' ? ctx.alignment : 50;
    return (ctx.stats && typeof ctx.stats[key] === 'number') ? ctx.stats[key] : 0;
  }

  function hasFlag(ctx, flag) {
    if (!ctx.flags) return false;
    if (ctx.flags instanceof Set) return ctx.flags.has(flag);
    if (Array.isArray(ctx.flags)) return ctx.flags.indexOf(flag) !== -1;
    return !!ctx.flags[flag];
  }

  function matchWhen(when, ctx) {
    if (!when) return true;
    if (Array.isArray(when.any)) return when.any.some((w) => matchWhen(w, ctx));
    if (Array.isArray(when.all)) return when.all.every((w) => matchWhen(w, ctx));
    if (typeof when.not === 'object' && when.not !== null) return !matchWhen(when.not, ctx);
    if (Array.isArray(when.flagsAll) && !when.flagsAll.every((f) => hasFlag(ctx, f))) return false;
    if (Array.isArray(when.flagsNone) && when.flagsNone.some((f) => hasFlag(ctx, f))) return false;
    if (Array.isArray(when.flagsAny) && !when.flagsAny.some((f) => hasFlag(ctx, f))) return false;
    for (const k of Object.keys(when)) {
      if (['any', 'all', 'not', 'flagsAll', 'flagsNone', 'flagsAny'].includes(k)) continue;
      const m = /^(.*)(Min|Max)$/.exec(k);
      if (m) {
        const val = statValue(ctx, m[1]);
        if (m[2] === 'Min' && !(val >= when[k])) return false;
        if (m[2] === 'Max' && !(val <= when[k])) return false;
        continue;
      }
      // exact stat / flag style conditions (not used by current data, kept for safety)
      if (ALL_KEYS.includes(k)) {
        if (statValue(ctx, k) !== when[k]) return false;
      } else if (k === 'flag') {
        if (!hasFlag(ctx, when[k])) return false;
      }
    }
    return true;
  }

  function createInitialState(meta) {
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = meta.initialStats[k];
    const alignment = (meta.hiddenInitial && meta.hiddenInitial.alignment) || 50;
    return {
      nodeId: meta.startNode,
      stats,
      alignment,
      flags: [],
      history: [],
      chapterSeen: {},
      started: true,
      earlyEnding: null,
      endingId: null,
      savedAt: Date.now(),
    };
  }

  function applyEffects(state, effects) {
    const deltas = {};
    if (!effects) return deltas;
    for (const k of ALL_KEYS) {
      if (typeof effects[k] !== 'number' || effects[k] === 0) continue;
      const before = statValue(state, k);
      const after = clamp(before + effects[k], 0, 100);
      if (k === 'alignment') state.alignment = after;
      else state.stats[k] = after;
      deltas[k] = after - before;
    }
    return deltas;
  }

  function addFlag(state, flag) {
    if (!flag) return;
    if (!Array.isArray(state.flags)) state.flags = [];
    if (!state.flags.includes(flag)) state.flags.push(flag);
  }

  function getOption(node, optionId) {
    return (node.options || []).find((o) => o.id === optionId) || null;
  }

  /** Apply a chosen option to state. Does not advance node. */
  function applyOption(state, node, optionId, opts) {
    const option = getOption(node, optionId);
    if (!option) throw new Error('Unknown option: ' + optionId);
    const deltas = applyEffects(state, option.effects);
    for (const f of option.flags || []) addFlag(state, f);
    const record = {
      nodeId: node.id,
      nodeTitle: node.title,
      act: node.act,
      year: node.year,
      place: node.place,
      optionId: option.id,
      label: option.label,
      tone: option.tone,
      performance: option.performance || '',
      consequence: option.consequence || '',
      historyNote: option.historyNote || '',
      chronicle: option.chronicle || '',
      misleading: !!option.misleading,
      misleadType: option.misleadType || '',
      hint: option.hint || '',
      reveal: option.reveal || '',
      effects: Object.assign({}, option.effects || {}),
      deltas,
      flags: (option.flags || []).slice(),
      next: option.next,
      timedOut: !!(opts && opts.timedOut),
      alignmentAfter: state.alignment,
      statsAfter: Object.assign({}, state.stats),
    };
    state.history.push(record);
    return record;
  }

  function bodyForNode(node, state) {
    if (Array.isArray(node.bodyVariants)) {
      for (const v of node.bodyVariants) {
        if (matchWhen(v.when, state)) return v.body;
      }
    }
    return node.body;
  }

  function resolveEnding(state, meta) {
    const rules = (meta.rules && meta.rules.endingResolver && meta.rules.endingResolver.rules) || [];
    const sorted = rules.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    for (const r of sorted) {
      if (matchWhen(r.when, state)) return r.ending;
    }
    return 'e1';
  }

  function endingReason(state) {
    // selectionOrder in art/ending_variants.json: dread first, then troops.
    if (statValue(state, 'dread') >= 85) return 'dread';
    if (statValue(state, 'troops') <= 0) return 'troops';
    return 'troops';
  }

  /** Evaluate checkpoints after finishing an act. Mutates state for supply penalties. */
  function applyCheckpoint(state, act, meta) {
    const result = { goto: null, reason: null, messages: [], effects: {} };
    const checkpoints = (meta.rules && meta.rules.checkpoints) || [];
    const cp = checkpoints.find((c) => c.afterAct === act);
    if (!cp) return result;
    for (const rule of cp.rules || []) {
      if (rule.when && matchWhen(rule.when, state)) {
        if (rule.goto) {
          result.goto = rule.goto;
          result.reason = endingReason(state);
          return result;
        }
        if (rule.effects) {
          const d = applyEffects(state, rule.effects);
          for (const k of Object.keys(d)) result.effects[k] = (result.effects[k] || 0) + d[k];
          if (rule.message) result.messages.push(rule.message);
        }
      }
    }
    return result;
  }

  function getAct(meta, actId) {
    return (meta.acts || []).find((a) => a.id === actId) || null;
  }

  /** Choose early-ending art variant for e8 at checkpoints. */
  function getEndingAsset(endingId, early, endingCards, endingVariants, assetPaths) {
    if (endingId === 'e8' && early && early.act) {
      const id = `END-e8-a${early.act}-${early.reason === 'dread' ? 'dread' : 'troops'}`;
      if (assetPaths && assetPaths[id]) return id;
    }
    return endingCards[endingId] || (`END-${endingId}`);
  }

  function keyChoices(state, endingId) {
    const flagMap = {
      e1: ['final_guard', 'final_crown', 'final_silent', 'emperor'],
      e2: ['final_guard', 'crown_youzhen', 'crown_youwen'],
      e3: ['release_li'],
      e4: ['kill_li'],
      e5: ['spare_qingliu'],
      e6: ['no_usurp', 'regent_only'],
      e7: ['spare_zhaozong'],
      e8: ['final_yougui', 'beg_life', 'kill_qingliu', 'kill_zhaozong'],
    };
    const wanted = flagMap[endingId] || [];
    const picked = [];
    for (let i = state.history.length - 1; i >= 0 && picked.length < 3; i--) {
      const h = state.history[i];
      if ((h.flags || []).some((f) => wanted.includes(f)) && !picked.some((p) => p.label === h.label)) {
        picked.unshift(h);
      }
    }
    if (picked.length < 3) {
      for (let i = state.history.length - 1; i >= 0 && picked.length < 3; i--) {
        const h = state.history[i];
        if (!picked.some((p) => p.nodeId === h.nodeId)) picked.unshift(h);
      }
    }
    return picked.map((h) => ({ nodeTitle: h.nodeTitle, label: h.label }));
  }

  function summarizeEffects(effects) {
    const out = [];
    for (const k of ALL_KEYS) {
      const v = effects && effects[k];
      if (!v) continue;
      out.push({ key: k, label: LABELS[k], value: v, sign: v > 0 ? '+' : '' });
    }
    return out;
  }

  /** Run a full simulated playthrough given choices (array of option indices by node or function). */
  function simulate(meta, chooseFn) {
    const state = createInitialState(meta);
    const nodes = {};
    for (const n of meta.__nodes || []) nodes[n.id] = n;
    let guard = 0;
    let node = nodes[state.nodeId];
    const log = [];
    while (node && node.type === 'event' && guard++ < 200) {
      const idx = chooseFn(node, state);
      let opt = node.options[Math.max(0, Math.min(node.options.length - 1, idx))];
      if (typeof idx === 'string') opt = node.options.find((o) => o.id === idx) || opt;
      const rec = applyOption(state, node, opt.id, {});
      log.push({ nodeId: node.id, optionId: opt.id });
      let nextId = opt.next;
      if (nextId === meta.resolveToken) {
        const eid = resolveEnding(state, meta);
        return { state, endingId: eid, log, early: null };
      }
      const nextNode = nodes[nextId];
      if (!nextNode) throw new Error('Missing next node ' + nextId);
      if (nextNode.type === 'event' && nextNode.act !== node.act) {
        const cp = applyCheckpoint(state, node.act, meta);
        if (cp.goto) return { state, endingId: cp.goto, log, early: { act: node.act, reason: cp.reason } };
      }
      state.nodeId = nextId;
      node = nextNode;
      if (node.type === 'ending') {
        return { state, endingId: node.id, log, early: null };
      }
    }
    return { state, endingId: state.endingId || 'e1', log, early: null };
  }

  return {
    STAT_KEYS, ALL_KEYS, LABELS, clamp,
    statValue, hasFlag, matchWhen, createInitialState, applyEffects, addFlag,
    getOption, applyOption, bodyForNode, resolveEnding, applyCheckpoint,
    getAct, getEndingAsset, keyChoices, summarizeEffects, simulate,
  };
});
