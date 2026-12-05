// Camera framing for the avatar stage.
//  * fits the whole figure (head to shoes) for ANY container aspect ratio, including narrow phones,
//  * leaves room for a bottom sheet (bottomInset px),
//  * rotation / zoom limits so the figure can never be lost; panning is disabled (one finger rotates, two fingers zoom).
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import gsap from 'gsap';

const FOV = 26;
const FOCUS = {
  full: { y: 0.5, span: 1.1 },
  head: { y: 0.915, span: 0.3 },
  torso: { y: 0.7, span: 0.5 },
  legs: { y: 0.3, span: 0.62 },
  feet: { y: 0.05, span: 0.26 },
};

export function fitDistance(heightM, aspect, span = 1.1, widthM = 0.95, frac = 1) {
  const t = Math.tan((FOV * Math.PI) / 360);
  const dv = (heightM * span) / (2 * t * frac);
  const dh = (Math.max(widthM * (span > 0.9 ? 1 : 0.7), 0.3)) / (2 * t * aspect);
  return Math.max(dv, dh);
}

export default function CameraController({ height = 1.8, bottomInset = 0, focus = 'full', resetSignal = 0, autoRotate = false, lowerTarget = 0 }) {
  const { camera, size, invalidate, gl } = useThree();
  const controls = useRef();
  const interacting = useRef(false);
  const idleTimer = useRef(null);
  const visible = useRef(true);
  const lastFit = useRef('');
  const tween = useRef(null);

  // pause auto-rotation while the canvas is off-screen
  useEffect(() => {
    const el = gl.domElement;
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    return () => io.disconnect();
  }, [gl]);

  useLayoutEffect(() => {
    const usableH = Math.max(120, size.height - bottomInset);
    const aspect = size.width / size.height;
    const frac = usableH / size.height;
    const f = FOCUS[focus] || FOCUS.full;
    const dist = fitDistance(height, aspect, f.span, 0.95, frac);
    const ty = height * f.y - lowerTarget;
    const sig = `${size.width}x${size.height}|${bottomInset}|${height}|${focus}|${resetSignal}`;
    if (sig === lastFit.current) return;
    lastFit.current = sig;
    const c = controls.current;
    if (!c) return;
    // shift the image so the figure is centred in the area that is not covered by the sheet
    camera.aspect = size.width / size.height;
    if (bottomInset > 0) camera.setViewOffset(size.width, size.height, 0, bottomInset / 2, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const dir = camera.position.clone().sub(c.target);
    const az = dir.lengthSq() > 1e-6 ? Math.atan2(dir.x, dir.z) : 0;
    const to = { x: Math.sin(az) * dist, y: ty + dist * 0.06, z: Math.cos(az) * dist, ty };
    c.minDistance = dist * 0.32;
    c.maxDistance = Math.max(dist * 1.7, 2.2);
    if (tween.current) tween.current.kill();
    const from = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, ty: c.target.y };
    const instant = !c.__placed;
    c.__placed = true;
    if (instant) {
      camera.position.set(to.x, to.y, to.z);
      c.target.set(0, to.ty, 0);
      c.update();
      invalidate();
    } else {
      tween.current = gsap.to(from, {
        px: to.x, py: to.y, pz: to.z, ty: to.ty, duration: 0.55, ease: 'power3.inOut',
        onUpdate: () => {
          camera.position.set(from.px, from.py, from.pz);
          c.target.set(0, from.ty, 0);
          c.update();
          invalidate();
        },
      });
    }
  }, [size.width, size.height, bottomInset, height, focus, resetSignal, camera, invalidate, lowerTarget]);

  useEffect(() => () => tween.current && tween.current.kill(), []);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const should = autoRotate && !interacting.current && visible.current && !document.hidden;
    c.autoRotate = should;
    c.autoRotateSpeed = 1.6;
    if (should) invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      domElement={gl.domElement}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.09}
      rotateSpeed={0.8}
      zoomSpeed={0.8}
      minPolarAngle={Math.PI * 0.3}
      maxPolarAngle={Math.PI * 0.6}
      onStart={() => {
        interacting.current = true;
        clearTimeout(idleTimer.current);
      }}
      onEnd={() => {
        clearTimeout(idleTimer.current);
        idleTimer.current = setTimeout(() => {
          interacting.current = false;
          invalidate();
        }, 2500);
      }}
    />
  );
}
