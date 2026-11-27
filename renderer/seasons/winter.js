// 겨울: 기존 크리스마스 트리 (꼬마전구 + 선물상자)
import * as THREE from '../vendor/three.module.js';
import { buildTree, buildShadow, TREE } from '../tree.js';
import { LightShow } from '../effects.js';
import { disposeTree } from './common.js';

export function createWinter(renderer) {
  const tree = buildTree(renderer);
  const show = new LightShow(tree);
  const root = new THREE.Group();
  const spin = tree.group;
  root.add(spin);
  root.add(buildShadow());
  let idle = 0.6;
  return {
    name: 'winter',
    root,
    spin,
    hit: [tree.hit.tree, tree.hit.base],
    baseHit: tree.hit.base,
    frame: { top: TREE.H + 0.5, bottom: TREE.BASE_Y - 0.15, halfW: 3.55 },
    snowBox: { bottom: TREE.BASE_Y, top: TREE.H + 1 },
    setSettings(s) {
      show.setPalette(s.palette);
      idle = s.idleBrightness / 100;
    },
    resize(pxPerUnit, dpr) {
      tree.lightMat.uniforms.uScale.value = pxPerUnit;
      tree.lightMat.uniforms.uMinPx.value = 1.6 * dpr;
    },
    play(t, sec) {
      show.play(t, sec);
    },
    keys(t, n, enter, level) {
      show.keys(t, n, enter, level);
    },
    nudge(t) {
      show.keys(t, 2, false, 'mid');
    },
    testKeys(t, n, enter, level) {
      show.lastT = t;
      show.keys(t - 0.05, n, false, level);
      if (enter) show.enterAt = t - 0.45;
    },
    update(t) {
      show.update(t, idle);
    },
    get active() {
      return show.active;
    },
    get lively() {
      return show.typingActive;
    },
    dispose() {
      disposeTree(root);
    },
  };
}
