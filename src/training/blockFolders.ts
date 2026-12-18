import { fold } from '../catalog/foods';
import type { BlockFolder, Training } from './model';

export const otherMembers = (data: Training, except?: string) =>
  (data.blockFolders ?? []).filter((f) => f.id !== except).flatMap((f) => f.blockIds);

export function folderError(data: Training, folder: BlockFolder) {
  const name = folder.name.trim();
  if (!name || name.length > 50) return 'Upiši naziv foldera do 50 znakova.';
  if (data.blockFolders?.some((f) => f.id !== folder.id && fold(f.name) === fold(name)))
    return 'Folder sa tim nazivom već postoji.';
  const locked = new Set(otherMembers(data, folder.id));
  if (folder.blockIds.some((id) => locked.has(id))) return 'Jedan od blokova je već u drugom folderu.';
  if (folder.blockIds.some((id) => !data.blocks.some((b) => b.id === id)))
    return 'Lista blokova se promenila. Ponovo otvori folder.';
}

export function saveFolder(data: Training, folder: BlockFolder): Partial<Training> | undefined {
  if (folderError(data, folder)) return;
  const folders = data.blockFolders ?? [];
  const next = { ...folder, name: folder.name.trim(), blockIds: [...new Set(folder.blockIds)] };
  return {
    blockFolders: folders.some((f) => f.id === next.id)
      ? folders.map((f) => (f.id === next.id ? next : f))
      : [...folders, next],
  };
}

export function removeFolder(data: Training, id: string): Partial<Training> {
  return { blockFolders: data.blockFolders?.filter((f) => f.id !== id) };
}
