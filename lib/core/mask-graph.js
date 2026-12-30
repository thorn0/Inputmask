import { analyseMask } from "./mask-lexer";
import MaskToken from "./masktoken";

// Compare sibling codes without punctuation. "4 2" competes with "45".
function markChoices(arms, join) {
  const root = new Map(),
    layout = new Map(),
    chains = [];
  for (const arm of arms) {
    let trie = root,
      literal = layout;
    const chain = [];
    for (let n = arm; n !== join && n.match; n = n.next) {
      chain.push(n);
      if (!literal.has(n.match.nativeDef))
        literal.set(n.match.nativeDef, new Map());
      if (!n.match.static) literal.slot = true;
      if (n.separator) n.layout = literal;
      literal = literal.get(n.match.nativeDef);
      if (n.separator) continue;
      const key = n.code ? n.match.def : "";
      if (!trie.has(key)) trie.set(key, new Map());
      else trie.get(key).shared = true;
      if (n.code) n.peers = trie;
      trie = trie.get(key);
    }
    chains.push(chain);
  }
  for (const chain of chains) {
    let prev;
    for (const n of chain) {
      if (n.layout) {
        n.stop = !!n.layout.slot;
        n.layout = undefined;
      }
      if (n.code) {
        n.boundary = n.peers.has("");
        n.specific = n.boundary && !n.peers.get(n.match.def).shared;
        n.choice = n.peers.size > (n.boundary ? 2 : 1);
        n.peers = undefined;
        n.evidence =
          n.choice || !!prev?.evidence || (n.boundary && !!prev?.code);
        n.start = !prev?.code || n.choice || n.boundary;
      }
      prev = n;
    }
    let more = false,
      competing = false;
    for (let i = chain.length - 1; i >= 0; i--) {
      const n = chain[i];
      n.freeTail = n.evidence && !more;
      competing = n.code && (n.evidence || competing);
      n.weight = competing;
      more = n.code && (n.choice || more);
    }
  }
}

function compile(tree, opts) {
  const graph = [{ id: 0, context: false }];
  function add(node) {
    node.id = graph.length;
    // A later function may distinguish two prefixes with identical lengths.
    node.context = node.arms
      ? node.arms.some((n) => n.context)
      : node.next.context ||
        (!node.match.static && !(node.match.fn instanceof RegExp));
    graph.push(node);
    return node;
  }
  function emit(token, next, branch = false) {
    if (!token.matches) {
      const code = token.static && /[\p{L}\p{N}]/u.test(token.def);
      const separator = token.static && !code;
      return add({ match: token, code, separator, next, start: true, branch });
    }
    if (token.isAlternator) {
      const arms = token.matches.map((child) => emit(child, next, true));
      markChoices(arms, next);
      return add({ arms });
    }
    const join = next;
    for (let j = token.matches.length - 1; j >= 0; j--) {
      const child = token.matches[j];
      if (child.isQuantifier) {
        const part = token.matches[--j],
          { min, max } = child.quantifier;
        const after = next;
        for (let i = max; i > 0; i--) {
          next = emit(part, next, true);
          if (i > min) next = optional(next, after);
        }
      } else next = emit(child, next, branch || token.isOptional);
    }
    return token.isOptional ? optional(next, join) : next;
  }
  function optional(take, skip) {
    return add({ take, skip, arms: opts.greedy ? [take, skip] : [skip, take] });
  }
  emit(tree, graph[0]);
  return graph;
}

export function compileMask(im) {
  const opts = im.opts;
  if (
    opts.numericInput ||
    opts.isRTL ||
    (opts.repeat && !Number.isInteger(opts.repeat)) ||
    opts.regex ||
    opts.tabThrough ||
    !opts.shiftPositions ||
    opts.onBeforeWrite
  )
    return;
  if (typeof opts.mask === "function") opts.mask = opts.mask(opts);
  // Static equivalence is used by the old position merger. Graph edges
  // already keep their own literal, even when they share a successor.
  const lexer = opts.staticDefinitionSymbol
    ? { ...opts, staticDefinitionSymbol: undefined }
    : opts;
  const { mask } = opts;
  let tree;
  if (Array.isArray(mask) && mask.length > 1) {
    // A trailing parenthesis must not bind to the next list entry.
    tree = new MaskToken(false, false, false, true);
    for (const item of mask) {
      const text = item.mask ?? item;
      if (typeof text !== "string") return;
      tree.matches.push(analyseMask(text, false, lexer)[0] ?? new MaskToken());
    }
  } else if (typeof mask === "string" && mask.includes(opts.alternatormarker)) {
    tree = analyseMask(mask, false, lexer)[0];
  } else return;
  let alternatives = false;
  function size(t) {
    if (!t.matches)
      return t.displayChar || t.defOptionality || t.generated ? Infinity : 1;
    if (t.isAlternator) alternatives = true;
    let count = 1;
    for (let i = 0; i < t.matches.length; i++) {
      const child = t.matches[i],
        q = t.matches[i + 1];
      if (q?.isQuantifier) {
        const { max, jit } = q.quantifier;
        if (!Number.isInteger(max) || jit !== undefined) return Infinity;
        count += (size(child) + 1) * max;
        i++;
      } else count += size(child);
    }
    return count;
  }
  if (!tree || size(tree) * (opts.repeat || 1) > 20000 || !alternatives) return;
  if (opts.repeat > 1) {
    const repeated = new MaskToken();
    repeated.matches = Array(opts.repeat).fill(tree);
    tree = repeated;
  }
  const graph = compile(tree, opts);
  // Bound distinct prefix histories before calling a context-sensitive test.
  const paths = [];
  let cost = 0;
  for (let i = graph.length - 1; i > 0; i--) {
    const node = graph[i];
    if (!node.context) continue;
    const count = paths[i] || 1;
    cost += count;
    if (cost > 4096) return;
    for (const next of node.arms ?? [node.next]) {
      paths[next.id] =
        (paths[next.id] || 0) + count * (node.match?.static ? 2 : 1);
    }
  }
  graph.tree = tree;
  return graph;
}
