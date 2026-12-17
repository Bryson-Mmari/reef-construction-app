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
export const startOutbox = () => {
  const timer = setInterval(() => {
    drainOutboxOnce().catch((e) => console.error('outbox drain failed:', e));
  }, 5000);
  timer.unref();
  return timer;
};
