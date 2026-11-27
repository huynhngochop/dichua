import { h, hasWebGL, loader } from '../ui/dom';

/** Khung chứa canvas 3D + lớp phủ HUD + màn chờ. three.js chỉ tải khi gọi hàm này. */
export async function createStage(el: HTMLElement, loadingText: string) {
  const stage = h('div', { class: 'stage' });
  const hud = h('div', { class: 'hud' });
  const wait = loader(loadingText);
  stage.append(wait);
  el.append(stage, hud);
  if (!hasWebGL()) {
    wait.replaceChildren(h('p', null, 'Trình duyệt của bạn chưa hỗ trợ WebGL nên không hiển thị được cảnh 3D. Hãy thử Chrome, Edge, Safari hoặc Firefox bản mới.'));
    return null;
  }
  const { Engine } = await import('../three/engine');
  const engine = new Engine(stage);
  return {
    stage,
    hud,
    engine,
    ready: () => {
      wait.classList.add('loader--done');
      setTimeout(() => wait.remove(), 700);
    },
  };
}

/** Nhường 1 khung hình để màn chờ kịp vẽ trước khi dựng cảnh nặng. */
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
