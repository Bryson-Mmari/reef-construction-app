import fs from 'fs';
import path from 'path';
import { StorageDriver } from './types.js';

const root = path.resolve(process.env.LOCAL_UPLOAD_DIR || './uploads');

// Stops any key from escaping the upload folder
const safePath = (key: string) => {
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error('Invalid file key');
  return full;
};

export const localStorage: StorageDriver = {
  async save(key, data) {
    const full = safePath(key);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, data);
  },
  async read(key) {
    const full = safePath(key);
    const stat = await fs.promises.stat(full);
    return { stream: fs.createReadStream(full), size: stat.size };
  },
  async exists(key) {
    try {
      await fs.promises.access(safePath(key));
      return true;
    } catch {
      return false;
    }
  },
  async remove(key) {
    await fs.promises.rm(safePath(key), { force: true });
  },
};
