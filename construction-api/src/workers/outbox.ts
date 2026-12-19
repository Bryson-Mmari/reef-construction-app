import { drain } from '../lib/outbox.js';
import { notify, NotifyInput } from '../notifications/notify.js';

const handlers = {
  NOTIFY: async (payload: any) => {
    await notify(payload as NotifyInput);
  },
};

export const drainOutboxOnce = (limit = 10) => drain(handlers, limit);

// Transitional in-process drainer. It is safe with several instances
// (SKIP LOCKED); it moves to its own worker when Redis/queue infrastructure
// exists.
let running = false;
let failures = 0;

const brief = (e: any) =>
  String(e?.message ?? e).split('\n')[0].slice(0, 200);

export const startOutbox = () => {
  const timer = setInterval(async () => {
    // A slow or unreachable database must not stack drains: the pool is
    // small and each drain waits up to 10 s for a connection.
    if (running) return;
    running = true;
    try {
      await drainOutboxOnce();
      failures = 0;
    } catch (e) {
      failures++;
      // Log the first few, then at most once every five minutes.
      if (failures <= 3 || failures % 60 === 0) {
        console.error('outbox drain failed:', brief(e));
      }
    } finally {
      running = false;
    }
  }, 5000);
  timer.unref();
  return timer;
};
