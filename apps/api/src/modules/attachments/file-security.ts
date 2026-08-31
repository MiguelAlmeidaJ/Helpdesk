import { extname, resolve, sep } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { AppError } from '../../shared/errors/app-error.js';

export function resolveInside(root: string, relativeName: string): string {
  const normalizedRoot = resolve(root);
  const target = resolve(normalizedRoot, relativeName);
  if (target !== normalizedRoot && !target.startsWith(`${normalizedRoot}${sep}`)) {
    throw new AppError('FORBIDDEN', 403, 'Caminho de arquivo inválido.');
  }
  return target;
}

export async function validateFile(
  buffer: Buffer,
  originalName: string,
  config: { maxSize: number; mimeTypes: Set<string>; extensions: Set<string> },
): Promise<{ mime: string; extension: string }> {
  if (buffer.length > config.maxSize) {
    throw new AppError('FILE_TOO_LARGE', 413, 'Arquivo excede o tamanho permitido.');
  }
  const extension = extname(originalName).toLowerCase();
  if (!config.extensions.has(extension)) {
    throw new AppError('FILE_TYPE_NOT_ALLOWED', 415, 'Extensão de arquivo não permitida.');
  }
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !config.mimeTypes.has(detected.mime)) {
    throw new AppError('FILE_TYPE_NOT_ALLOWED', 415, 'Tipo real do arquivo não permitido.');
  }
  const compatible =
    extension === `.${detected.ext}` || (extension === '.jpeg' && detected.ext === 'jpg');
  if (!compatible) {
    throw new AppError('FILE_TYPE_NOT_ALLOWED', 415, 'Extensão não corresponde ao conteúdo.');
  }
  return { mime: detected.mime, extension: `.${detected.ext}` };
}
