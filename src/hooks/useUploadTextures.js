// Loads the photo texture of every uploaded garment that is currently worn.
import { useEffect } from 'react';
import * as THREE from 'three';
import { useStore } from './useStore.js';
import { idb } from '../services/Storage/index.js';
import { blobToCanvas, flattenOnColor } from '../services/ImageProcessing/index.js';

const loading = new Set();

export function useUploadTextures(outfit) {
  const textures = useStore((s) => s.textures);
  const setTexture = useStore((s) => s.setTexture);
  useEffect(() => {
    Object.values(outfit || {}).forEach((it) => {
      if (!it || !it.upload || textures[it.upload] || loading.has(it.upload)) return;
      loading.add(it.upload);
      (async () => {
        try {
          const blob = await idb.get(`upload:${it.upload}`);
          if (!blob) return;
          const cut = await blobToCanvas(blob);
          const flat = flattenOnColor(cut, it.color);
          const t = new THREE.CanvasTexture(flat);
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          t.anisotropy = 4;
          t.needsUpdate = true;
          setTexture(it.upload, t);
        } catch (e) {
          console.warn('[fitora] texture load failed', e);
        } finally {
          loading.delete(it.upload);
        }
      })();
    });
  }, [outfit, textures, setTexture]);
  return textures;
}
