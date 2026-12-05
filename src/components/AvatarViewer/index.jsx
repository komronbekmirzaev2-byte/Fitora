import React, { Suspense, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer, ContactShadows, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';
import CameraController from '../../engine/CameraController/index.jsx';
import { buildAvatarGroup } from '../../engine/AvatarGenerator/index.js';
import { loadHumanAssets } from '../../engine/HumanGeometry/realBody.js';
import { disposeObject } from '../../engine/HumanGeometry/mesh.js';
import { normalizeAvatar } from '../../engine/HumanGeometry/bodyModel.js';
import { useQuality } from '../../hooks/useQuality.js';
import { useUploadTextures } from '../../hooks/useUploadTextures.js';
import { useDebounced } from '../../hooks/useMedia.js';
import { t } from '../../i18n/index.js';

class ViewerBoundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err) {
    console.error('[AvatarViewer]', err);
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="absolute inset-0 grid place-items-center p-6 text-center">
        <div>
          <p className="font-display text-lg font-bold">{t('The 3D view hit a problem')}</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{String(this.state.err.message || this.state.err)}</p>
          <button className="btn-primary mt-4" onClick={() => this.setState({ err: null })}>
            {t('Reload view')}
          </button>
        </div>
      </div>
    );
  }
}

/** Builds the avatar group off the render path (so sliders stay responsive) and swaps it in. */
function AvatarScene({ avatar, outfit, quality, textures, onBuilt, onBuilding }) {
  const invalidate = useThree((s) => s.invalidate);
  const [built, setBuilt] = useState(null);
  const ref = useRef(null);
  const first = useRef(true);
  const key = useMemo(() => JSON.stringify([avatar, outfit, quality]), [avatar, outfit, quality]);
  const texKey = Object.keys(textures).join(',');

  useEffect(() => {
    let cancelled = false;
    onBuilding && onBuilding(true);
    const run = async () => {
      // the realistic body assets load once (≈1 MB gzip); until then nothing is drawn rather than a different body
      await loadHumanAssets();
      if (cancelled) return;
      try {
        const g = buildAvatarGroup({ avatar, outfit, quality, uploads: textures });
        if (cancelled) return disposeObject(g);
        setBuilt((prev) => {
          if (prev) setTimeout(() => disposeObject(prev), 0);
          return g;
        });
        onBuilt && onBuilt(g.userData.info, g.userData.model);
      } catch (e) {
        console.error('[fitora] avatar build failed', e);
        onBuilding && onBuilding(false, e);
      }
      first.current = false;
      invalidate();
    };
    const t = setTimeout(run, first.current ? 0 : 30);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, texKey]);

  useEffect(() => () => ref.current && disposeObject(ref.current), []);
  useEffect(() => {
    ref.current = built;
    if (built) onBuilding && onBuilding(false);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built]);

  return built ? <primitive object={built} /> : null;
}

function Lights({ envRes }) {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#2a2c36', 0.45]} />
      <directionalLight position={[2.5, 3.5, 3]} intensity={1.9} color="#ffffff" />
      <directionalLight position={[-3, 2, -2.5]} intensity={0.9} color="#9fb6ff" />
      <Environment resolution={envRes} frames={1} background={false}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 2]} scale={[8, 2, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.3} position={[-4, 1.5, 1]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color="#c8d4ff" />
        <Lightformer form="rect" intensity={1.0} position={[4, 1, -1]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} color="#ffe7d4" />
        <Lightformer form="ring" intensity={1.2} position={[0, 2, -4]} scale={4} color="#a78bfa" />
      </Environment>
    </>
  );
}

export default function AvatarViewer({
  avatar,
  outfit,
  autoRotate = false,
  bottomInset = 0,
  focus = 'full',
  resetSignal = 0,
  className = '',
  onBuilt,
  showReset = true,
}) {
  const q = useQuality();
  const textures = useUploadTextures(outfit);
  const norm = useMemo(() => normalizeAvatar(avatar), [avatar]);
  // slider drags only rebuild after the user pauses
  const dAvatar = useDebounced(norm, 120);
  const dOutfit = useDebounced(outfit, 60);
  const [building, setBuilding] = useState(true);
  const [dpr, setDpr] = useState(Math.min(q.dprMax, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
  const [height, setHeight] = useState(norm.height / 100);
  const [ctxLost, setCtxLost] = useState(false);
  const [bump, setBump] = useState(0);
  const [reset, setReset] = useState(0);

  const handleBuilt = useCallback(
    (info, model) => {
      setHeight(info ? info.height : norm.height / 100);
      onBuilt && onBuilt(info, model);
    },
    [onBuilt, norm.height]
  );

  const onCreated = useCallback(({ gl }) => {
    if (!gl || !gl.domElement) return;
    gl.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      setCtxLost(true);
    });
    gl.domElement.addEventListener('webglcontextrestored', () => {
      setCtxLost(false);
      setBump((b) => b + 1);
    });
  }, []);

  return (
    <div className={`stage viewer-canvas ${className}`}>
      <ViewerBoundary>
        <div className="absolute inset-0">
        <Canvas
          key={bump}
          frameloop="demand"
          dpr={dpr}
          camera={{ fov: 26, near: 0.1, far: 60, position: [0, 1, 6] }}
          gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
          onCreated={onCreated}
          style={{ touchAction: 'none' }}
        >
          <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.5))} onIncline={() => setDpr(Math.min(q.dprMax, devicePixelRatio || 1))} />
          <Lights envRes={q.env} />
          <Suspense fallback={null}>
            <AvatarScene
              avatar={dAvatar}
              outfit={dOutfit}
              quality={q.geo}
              textures={textures}
              onBuilt={handleBuilt}
              onBuilding={(b) => setBuilding(b)}
            />
          </Suspense>
          <ContactShadows key={JSON.stringify(dAvatar) + JSON.stringify(dOutfit)} frames={1} position={[0, 0.001, 0]} opacity={0.55} scale={3} blur={2.4} far={1.2} resolution={256} />
          <CameraController height={height} bottomInset={bottomInset} focus={focus} resetSignal={resetSignal + reset} autoRotate={autoRotate} />
        </Canvas>
        </div>
      </ViewerBoundary>

      {building && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-muted backdrop-blur">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-violet border-t-transparent" />
            {t('Tailoring…')}
          </div>
        </div>
      )}
      {ctxLost && (
        <div className="absolute inset-0 grid place-items-center bg-black/60 p-6 text-center">
          <div>
            <p className="font-display font-bold">{t('Graphics context was lost')}</p>
            <p className="mt-1 text-sm text-muted">{t('This can happen when the device is low on GPU memory.')}</p>
            <button className="btn-primary mt-3" onClick={() => (setCtxLost(false), setBump((b) => b + 1))}>
              {t('Restore 3D view')}
            </button>
          </div>
        </div>
      )}
      {showReset && (
        <button aria-label={t('Reset camera')} title={t('Reset camera')} className="btn-icon absolute right-3 top-3 !h-10 !w-10 bg-black/30 backdrop-blur" onClick={() => setReset((r) => r + 1)}>
          <RotateCcw size={17} />
        </button>
      )}
    </div>
  );
}
