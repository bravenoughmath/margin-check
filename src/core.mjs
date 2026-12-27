// SPDX-License-Identifier: Apache-2.0
// One non-negative integer table, with exact published row and column sums.
// p = a protected position; x = a secondary mask; . = a printed count.
export const MAX_SIDE = 12;
export const MAX_COUNT = 100000000;

function requireCheck(ok, code) {
  if (!ok) throw new Error(code);
}
const validCount = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_COUNT;
function checkLabels(xs, reserved) {
  requireCheck(Array.isArray(xs) && xs.length >= 2 && xs.length <= MAX_SIDE, 'shape');
  const seen = new Set([reserved, '合计', '总计']);
  for (const s of xs) {
    requireCheck(typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 48, 'label');
    const key = s.normalize('NFKC').trim().toLowerCase();
    requireCheck(key.length > 0 && !/^[=+@'"\-]/u.test(key) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(key), 'label');
    requireCheck(!seen.has(key), 'duplicate');
    seen.add(key);
  }
}
export function validate(t) {
  requireCheck(t && typeof t === 'object', 'shape');
  checkLabels(t.rows, 'total');
  checkLabels(t.cols, 'total');
  const h = t.rows.length, w = t.cols.length;
  requireCheck(Array.isArray(t.values) && Array.isArray(t.mask) && t.values.length === h && t.mask.length === h, 'shape');
  for (let i = 0; i < h; ++i) {
    requireCheck(Array.isArray(t.values[i]) && t.values[i].length === w, 'shape');
    requireCheck(typeof t.mask[i] === 'string' && t.mask[i].length === w && !/[^px.]/.test(t.mask[i]), 'mask');
    for (const v of t.values[i]) requireCheck(validCount(v), 'number');
  }
  return t;
}
function checkK(k) { requireCheck(Number.isInteger(k) && k >= 2 && k <= 50, 'threshold'); }
function checkPos(t, r, c) {
  requireCheck(Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < t.rows.length && c >= 0 && c < t.cols.length, 'position');
}
const sumLine = xs => xs.reduce((s,x) => s + x, 0);
export function totals(t) {
  validate(t);
  const rows = t.values.map(sumLine);
  const cols = t.cols.map((_,j) => sumLine(t.values.map(v => v[j])));
  return {rows, cols, total: sumLine(rows)};
}
function slots(t, state) {
  const out = [];
  for (let i = 0; i < t.rows.length; ++i)
    for (let j = 0; j < t.cols.length; ++j)
      if (t.mask[i][j] === state) out.push([i,j]);
  return out;
}
export function mark(t, positions, kind) {
  validate(t);
  requireCheck(['p','x','.'].includes(kind), 'mask');
  const mask = t.mask.map(s => [...s]);
  for (const [r,c] of positions) {
    checkPos(t,r,c);
    mask[r][c] = kind;
  }
  return {...t, mask:mask.map(a=>a.join(''))};
}

// Augment on shortest residual paths. The extra source arc enforces the
// target's own capacity, including the zero-count case. Reverse arcs in
// opposite directions encode one signed change, not two independent cells.
function endpoint(t,r,c,up,total) {
  const h = t.rows.length, w = t.cols.length;
  const src = h+w, n = src+1, start = up ? h+c : r, dest = up ? r : h+c;
  const orig = t.values[r][c];
  const cap = Array.from({length:n},()=>Array(n).fill(0));
  cap[src][start] = up ? total-orig : orig;
  for (let i=0;i<h;++i) for (let j=0;j<w;++j) {
    if (t.mask[i][j] === '.' || (i === r && j === c)) continue;
    cap[i][h+j] = total - t.values[i][j];
    cap[h+j][i] = t.values[i][j];
  }
  const residual = cap.map(a=>a.slice());
  const parent = Array(n);
  let flow = 0;
  while (true) {
    parent.fill(-1);
    parent[src]=src;
    const queue = [src];
    for (let i=0;i<queue.length && parent[dest]<0;++i) {
      const v=queue[i];
      for (let z=0;z<n;++z) if (parent[z]<0 && residual[v][z]>0) {
        parent[z]=v;
        queue.push(z);
      }
    }
    if (parent[dest]<0) break;
    let step = Infinity;
    for (let z=dest;z!==src;z=parent[z]) step=Math.min(step,residual[parent[z]][z]);
    for (let z=dest;z!==src;z=parent[z]) {
      residual[parent[z]][z]-=step;
      residual[z][parent[z]]+=step;
    }
    flow+=step;
  }
  const witness=t.values.map((row,i)=>row.map((v,j)=>v+cap[i][h+j]-residual[i][h+j]));
  witness[r][c] = orig + (up ? flow : -flow);
  const side=[];
  for (let i=0;i<n;++i) if (parent[i]>=0) side.push(i);
  return {value:witness[r][c], witness, side};
}
function boundsUnchecked(t,r,c,total) {
  const low=endpoint(t,r,c,false,total);
  const high=endpoint(t,r,c,true,total);
  return {r,c,low,high,possibilities:high.value-low.value+1};
}
export function bounds(t,r,c) {
  const {total}=totals(t);
  checkPos(t,r,c);
  requireCheck(t.mask[r][c]!=='.','not-masked');
  return boundsUnchecked(t,r,c,total);
}

// Independent certificate check: compare the two whole tables and sum
// the crossing capacities directly. No path search or residual state.
export function checkEndpoint(t,r,c,up,claim) {
  const {total,rows,cols}=totals(t);
  checkPos(t,r,c);
  requireCheck(t.mask[r][c]!=='.' && typeof up==='boolean', 'certificate');
  const h=t.rows.length, w=t.cols.length, source=h+w;
  const inside=new Set(claim.side);
  requireCheck(Array.isArray(claim.side) && inside.size===claim.side.length &&
    [...inside].every(z=>Number.isInteger(z) && z>=0 && z<=source) &&
    inside.has(source) && !inside.has(up?r:h+c),'cut');
  const a=claim.witness;
  requireCheck(Array.isArray(a) && a.length===h,'witness');
  let cut=inside.has(up?h+c:r)?0:(up?total-t.values[r][c]:t.values[r][c]);
  const newCols=Array(w).fill(0);
  for (let i=0;i<h;++i) {
    requireCheck(Array.isArray(a[i]) && a[i].length===w,'witness');
    let s=0;
    for (let j=0;j<w;++j) {
      const v=a[i][j], orig=t.values[i][j];
      requireCheck(Number.isSafeInteger(v) && v>=0 && v<=total,'witness');
      s+=v; newCols[j]+=v;
      if (t.mask[i][j]==='.') requireCheck(v===orig,'visible');
      else if (i!==r || j!==c) {
        if (inside.has(i) && !inside.has(h+j)) cut+=total-orig;
        if (!inside.has(i) && inside.has(h+j)) cut+=orig;
      }
    }
    requireCheck(s===rows[i],'row');
  }
  requireCheck(newCols.every((x,j)=>x===cols[j]),'column');
  requireCheck(claim.value===a[r][c] && (up?claim.value-t.values[r][c]:t.values[r][c]-claim.value)===cut, 'bound');
  return true;
}
export function checkResult(t,b) {
  checkEndpoint(t,b.r,b.c,false,b.low);
  checkEndpoint(t,b.r,b.c,true,b.high);
  requireCheck(b.possibilities===b.high.value-b.low.value+1,'count');
  return true;
}

export function audit(t,k=3) {
  checkK(k);
  const sums=totals(t);
  const results=slots(t,'p').map(([r,c])=>boundsUnchecked(t,r,c,sums.total));
  for (const b of results) checkResult(t,b);
  const failures=results.filter(b=>b.possibilities<k);
  const outcome=results.length===0?'unmarked':failures.some(b=>b.possibilities===1)?'exact':failures.length?'narrow':'varies';
  return {sums,k,results,failures,outcome};
}

// Uniform breadth first search over zero, one, then two extra masks.
// Row-major order breaks ties without looking at labels or hidden magnitudes.
// The budget counts individual target checks; exhaustion is never a negative proof.
export function suggest(t,k=3,{budget=4000,maxAdded=2}={}) {
  requireCheck(Number.isInteger(maxAdded) && maxAdded>=0 && maxAdded<=2 &&
    Number.isSafeInteger(budget) && budget>=0,'budget');
  const report=audit(t,k);
  const candidates=slots(t,'.');
  const f=report.failures;
  if (!report.results.length) return {status:'unmarked',tested:0,checks:0};
  if (!f.length) return {status:'already',added:[],tested:0,checks:0};
  const total=report.sums.total;
  // Even a completely hidden body cannot exceed these one-cell limits.
  for (const {r,c} of f) {
    const row=report.sums.rows[r], col=report.sums.cols[c];
    if (Math.min(row,col)-Math.max(0,row+col-total)+1<k)
      return {status:'margins',at:[r,c],tested:0,checks:0};
  }
  let tested=0, checks=0;
  function tryMask(added) {
    const changed=mark(t,added,'x');
    for (const {r,c} of f) {
      if (checks>=budget) return {status:'limit',tested,checks};
      ++checks;
      if (boundsUnchecked(changed,r,c,total).possibilities<k) {++tested; return null;}
    }
    ++tested;
    // A wider mask cannot lose an old feasible table. Still verify every target.
    const after=audit(changed,k);
    requireCheck(after.outcome==='varies','repair');
    return {status:'found',added,after,tested,checks};
  }
  if (maxAdded>=1) for (const p of candidates) {
    const answer=tryMask([p]); if (answer) return answer;
  }
  if (maxAdded>=2) for (let i=0;i<candidates.length;++i) for (let j=i+1;j<candidates.length;++j) {
    const answer=tryMask([candidates[i],candidates[j]]); if (answer) return answer;
  }
  return {status:'none',tested,checks,maxAdded};
}
