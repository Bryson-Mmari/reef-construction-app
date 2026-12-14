import sharp from 'sharp';
import { storage } from '../storage/index.js';

const streamToBuffer = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as any));
  return Buffer.concat(chunks);
};

// Returns null if the photo cannot be read, so one bad file never breaks the report
export const loadPhoto = async (
  key: string,
  maxWidth = 900
): Promise<Buffer | null> => {
  try {
    const { stream } = await storage.read(key);
    const raw = await streamToBuffer(stream);
    return await sharp(raw)
      .rotate() // applies the phone's orientation
      .resize({ width: maxWidth, withoutEnlargement: true })
      .jpeg({ quality: 72 })
      .toBuffer();
  } catch (err) {
    console.error('report photo failed:', key, err);
    return null;
  }
};

export const loadLogo = async (key: string | null): Promise<Buffer | null> => {
  if (!key) return null;
  try {
    const { stream } = await storage.read(key);
    const raw = await streamToBuffer(stream);
    return await sharp(raw)
      .resize({ height: 80, withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
};
