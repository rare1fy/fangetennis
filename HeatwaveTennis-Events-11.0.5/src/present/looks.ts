import { humanLook } from './squad';
interface Storage {
  readStore(key: string): string | null;
  writeStore(key: string, value: string): void;
}
// Preserve old save data for other versions. All game surfaces use the same human.
export function choices(id: number) {
  return [humanLook(id)];
}
export function selectedLook(id: number) {
  return humanLook(id);
}
export function lookName(_look: number) {
  return 'Q版人形';
}
export function loadLooks(_storage: Storage) {}
export function setLook(_storage: Storage, _id: number, _look: number) {
  return false;
}
export function lookTile(id: number, art: Record<string, CanvasImageSource>, head = false) {
  if (head && art.vinylHeads) return {image:art.vinylHeads,x:id*320,y:0,size:320};
  const image = art.looks;
  const scale = ((image as HTMLImageElement)?.width || 2304) / 2304;
  const tile = (x: number, y: number) => ({
    image,
    x: x * scale,
    y: y * scale,
    size: (head ? 384 : 768) * scale,
  });
  return head ? tile(id * 384, 1536) : tile((id % 3) * 768, Math.floor(id / 3) * 768);
}
