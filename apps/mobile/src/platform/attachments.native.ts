import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { apiClient } from '@/api/client';

export async function pickAttachment(type?: string): Promise<FormData | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
    ...(type ? { type } : {})
  });
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  if (!asset) return null;
  const form = new FormData();
  form.append('file', {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? 'application/octet-stream'
  } as unknown as Blob);
  return form;
}

export async function downloadAttachmentFile(path: string, originalName: string): Promise<void> {
  const safeName = originalName.replaceAll(/[^a-zA-Z0-9._-]/g, '_');
  const response = await apiClient.request<Response>(path, { raw: true });
  const file = new File(Paths.cache, `${Date.now().toString()}-${safeName || 'anexo'}`);
  file.create({ overwrite: true, intermediates: true });
  file.write(new Uint8Array(await response.arrayBuffer()));
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Nenhum aplicativo disponível para abrir este anexo.');
  }
  await Sharing.shareAsync(file.uri, { dialogTitle: `Abrir ${originalName}` });
}
