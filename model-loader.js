export const PRIORITY_MODELS = [
  'red-paper-lantern',
  'handheld-stage-microphone',
  'taiko-drum',
  'dragon-boat',
  'white-lotus-flower',
  'khue-van-cac-pavilion',
  'one-pillar-pagoda',
  'wooden-garden-bridge',
  'cherry-blossom-bonsai',
  'potted-lucky-bamboo',
  'han-dynasty-incense-burner',
  'red-envelope',
  'wicker-basket',
  'vintage-alarm-clock',
  'gold-coin',
  'pink-ceramic-piggy-bank',
  'vintage-wooden-mallet',
  'gold-trophy-cup',
  'winners-podium'
];

export class ModelBank {
  constructor(THREE) {
    this.T = THREE;
    this.cache = new Map();
    this.pending = new Map();
    this.loaderPromise = null;
    this.preloading = false;
  }

  async _getLoader() {
    if (!this.loaderPromise) {
      this.loaderPromise = (async () => {
        const [{ GLTFLoader }, dracoMod] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/loaders/DRACOLoader.js').catch(() => null)
        ]);
        const loader = new GLTFLoader();
        if (dracoMod?.DRACOLoader) {
          const draco = new dracoMod.DRACOLoader();
          draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
          loader.setDRACOLoader(draco);
        }
        return loader;
      })();
    }
    return this.loaderPromise;
  }

  async load(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    if (this.pending.has(name)) return this.pending.get(name);

    const job = (async () => {
      try {
        const loader = await this._getLoader();
        const url = `./assets/models/${name}.glb`;
        const gltf = await Promise.race([
          loader.loadAsync(url),
          new Promise((_, rej) => setTimeout(() => rej(new Error('GLB timeout: ' + name)), 15000))
        ]);
        const T = this.T;
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) throw new Error('Empty GLB: ' + name);

        root.updateMatrixWorld(true);
        const box = new T.Box3().setFromObject(root);
        const size = box.getSize(new T.Vector3());
        const center = box.getCenter(new T.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
        const normScale = 1 / maxDim;

        const wrapper = new T.Group();
        wrapper.name = `proto-${name}`;
        root.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        root.scale.multiplyScalar(normScale);
        wrapper.add(root);
        wrapper.userData.size = size.clone().multiplyScalar(normScale);

        wrapper.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.05);
            }
          }
        });

        this.cache.set(name, wrapper);
        return wrapper;
      } catch (err) {
        console.warn('Không tải được mô hình GLB:', name, err?.message || err);
        return null;
      } finally {
        this.pending.delete(name);
      }
    })();

    this.pending.set(name, job);
    return job;
  }

  preloadBackground(concurrency = 3) {
    if (this.preloading) return;
    this.preloading = true;
    const queue = [...PRIORITY_MODELS];
    const worker = async () => {
      while (queue.length) {
        const next = queue.shift();
        if (next && !this.cache.has(next)) await this.load(next);
      }
    };
    for (let i = 0; i < concurrency; i++) worker();
  }

  instantiate(name, opts = {}) {
    const proto = this.cache.get(name);
    if (!proto) return null;
    const {
      scale = 1,
      centerY = false,
      tint,
      emissive,
      emissiveIntensity,
      metalness,
      roughness,
      clearcoat,
      clearcoatRoughness,
      castShadow = true,
      receiveShadow = true,
      resources
    } = opts;

    const clone = proto.clone(true);
    const size = proto.userData.size;
    if (centerY && size) {
      clone.children[0].position.y -= size.y * 0.5;
    }
    if (Array.isArray(scale)) clone.scale.set(scale[0], scale[1], scale[2]);
    else clone.scale.setScalar(scale);

    const hasOverride =
      tint !== undefined ||
      emissive !== undefined ||
      emissiveIntensity !== undefined ||
      metalness !== undefined ||
      roughness !== undefined ||
      clearcoat !== undefined;

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
      if (!hasOverride) return;
      const src = obj.material;
      const apply = (m) => {
        if (!m) return m;
        const c = m.clone();
        if (tint !== undefined) c.color?.set(tint);
        if (emissive !== undefined && c.emissive) c.emissive.set(emissive);
        if (emissiveIntensity !== undefined && 'emissiveIntensity' in c) c.emissiveIntensity = emissiveIntensity;
        if (metalness !== undefined && 'metalness' in c) c.metalness = metalness;
        if (roughness !== undefined && 'roughness' in c) c.roughness = roughness;
        if (clearcoat !== undefined && 'clearcoat' in c) c.clearcoat = clearcoat;
        if (clearcoatRoughness !== undefined && 'clearcoatRoughness' in c) c.clearcoatRoughness = clearcoatRoughness;
        resources?.add(c);
        return c;
      };
      obj.material = Array.isArray(src) ? src.map(apply) : apply(src);
    });

    return clone;
  }

  attach(parent, name, opts = {}) {
    const T = this.T;
    const holder = new T.Group();
    const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, fallback, onReady, resources } = opts;
    holder.position.set(x, y, z);
    holder.rotation.set(rx, ry, rz);
    parent.add(holder);

    const ready = this.instantiate(name, opts);
    if (ready) {
      holder.add(ready);
      onReady?.(ready, holder);
      return holder;
    }

    let placeholder = null;
    if (fallback) {
      placeholder = new T.Group();
      fallback(placeholder);
      holder.add(placeholder);
    }

    this.load(name).then((proto) => {
      if (!proto || holder.userData.disposed || !holder.parent) return;
      if (placeholder) {
        holder.remove(placeholder);
        placeholder.traverse((o) => {
          o.geometry?.dispose?.();
        });
      }
      const instance = this.instantiate(name, opts);
      if (instance) {
        holder.add(instance);
        onReady?.(instance, holder);
      }
    });

    if (resources) {
      resources.add({
        dispose: () => {
          holder.userData.disposed = true;
        }
      });
    }
    return holder;
  }
}
