import { StorageDriver } from './types.js';
import { localStorage } from './local.js';
import { s3Storage } from './s3.js';

export const storage: StorageDriver =
  process.env.STORAGE_DRIVER === 's3' ? s3Storage : localStorage;
