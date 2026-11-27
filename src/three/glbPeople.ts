import * as THREE from 'three';
import type { Pose } from '../sim/agents';
import type { Avatar } from '../sim/avatar';
import type { PeopleView } from './people';

/**
 * Chỗ cắm model người thật (.glb, ví dụ Ready Player Me / Mixamo).
 * Cấu hình trong .env:
 *   VITE_AVATAR_MALE_GLB=/models/male.glb
 *   VITE_AVATAR_FEMALE_GLB=/models/female.glb
 * Model nên có các animation tên: idle, walk, bow, kneel, sit (thiếu thì dùng idle),
 * nén bằng gltf-transform (meshopt/draco) và ≤ 2 MB mỗi file.
 * GLTFLoader chỉ được tải khi có cấu hình ⇒ bản mặc định không tốn thêm byte nào.
 */
export const GLB_URLS = {
  male: import.meta.env.VITE_AVATAR_MALE_GLB as string | undefined,
  female: import.meta.env.VITE_AVATAR_FEMALE_GLB as string | undefined,
};
export const hasGlb = () => !!(GLB_URLS.male && GLB_URLS.female);

interface Template {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  /** Chiều cao gốc của model (m) để chuẩn hoá. */
  height: number;
}

interface Inst {
  obj: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<Pose, THREE.AnimationAction>>;
  current?: THREE.AnimationAction;
  look: Avatar;
}

export async function createGlbPeople(scene: THREE.Scene, shadows: boolean): Promise<PeopleView> {
  const [{ GLTFLoader }, { clone }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/utils/SkeletonUtils.js'),
  ]);
  const loader = new GLTFLoader();
  const load = async (url: string): Promise<Template> => {
    const g = await loader.loadAsync(url);
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = shadows;
        m.receiveShadow = true;
        m.frustumCulled = false;
      }
    });
    const box = new THREE.Box3().setFromObject(g.scene);
    return { scene: g.scene, clips: g.animations, height: Math.max(0.5, box.max.y - box.min.y) };
  };
  const [male, female] = await Promise.all([load(GLB_URLS.male!), load(GLB_URLS.female!)]);
  const insts = new Map<string, Inst>();
  const clock = new THREE.Clock();

  const make = (id: string, a: Avatar): Inst => {
    const tpl = a.gender === 'female' ? female : male;
    const obj = clone(tpl.scene);
    obj.scale.setScalar(a.height / tpl.height);
    obj.userData.dynamic = true;
    scene.add(obj);
    const mixer = new THREE.AnimationMixer(obj);
    const actions: Inst['actions'] = {};
    for (const p of ['idle', 'walk', 'bow', 'kneel', 'sit', 'offer'] as Pose[]) {
      const clip = THREE.AnimationClip.findByName(tpl.clips, p) ?? (p === 'offer' ? THREE.AnimationClip.findByName(tpl.clips, 'bow') : undefined);
      if (clip) actions[p] = mixer.clipAction(clip);
    }
    const inst: Inst = { obj, mixer, actions, look: a };
    insts.set(id, inst);
    return inst;
  };

  const remove = (id: string) => {
    const i = insts.get(id);
    if (!i) return;
    i.mixer.stopAllAction();
    scene.remove(i.obj);
    insts.delete(id);
  };
  return {
    setLook(id, a) {
      const old = insts.get(id);
      if (old && old.look.gender === a.gender) {
        old.look = a;
        return;
      }
      if (old) remove(id);
      make(id, a);
    },
    remove,
    update(agents) {
      const dt = Math.min(clock.getDelta(), 0.1);
      for (const a of agents) {
        const i = insts.get(a.id);
        if (!i) continue;
        i.obj.position.set(a.x, a.y, a.z);
        i.obj.rotation.y = a.yaw;
        const next = i.actions[a.pose] ?? i.actions.idle;
        if (next && next !== i.current) {
          next.reset().fadeIn(0.25).play();
          i.current?.fadeOut(0.25);
          i.current = next;
        }
        if (a.pose === 'walk' && next) next.timeScale = a.speed / 1.2;
        i.mixer.update(dt);
      }
    },
    dispose() {
      [...insts.keys()].forEach(remove);
    },
  };
}
