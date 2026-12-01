// Discrete-event model of the Part 3 production bug: completion events from
// Document Processing are load-balanced across Item Service pods; a faulty pod
// crashes now and then (CrashLoopBackOff) and fails part of the requests it
// receives while it is marked Ready. A lost event = an upload without an item.
// This is a teaching model, not the real system. Deterministic for a given seed.

const DEFAULTS = {
  hours: 72,
  uploadsPerMinute: 2,
  replicas: 2,
  faultyPods: 1,
  mtbfHours: 5,            // mean time between crashes of a faulty pod
  failWhileReadyPct: 60,   // share of requests a faulty pod fails while marked Ready
  processingSeconds: 3,    // time the Item Service needs to create the item
  endpointLagSeconds: 5,   // Service keeps routing to a crashed pod for this long
  retry: false,            // Document Processing retries once on another pod
  ackTimeoutSeconds: 30,
  readinessSeconds: 20,    // container start + readiness probe after each restart
  seed: 42,
};

const NAMES = ['mn7rt', 'pq3ws', 'k2v8d', 'x9hzt'];

export function withDefaults(params = {}) {
  return { ...DEFAULTS, ...params };
}

function rng(seed) {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const exp = (random, mean) => -Math.log(1 - random()) * mean;

/** Kubernetes restart back-off: 10 s, 20 s, 40 s … capped at 300 s; reset after 10 min of stable running. */
export function backoffSeconds(consecutive) {
  return Math.min(10 * 2 ** (consecutive - 1), 300);
}

export function simulate(input = {}) {
  const p = withDefaults(input);
  const random = rng(p.seed);
  const T = p.hours * 3600;
  const replicas = Math.max(1, Math.min(4, Math.round(p.replicas)));
  const faulty = Math.max(0, Math.min(replicas, Math.round(p.faultyPods)));

  // Pods: healthy first, faulty last (so with 2 replicas, pq3ws is the faulty one).
  const pods = Array.from({ length: replicas }, (_, i) => ({
    name: `item-service-6c4d9a-${NAMES[i]}`,
    faulty: i >= replicas - faulty,
    down: [],   // [crashAt, readyAgainAt]
    restarts: 0,
  }));

  for (const pod of pods.filter((x) => x.faulty)) {
    let t = 0;
    let consecutive = 0;
    while (true) {
      const uptime = exp(random, p.mtbfHours * 3600);
      if (uptime >= 600) consecutive = 0;
      const crashAt = t + uptime;
      if (crashAt >= T) break;
      consecutive += 1;
      const readyAt = crashAt + backoffSeconds(consecutive) + p.readinessSeconds;
      pod.down.push([crashAt, readyAt]);
      pod.restarts += 1;
      t = readyAt;
    }
  }

  const stateAt = (pod, t) => {
    for (const [c, r] of pod.down) {
      if (t < c) break;
      if (t < r) return t < c + p.endpointLagSeconds ? 'crashed-routed' : 'down';
    }
    return 'ready';
  };
  const crashesWithin = (pod, t, d) => pod.down.some(([c]) => c >= t && c < t + d);

  const attempt = (t, exclude) => {
    const routable = pods.filter((pod) => pod !== exclude && stateAt(pod, t) !== 'down');
    if (routable.length === 0) return { ok: false, pod: null, reason: 'no ready endpoint' };
    const pod = routable[Math.floor(random() * routable.length)];
    if (!pod.faulty) return { ok: true, pod };
    if (stateAt(pod, t) === 'crashed-routed') return { ok: false, pod, reason: 'connection refused (pod crashed)' };
    if (crashesWithin(pod, t, p.processingSeconds)) return { ok: false, pod, reason: 'pod crashed mid-request' };
    if (random() * 100 < p.failWhileReadyPct) return { ok: false, pod, reason: 'no acknowledgement (pod Ready but failing)' };
    return { ok: true, pod };
  };

  const hourly = Array.from({ length: Math.ceil(p.hours) }, () => ({ total: 0, failed: 0 }));
  const lostSamples = [];
  let total = 0;
  let failed = 0;
  let retried = 0;
  const lambda = p.uploadsPerMinute / 60;
  if (lambda > 0) {
    let t = exp(random, 1 / lambda);
    while (t < T) {
      total += 1;
      let result = attempt(t, null);
      if (!result.ok && p.retry) {
        retried += 1;
        result = attempt(t + p.ackTimeoutSeconds, result.pod);
      }
      const h = hourly[Math.min(hourly.length - 1, Math.floor(t / 3600))];
      h.total += 1;
      if (!result.ok) {
        failed += 1;
        h.failed += 1;
        if (lostSamples.length < 5) lostSamples.push({ t, pod: result.pod?.name ?? '—', reason: result.reason });
      }
      t += exp(random, 1 / lambda);
    }
  }

  // Status at the end of the simulated window, like `kubectl get pods` would show it.
  const podTable = pods.map((pod) => {
    const endState = stateAt(pod, T - 1);
    return {
      name: pod.name,
      faulty: pod.faulty,
      ready: endState === 'ready' ? '1/1' : '0/1',
      status: endState === 'ready' ? 'Running' : 'CrashLoopBackOff',
      restarts: pod.restarts,
      age: `${Math.max(1, Math.round(p.hours / 24))}d`,
      down: pod.down,
    };
  });

  return {
    params: p,
    total,
    failed,
    retried,
    failureRatePct: total ? (failed / total) * 100 : 0,
    restarts: pods.reduce((s, x) => s + x.restarts, 0),
    pods: podTable,
    hourly,
    lostSamples,
  };
}

/** Log lines in the format DevOps shared, for a lost request. */
export function sampleLogLines(sample, index, hoursOffsetDate = '2026-06-10') {
  const base = new Date(`${hoursOffsetDate}T00:00:00Z`).getTime() + Math.floor(sample.t) * 1000;
  const fmt = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
  const id = `sim${String(index + 1).padStart(3, '0')}`;
  return [
    `${fmt(base)} INFO [doc-processing] Received upload request id=${id}`,
    `${fmt(base + 1000)} INFO [doc-processing] Writing result to PostgreSQL — status: ok`,
    `${fmt(base + 1000)} INFO [doc-processing] Sending completion event to Item Service`,
    `${fmt(base + 31000)} WARN [doc-processing] No acknowledgement received from Item Service after 30s — request id=${id}`,
  ];
}
