import { selectedLook } from '../present/looks';
import { humanStem, isHuman } from '../present/squad';

// Browser-only links for the model workbench. The game bundle never imports
// raw references or interchange models, and has no file/download controls.
const references = import.meta.glob<string>(['../../TennisV8/art/*.png', '../../TennisV8/art/design/*.png'], {
  eager: true,
  query: '?url',
  import: 'default',
});
const models = import.meta.glob<string>('../../TennisV8/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
});

function openFile(url: string, name?: string) {
  // Browsers block top-level navigation to data: images in a standalone build.
  let href = url;
  if (url.startsWith('data:')) {
    const [meta, encoded] = url.split(',', 2);
    const raw = atob(encoded);
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    href = URL.createObjectURL(new Blob([bytes], { type: meta.slice(5).split(';')[0] }));
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.rel = 'noopener';
  if (name) anchor.download = name;
  else anchor.target = '_blank';
  anchor.click();
}

function lookPath(id: number, stem: string) {
  return isHuman(selectedLook(id)) ? humanStem(id) : stem;
}

export function openReference(id: number, design = false) {
  const path = isHuman(selectedLook(id))
    ? humanStem(id) + (design ? '' : 'Model')
    : (design ? 'design/' : '') + id;
  openFile(references['../../TennisV8/art/' + path + '.png']);
}

export function downloadModel(id: number, name: string) {
  const path = lookPath(id, name) + '.glb';
  openFile(models['../../TennisV8/models/' + path], path);
}

export function enterGame() {
  location.assign(import.meta.env.DEV ? './index.html' : '../dist/index.html');
}
