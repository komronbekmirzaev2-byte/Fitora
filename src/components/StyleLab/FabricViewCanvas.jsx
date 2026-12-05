import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Lightformer } from '@react-three/drei';
import { getFabricMaterial, FABRICS } from '../../engine/FabricMaterials/index.js';

const SIZE = 0.22; // metres of fabric shown

/** A draped swatch: a square of cloth with soft folds, UVs in world units so the weave has its real scale. */
function useDrapeGeometry(tile) {
  return useMemo(() => {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, 120, 120);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // two diagonal folds and a gentle sag, like cloth lying over a curved form
      const fold = 0.012 * Math.sin((x * 0.8 + y * 0.35) * 38) * Math.exp(-((x + 0.02) ** 2) * 60);
      const fold2 = 0.006 * Math.sin((x * 0.3 - y) * 30 + 1.3);
      const sag = -0.9 * (x * x + y * y * 0.6);
      pos.setZ(i, fold + fold2 + sag);
      uv.setXY(i, x / tile, y / tile);
    }
    g.computeVertexNormals();
    return g;
  }, [tile]);
}

function Swatch({ fabric, color }) {
  const spec = FABRICS[fabric] || FABRICS.cotton;
  const geo = useDrapeGeometry(spec.tile || 0.1);
  const mat = useMemo(() => getFabricMaterial(fabric, color, { side: 'double' }), [fabric, color]);
  return <mesh geometry={geo} material={mat} rotation={[-0.35, 0.25, 0]} />;
}

export default function FabricViewCanvas({ fabric, color }) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ position: [0, 0, 0.44], fov: 35, near: 0.01, far: 5 }} style={{ touchAction: 'none' }} gl={{ antialias: true }}>
      <hemisphereLight args={['#ffffff', '#2a2c36', 0.5]} />
      <directionalLight position={[0.6, 0.9, 0.8]} intensity={2.2} />
      <directionalLight position={[-0.8, -0.2, 0.4]} intensity={0.6} color="#b8c6ff" />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2} position={[0, 3, 2]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1} position={[-3, 1, 1]} rotation-y={Math.PI / 2} scale={[5, 3, 1]} />
      </Environment>
      <Swatch fabric={fabric} color={color} />
      <OrbitControls makeDefault enablePan={false} enableDamping minDistance={0.1} maxDistance={0.45} />
    </Canvas>
  );
}
