import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import { Kit } from '../../../src/three/kit';
import { createProceduralPeople, type PeopleView } from '../../../src/three/people';
import { makeAgent, type Agent } from '../../../src/sim/agents';
import type { Avatar } from '../../../src/sim/avatar';
import { ExpoEngine, mobileQuality } from './ExpoEngine';

/** Xem trước nhân vật 3D (cùng bộ dựng người với cảnh chùa) — xoay nhẹ để thấy tóc, áo, chuỗi hạt. */
export function AvatarPreview({ avatar, height = 260 }: { avatar: Avatar; height?: number }) {
  const ref = useRef<{ engine: ExpoEngine; view: PeopleView; kit: Kit } | null>(null);
  const look = useRef(avatar);
  look.current = avatar;

  useEffect(() => {
    ref.current?.view.setLook('me', avatar);
  }, [avatar]);

  useEffect(
    () => () => {
      const r = ref.current;
      if (!r) return;
      r.view.dispose();
      r.kit.dispose();
      r.engine.dispose();
      ref.current = null;
    },
    [],
  );

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    const engine = new ExpoEngine(gl, mobileQuality(false));
    const kit = new Kit();
    const scene = engine.scene;
    scene.background = new THREE.Color(0x1b130e);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2a1e, 1.6));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.2);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), kit.std(0x4a3628, { rough: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const view = createProceduralPeople(scene, kit, 1, false);
    const me: Agent = makeAgent('me', 'player', 0, 0, 0);
    view.setLook('me', look.current);
    engine.setView({ pos: new THREE.Vector3(0, 1.15, 3.1), target: new THREE.Vector3(0, 0.92, 0) });
    engine.controls.enableRotate = false;
    engine.setUpdaters([
      (t) => {
        me.yaw = Math.sin(t * 0.5) * 0.7;
        view.update([me], t);
      },
    ]);
    engine.start();
    ref.current = { engine, view, kit };
  };

  return (
    <View style={[s.wrap, { height }]} accessibilityLabel="Xem trước nhân vật">
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#1b130e' },
});
