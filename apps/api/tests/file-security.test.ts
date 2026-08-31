import { describe, expect, it } from 'vitest';
import { resolveInside, validateFile } from '../src/modules/attachments/file-security.js';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('attachment security', () => {
  it('blocks path traversal', () => {
    expect(() => resolveInside('C:/uploads', '../secret.txt')).toThrowError('Caminho');
  });

  it('checks content, extension, MIME and size', async () => {
    await expect(
      validateFile(onePixelPng, 'pixel.png', {
        maxSize: 1024,
        mimeTypes: new Set(['image/png']),
        extensions: new Set(['.png']),
      }),
    ).resolves.toMatchObject({ mime: 'image/png', extension: '.png' });
    await expect(
      validateFile(onePixelPng, 'pixel.php', {
        maxSize: 1024,
        mimeTypes: new Set(['image/png']),
        extensions: new Set(['.png']),
      }),
    ).rejects.toThrowError('Extensão');
    await expect(
      validateFile(onePixelPng, 'pixel.png', {
        maxSize: onePixelPng.length - 1,
        mimeTypes: new Set(['image/png']),
        extensions: new Set(['.png']),
      }),
    ).rejects.toThrowError('tamanho');
    await expect(
      validateFile(onePixelPng, 'pixel.jpg', {
        maxSize: 1024,
        mimeTypes: new Set(['image/png']),
        extensions: new Set(['.jpg']),
      }),
    ).rejects.toThrowError('corresponde');
    await expect(
      validateFile(onePixelPng, 'pixel.png', {
        maxSize: 1024,
        mimeTypes: new Set(['application/pdf']),
        extensions: new Set(['.png']),
      }),
    ).rejects.toThrowError('Tipo real');
  });
});
