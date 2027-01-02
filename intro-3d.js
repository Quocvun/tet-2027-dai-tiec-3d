const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export class Intro3D {
  constructor(T, space) {
    this.T = T;
    this.space = space;
    this.owned = new Set();
    this.root = new T.Group();
    space.scene.add(this.root);

    this.prevFog = space.scene.fog;
    space.scene.fog = new T.FogExp2(0x0b0e24, 0.016);
    if (space.sharedEnv) {
      space.scene.environment = space.sharedEnv;
    }

    this.lights();
    this.sacredRings();
    this.auroraHalo();
    this.godRays();
    this.embers();
    this.lanterns();
    this.petals();
  }

  auroraHalo() {
    const T = this.T;
    this.haloMat = this.own(
      new T.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: [
          'uniform float uTime;varying vec2 vUv;',
          'void main(){',
          'vec2 p=(vUv-0.5)*2.0;float r=length(p);float a=atan(p.y,p.x);',
          'float wave=sin(a*6.0-uTime*1.2)*0.08+cos(a*10.0+uTime*0.9)*0.04;',
          'float ring=exp(-pow((r-0.68+wave)*5.5,2.0))*0.42;',
          'float core=exp(-r*r*3.8)*0.22;',
          'vec3 col=mix(vec3(1.0,0.46,0.18),vec3(1.0,0.88,0.48),0.5+0.5*sin(a*3.0+uTime));',
          'gl_FragColor=vec4(col*1.5,(ring+core)*(1.0-smoothstep(0.85,1.0,r)));',
          '#include <tonemapping_fragment>',
          '#include <colorspace_fragment>',
          '}'
        ].join('\n')
      })
    );
    this.haloPlane = new T.Mesh(this.own(new T.PlaneGeometry(14, 14)), this.haloMat);
    this.haloPlane.position.set(0, 0.1, -5.2);
    this.root.add(this.haloPlane);
    if (this.space.models) {
      this.space.models.attach(this.root, 'white-lotus-flower', {
        x: 0,
        y: -4.4,
        z: -2.4,
        scale: 2.35,
        emissive: 0x5c1a30,
        emissiveIntensity: 0.35,
        resources: this.owned
      });
    }
  }

  own(o) {
    this.owned.add(o);
    return o;
  }

  lights() {
    const T = this.T;
    this.root.add(new T.HemisphereLight(0xffdfb0, 0x1a1535, 1.35));
    const key = new T.DirectionalLight(0xffd68c, 2.8);
    key.position.set(4, 7, 10);
    this.root.add(key);
    const rim = new T.PointLight(0xff7742, 42, 26);
    rim.position.set(-5, 2, 4);
    this.root.add(rim);
    const cool = new T.PointLight(0x6da6ff, 36, 26);
    cool.position.set(5, -2, 3);
    this.root.add(cool);
    this.pulseLight = new T.PointLight(0xffcf70, 28, 22);
    this.pulseLight.position.set(0, 0.4, 2);
    this.root.add(this.pulseLight);
  }

  sacredRings() {
    const T = this.T;
    this.astro = new T.Group();
    this.astro.position.set(0, 0.1, -3.5);
    this.root.add(this.astro);

    const gold = this.own(
      new T.MeshPhysicalMaterial({
        color: 0xf4c86a,
        metalness: 0.88,
        roughness: 0.2,
        clearcoat: 0.8,
        emissive: 0x5c3008,
        emissiveIntensity: 0.42
      })
    );
    const jade = this.own(
      new T.MeshPhysicalMaterial({
        color: 0xff9f59,
        metalness: 0.72,
        roughness: 0.25,
        emissive: 0x73280c,
        emissiveIntensity: 0.5
      })
    );

    const makeRing = (radius, tube, rx, ry, rz, mat = gold) => {
      const g = this.own(new T.TorusGeometry(radius, tube, 12, 96));
      const m = new T.Mesh(g, mat);
      m.rotation.set(rx, ry, rz);
      this.astro.add(m);
      return m;
    };

    this.ringA = makeRing(5.8, 0.036, 0.28, 0.12, 0);
    this.ringB = makeRing(4.85, 0.026, -0.35, 0.4, 0.2, jade);
    this.ringC = makeRing(6.8, 0.022, 0.12, -0.26, 0.1);

    // 12 sacred star nodes around the outer astrolabe
    const nodeGeo = this.own(new T.OctahedronGeometry(0.11, 0));
    const nodeMat = this.own(new T.MeshBasicMaterial({ color: 0xffe8a6 }));
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      const node = new T.Mesh(nodeGeo, nodeMat);
      node.position.set(Math.cos(a) * 5.8, Math.sin(a) * 5.8, 0);
      node.rotation.z = a;
      this.ringA.add(node);
    }

    // Mystical geometric star mandala lines behind portrait
    const pts = [];
    for (let k = 0; k < 16; k++) {
      const a = (k * TAU) / 16;
      const b = a + (TAU * 5) / 16;
      pts.push(
        new T.Vector3(Math.cos(a) * 4.7, Math.sin(a) * 4.7, 0),
        new T.Vector3(Math.cos(b) * 4.7, Math.sin(b) * 4.7, 0)
      );
    }
    const lineGeo = this.own(new T.BufferGeometry().setFromPoints(pts));
    const lineMat = this.own(
      new T.LineBasicMaterial({
        color: 0xf7cf7c,
        transparent: true,
        opacity: 0.24,
        blending: T.AdditiveBlending,
        depthWrite: false
      })
    );
    this.mandala = new T.LineSegments(lineGeo, lineMat);
    this.ringB.add(this.mandala);
  }

  godRays() {
    const T = this.T;
    this.rayMat = this.own(
      new T.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new T.Color(0xffcf78) }
        },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: [
          'varying vec3 vN,vV;varying float vY;',
          'void main(){',
          'vec4 p=modelViewMatrix*vec4(position,1.0);',
          'vN=normalMatrix*normal;vV=-p.xyz;vY=uv.y;',
          'gl_Position=projectionMatrix*p;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;uniform vec3 uColor;',
          'varying vec3 vN,vV;varying float vY;',
          'void main(){',
          'float fres=pow(abs(dot(normalize(vN),normalize(vV))),2.1);',
          'float wave=0.72+0.28*sin(uTime*1.1+vY*5.0);',
          'float a=fres*sin(clamp(vY,0.0,1.0)*3.14159)*0.055*wave;',
          'gl_FragColor=vec4(uColor*1.4,a);',
          '#include <tonemapping_fragment>',
          '#include <colorspace_fragment>',
          '}'
        ].join('\n')
      })
    );
    this.rays = [];
    for (let i = 0; i < 4; i++) {
      const geo = this.own(new T.CylinderGeometry(0.4 + i * 0.25, 2.8 + i * 0.65, 20, 24, 1, true));
      const m = new T.Mesh(geo, this.rayMat);
      m.position.set((i - 1.5) * 3.2, 1.5, -8 - i * 1.4);
      m.rotation.z = (i - 1.5) * 0.22;
      this.root.add(m);
      this.rays.push(m);
    }
  }

  embers() {
    const T = this.T;
    const n = this.space.quality === 0 ? 180 : 420;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 26, (Math.random() - 0.5) * 16, -12 + Math.random() * 14], i * 3);
      seed[i] = Math.random();
    }
    const geo = this.own(new T.BufferGeometry());
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 1));
    this.emberMat = this.own(
      new T.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uRatio: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: [
          'attribute float aSeed;',
          'uniform float uTime,uRatio;',
          'varying float vAlpha,vSeed;',
          'void main(){',
          'vec3 p=position;',
          'float cyc=fract(aSeed+uTime*(0.035+aSeed*0.04));',
          'p.y=-8.0+cyc*17.0;',
          'p.x+=sin(uTime*0.8+aSeed*19.0)*0.85;',
          'p.z+=cos(uTime*0.6+aSeed*13.0)*0.55;',
          'vec4 mv=modelViewMatrix*vec4(p,1.0);',
          'gl_Position=projectionMatrix*mv;',
          'gl_PointSize=clamp((2.6+aSeed*4.4)*uRatio*20.0/max(6.0,-mv.z),1.5,14.0);',
          'vAlpha=sin(cyc*3.14159)*(0.55+0.45*sin(uTime*3.2+aSeed*37.0));',
          'vSeed=aSeed;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying float vAlpha,vSeed;',
          'void main(){',
          'float r=length(gl_PointCoord-0.5);',
          'float a=exp(-r*r*22.0)*(1.0-smoothstep(0.36,0.5,r))*vAlpha;',
          'vec3 col=mix(vec3(1.0,0.45,0.16),vec3(1.0,0.88,0.52),vSeed);',
          'gl_FragColor=vec4(col*1.65,a);',
          '#include <tonemapping_fragment>',
          '#include <colorspace_fragment>',
          '}'
        ].join('\n')
      })
    );
    const pts = new T.Points(geo, this.emberMat);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  lanterns() {
    const T = this.T;
    this.lanternGroup = new T.Group();
    this.root.add(this.lanternGroup);
    this.lanternItems = [];
    const shellMat = this.own(
      new T.MeshPhysicalMaterial({
        color: 0xff8040,
        emissive: 0xff5a18,
        emissiveIntensity: 1.35,
        roughness: 0.4
      })
    );
    const capMat = this.own(new T.MeshStandardMaterial({ color: 0xe6b557, metalness: 0.72, roughness: 0.25 }));
    const count = this.space.quality === 0 ? 10 : 18;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.2 + (i % 5) * 1.9);
      const y = -6 + ((i * 1.7) % 14);
      const z = -4 - (i % 4) * 3.2;
      const g = new T.Group();
      g.position.set(x, y, z);
      this.lanternGroup.add(g);

      if (this.space.models) {
        this.space.models.attach(g, 'red-paper-lantern', {
          scale: 0.72 + (i % 3) * 0.14,
          emissive: 0xff5a1a,
          emissiveIntensity: 1.1,
          resources: this.owned,
          fallback: (ph) => {
            const b = new T.Mesh(this.own(new T.SphereGeometry(0.28, 14, 10)), shellMat);
            b.scale.set(1, 1.3, 1);
            ph.add(b);
            const c = new T.Mesh(this.own(new T.CylinderGeometry(0.18, 0.18, 0.06, 12)), capMat);
            c.position.y = 0.34;
            ph.add(c);
          }
        });
      } else {
        const b = new T.Mesh(this.own(new T.SphereGeometry(0.28, 14, 10)), shellMat);
        b.scale.set(1, 1.3, 1);
        g.add(b);
      }
      this.lanternItems.push({ g, x, y, z, speed: 0.28 + (i % 4) * 0.11, phase: i * 1.37 });
    }
  }

  petals() {
    const T = this.T;
    const shape = new T.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(-0.11, 0.07, -0.12, 0.22, 0, 0.3);
    shape.bezierCurveTo(0.12, 0.22, 0.11, 0.07, 0, 0);
    const geo = this.own(new T.ShapeGeometry(shape, 6));
    const mat = this.own(
      new T.MeshBasicMaterial({
        color: 0xffffff,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: T.AdditiveBlending
      })
    );
    const count = this.space.quality === 0 ? 70 : 140;
    this.petalMesh = new T.InstancedMesh(geo, mat, count);
    this.petalMesh.frustumCulled = false;
    this.root.add(this.petalMesh);
    const colors = [0xffb4c6, 0xffe08c, 0xffd2b8, 0xf999b5];
    this.petalSeeds = Array.from({ length: count }, (_, i) => {
      this.petalMesh.setColorAt(i, new T.Color(colors[i % colors.length]));
      return {
        r: 3.4 + (i % 9) * 0.75,
        phase: i * 2.39996,
        z: -5 + (i % 10) * 0.9,
        speed: 0.16 + (i % 5) * 0.04
      };
    });
    if (this.petalMesh.instanceColor) this.petalMesh.instanceColor.needsUpdate = true;
    this.petalDummy = new T.Object3D();
  }

  update(t, look, reduced) {
    const m = reduced ? 0 : 1;
    this.emberMat.uniforms.uTime.value = m ? t : 0;
    this.emberMat.uniforms.uRatio.value = this.space.renderer.getPixelRatio();
    if (this.haloMat) this.haloMat.uniforms.uTime.value = m ? t : 0;
    this.rayMat.uniforms.uTime.value = m ? t : 0;
    this.pulseLight.intensity = 24 + m * Math.sin(t * 1.4) * 6;

    this.astro.rotation.y = m ? look.x * 0.16 + Math.sin(t * 0.25) * 0.08 : 0;
    this.astro.rotation.x = m ? look.y * 0.12 + Math.cos(t * 0.21) * 0.05 : 0;
    this.ringA.rotation.z = m ? t * 0.09 : 0;
    this.ringB.rotation.z = m ? -t * 0.13 : 0;
    this.ringB.rotation.y = 0.4 + m * Math.sin(t * 0.35) * 0.2;
    this.ringC.rotation.z = m ? t * 0.045 : 0;

    for (const item of this.lanternItems) {
      const cyc = ((item.y + (m ? t * item.speed : 0) + 7) % 14) - 7;
      item.g.position.set(
        item.x + (m ? Math.sin(t * 0.45 + item.phase) * 0.35 : 0),
        cyc,
        item.z
      );
      item.g.rotation.y = m ? t * 0.2 + item.phase : 0;
      item.g.rotation.z = m ? Math.sin(t * 0.8 + item.phase) * 0.06 : 0;
    }

    this.petalMesh.visible = !reduced;
    if (!reduced) {
      const d = this.petalDummy;
      this.petalSeeds.forEach((p, i) => {
        const a = p.phase + t * p.speed;
        d.position.set(Math.cos(a) * p.r, Math.sin(a) * p.r * 0.65, p.z);
        d.rotation.set(Math.sin(a) * 0.7, a, Math.cos(a) * 0.5);
        d.scale.setScalar(0.65 + (i % 4) * 0.14);
        d.updateMatrix();
        this.petalMesh.setMatrixAt(i, d.matrix);
      });
      this.petalMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.space.scene.remove(this.root);
    this.space.scene.fog = this.prevFog;
    for (const o of this.owned) o.dispose?.();
    this.owned.clear();
  }
}
