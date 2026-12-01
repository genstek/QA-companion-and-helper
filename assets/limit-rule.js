// Reference model of the 50 MB total image size rule.
// JavaScript twin of test-data-factory/limit_rule.py; the Playwright tests
// check that both give the results stored in test-data-factory/cases.json.

export const LIMITS = { binary: 50 * 1024 * 1024, decimal: 50 * 1000 * 1000 };
export const POLICIES = ['stop', 'skip'];
// Working assumption A2 of the submission: decimal MB, stop at the first image that does not fit, inclusive.
export const ASSUMPTION = { unit: 'decimal', policy: 'stop', inclusive: true };

export function interpretationKey(unit, policy, inclusive) {
  return `${unit}-${policy}-${inclusive ? 'incl' : 'excl'}`;
}

export function allInterpretations() {
  const result = [];
  for (const unit of Object.keys(LIMITS)) {
    for (const policy of POLICIES) {
      for (const inclusive of [true, false]) result.push({ unit, policy, inclusive });
    }
  }
  return result;
}

/** One flag per image in document order: true = processed, false = dropped. */
export function select(sizes, limit, policy = 'stop', inclusive = true) {
  if (!POLICIES.includes(policy)) throw new Error(`unknown policy: ${policy}`);
  const processed = [];
  let total = 0;
  let stopped = false;
  for (const size of sizes) {
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('image sizes must be non-negative integers');
    const candidate = total + size;
    const fits = inclusive ? candidate <= limit : candidate < limit;
    if (fits && !stopped) {
      processed.push(true);
      total = candidate;
    } else {
      processed.push(false);
      if (policy === 'stop') stopped = true;
    }
  }
  return processed;
}

export function describeInterpretation({ unit, policy, inclusive }) {
  const u = unit === 'binary' ? 'binary MB (52,428,800)' : 'decimal MB (50,000,000)';
  const p = policy === 'stop' ? 'stop at first overflow' : 'skip and continue';
  return `${u}, ${p}, ${inclusive ? 'limit inclusive' : 'limit exclusive'}`;
}
