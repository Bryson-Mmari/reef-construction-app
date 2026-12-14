// Temporary stub until the cloud storage guide is applied. The rest of the
// app only imports `storage`, so this file is never touched directly.
import { StorageDriver } from './types.js';

const notReady = () => {
  throw new Error('Cloud storage is not configured yet');
};

export const s3Storage: StorageDriver = {
  save: notReady,
  read: notReady,
  exists: notReady,
  remove: notReady,
};
