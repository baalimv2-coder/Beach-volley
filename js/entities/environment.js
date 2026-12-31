import { Vector3 } from '../utils/math-utils.js';

/**
 * Système de décors 3D environnants customisables
 * Gère :
 * - Océan avec vagues animées
 * - Ciel avec dégradé
 * - Palmiers
 * - Rochers
 * - Nuages
 * - Coucher de soleil
 * - Personnalisation des couleurs et de la météo
 */
export class Environment3D {
  constructor(scene, THREE) {
    this.scene = scene;
    this.THREE = THREE;

    // Configuration par défaut
    this.config = {
      // Océan
      ocean: {
        enabled: true,
        color: 0x0c4a6e,
        waveHeight: 0.16,
        waveSpeed: 1.0,
        position: { x: 8, y: -0.5, z: -15 },
        size: { width: 60, height: 30 },
      },
      // Ciel
      sky: {
        enabled: true,
        topColor: 0x0c4a6e,
        bottomColor: 0x38bdf8,
        sunPosition: { x: 30, y: 20, z: 10 },
        sunColor: 0xfff5e6,
        sunIntensity: 1.2,
      },
      // Palmiers
      palmTrees: {
        enabled: true,
        count: 8,
        positions: [
          { x: -2, z: -5 }, { x: 18, z: -5 },
          { x: -2, z: 5 }, { x: 18, z: 5 },
          { x: 4, z: -7 }, { x: 12, z: -7 },
          { x: 4, z: 7 }, { x: 12, z: 7 },
        ],
        trunkColor: 0x8b4513,
        leafColor: 0x2d5016,
        height: { min: 3, max: 5 },
      },
      // Rochers
      rocks: {
        enabled: true,
        count: 5,
        color: 0x78716c,
        positions: [
          { x: -3, z: -3, scale: 0.5 },
          { x: 19, z: 2, scale: 0.7 },
          { x: 2, z: 6, scale: 0.4 },
          { x: 14, z: -6, scale: 0.6 },
          { x: 10, z: 7, scale: 0.5 },
        ],
      },
      // Nuages
      clouds: {
        enabled: true,
        count: 10,
        color: 0xffffff,
        opacity: 0.6,
        speed: 0.5,
        altitude: { min: 15, max: 25 },
      },
      // Ambiance
      atmosphere: {
        fogColor: 0x0c4a6e,
        fogNear: 20,
        fogFar: 50,
        ambientColor: 0xffffff,
        ambientIntensity: 0.5,
      },
    };

    this.objects = {
      ocean: null,
      oceanGeometry: null,
      sky: null,
      palmTrees: [],
      rocks: [],
      clouds: [],
      lights: {},
    };

    this.time = 0;
    this.build();
  }

  /**
   * Construit tous les éléments du décor
   */
  build() {
    this.buildSky();
    this.buildOcean();
    this.buildPalmTrees();
    this.buildRocks();
    this.buildClouds();
    this.buildLights();
  }

  /**
   * Crée le ciel avec dégradé
   */
  buildSky() {
    if (!this.config.sky.enabled) return;

    const geometry = new this.THREE.SphereGeometry(100, 32, 15);
    const material = new this.THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new this.THREE.Color(this.config.sky.topColor) },
        bottomColor: { value: new this.THREE.Color(this.config.sky.bottomColor) },
        offset: { value: 10 },
        exponent: { value: 0.6 },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `,
      side: this.THREE.BackSide,
    });

    this.objects.sky = new this.THREE.Mesh(geometry, material);
    this.scene.add(this.objects.sky);

    // Fog
    this.scene.fog = new this.THREE.Fog(
      this.config.atmosphere.fogColor,
      this.config.atmosphere.fogNear,
      this.config.atmosphere.fogFar
    );
    this.scene.background = new this.THREE.Color(this.config.atmosphere.fogColor);
  }

  /**
   * Crée l'océan avec vagues animées
   */
  buildOcean() {
    if (!this.config.ocean.enabled) return;

    const geo = new this.THREE.PlaneGeometry(
      this.config.ocean.size.width,
      this.config.ocean.size.height,
      60, 30
    );
    const mat = new this.THREE.MeshStandardMaterial({
      color: this.config.ocean.color,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
    });

    this.objects.ocean = new this.THREE.Mesh(geo, mat);
    this.objects.ocean.rotation.x = -Math.PI / 2;
    this.objects.ocean.position.set(
      this.config.ocean.position.x,
      this.config.ocean.position.y,
      this.config.ocean.position.z
    );
    this.objects.ocean.receiveShadow = true;
    this.objects.oceanGeometry = geo;

    this.scene.add(this.objects.ocean);
  }

  /**
   * Crée les palmiers
   */
  buildPalmTrees() {
    if (!this.config.palmTrees.enabled) return;

    this.config.palmTrees.positions.forEach((pos, index) => {
      const tree = this.createPalmTree(
        pos.x, pos.z,
        this.config.palmTrees.trunkColor,
        this.config.palmTrees.leafColor
      );
      this.objects.palmTrees.push(tree);
      this.scene.add(tree);
    });
  }

  /**
   * Crée un palmier individuel
   */
  createPalmTree(x, z, trunkColor, leafColor) {
    const group = new this.THREE.Group();
    const height = 3 + Math.random() * 2;

    // Tronc
    const trunkGeo = new this.THREE.CylinderGeometry(0.15, 0.25, height, 8);
    const trunkMat = new this.THREE.MeshStandardMaterial({ color: trunkColor, roughness: 0.9 });
    const trunk = new this.THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = height / 2;
    trunk.castShadow = true;
    group.add(trunk);

    // Feuilles (cônes)
    const leafCount = 7;
    for (let i = 0; i < leafCount; i++) {
      const angle = (i / leafCount) * Math.PI * 2;
      const leafGeo = new this.THREE.ConeGeometry(0.4, 2.0, 4);
      const leafMat = new this.THREE.MeshStandardMaterial({
        color: leafColor,
        roughness: 0.8,
        side: this.THREE.DoubleSide,
      });
      const leaf = new this.THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(
        Math.cos(angle) * 0.8,
        height + 0.3,
        Math.sin(angle) * 0.8
      );
      leaf.rotation.z = Math.cos(angle) * 0.5;
      leaf.rotation.x = Math.sin(angle) * 0.5 - 0.3;
      leaf.castShadow = true;
      group.add(leaf);
    }

    // Noix de coco (optionnel)
    const coconutGeo = new this.THREE.SphereGeometry(0.12, 8, 8);
    const coconutMat = new this.THREE.MeshStandardMaterial({ color: 0x5d4037 });
    for (let i = 0; i < 3; i++) {
      const coconut = new this.THREE.Mesh(coconutGeo, coconutMat);
      const angle = Math.random() * Math.PI * 2;
      coconut.position.set(
        Math.cos(angle) * 0.2,
        height - 0.1,
        Math.sin(angle) * 0.2
      );
      group.add(coconut);
    }

    group.position.set(x, 0, z);
    return group;
  }

  /**
   * Crée les rochers
   */
  buildRocks() {
    if (!this.config.rocks.enabled) return;

    this.config.rocks.positions.forEach(pos => {
      const rockGeo = new this.THREE.DodecahedronGeometry(pos.scale, 0);
      const rockMat = new this.THREE.MeshStandardMaterial({
        color: this.config.rocks.color,
        roughness: 0.95,
        flatShading: true,
      });
      const rock = new this.THREE.Mesh(rockGeo, rockMat);
      rock.position.set(pos.x, pos.scale * 0.3, pos.z);
      rock.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.objects.rocks.push(rock);
      this.scene.add(rock);
    });
  }

  /**
   * Crée les nuages
   */
  buildClouds() {
    if (!this.config.clouds.enabled) return;

    for (let i = 0; i < this.config.clouds.count; i++) {
      const cloud = this.createCloud();
      cloud.position.set(
        -20 + Math.random() * 60,
        this.config.clouds.altitude.min +
        Math.random() * (this.config.clouds.altitude.max - this.config.clouds.altitude.min),
        -30 + Math.random() * 20
      );
      this.objects.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  /**
   * Crée un nuage individuel
   */
  createCloud() {
    const group = new this.THREE.Group();
    const sphereCount = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < sphereCount; i++) {
      const radius = 1 + Math.random() * 1.5;
      const geo = new this.THREE.SphereGeometry(radius, 8, 8);
      const mat = new this.THREE.MeshStandardMaterial({
        color: this.config.clouds.color,
        transparent: true,
        opacity: this.config.clouds.opacity,
        roughness: 1.0,
      });
      const sphere = new this.THREE.Mesh(geo, mat);
      sphere.position.set(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 1,
        (Math.random() - 0.5) * 2
      );
      group.add(sphere);
    }

    return group;
  }

  /**
   * Crée les lumières
   */
  buildLights() {
    // Lumière ambiante
    const ambient = new this.THREE.AmbientLight(
      this.config.atmosphere.ambientColor,
      this.config.atmosphere.ambientIntensity
    );
    this.scene.add(ambient);
    this.objects.lights.ambient = ambient;

    // Soleil directionnel
    const sun = new this.THREE.DirectionalLight(
      this.config.sky.sunColor,
      this.config.sky.sunIntensity
    );
    sun.position.set(
      this.config.sky.sunPosition.x,
      this.config.sky.sunPosition.y,
      this.config.sky.sunPosition.z
    );
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    this.scene.add(sun);
    this.objects.lights.sun = sun;
  }

  /**
   * Met à jour l'animation des décors
   */
  update(dt) {
    this.time += dt;

    // Animation des vagues de l'océan
    if (this.objects.ocean && this.objects.oceanGeometry) {
      const positions = this.objects.oceanGeometry.attributes.position;
      const waveHeight = this.config.ocean.waveHeight;
      const waveSpeed = this.config.ocean.waveSpeed;

      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = Math.sin(x * 0.18 + this.time * waveSpeed) * waveHeight +
                  Math.cos(y * 0.22 + this.time * waveSpeed * 0.8) * waveHeight * 0.75;
        positions.setZ(i, z);
      }
      positions.needsUpdate = true;
    }

    // Déplacement des nuages
    this.objects.clouds.forEach(cloud => {
      cloud.position.x += this.config.clouds.speed * dt;
      if (cloud.position.x > 40) {
        cloud.position.x = -20;
      }
    });

    // Léger balancement des palmiers
    this.objects.palmTrees.forEach((tree, index) => {
      tree.rotation.z = Math.sin(this.time * 0.5 + index) * 0.02;
    });
  }

  /**
   * Personnalisation : change la couleur de l'océan
   */
  setOceanColor(color) {
    if (this.objects.ocean) {
      this.objects.ocean.material.color.setHex(color);
    }
    this.config.ocean.color = color;
  }

  /**
   * Personnalisation : change les couleurs du ciel
   */
  setSkyColors(topColor, bottomColor) {
    if (this.objects.sky) {
      this.objects.sky.material.uniforms.topColor.value.setHex(topColor);
      this.objects.sky.material.uniforms.bottomColor.value.setHex(bottomColor);
    }
    this.config.sky.topColor = topColor;
    this.config.sky.bottomColor = bottomColor;
  }

  /**
   * Personnalisation : change la position du soleil
   */
  setSunPosition(x, y, z) {
    if (this.objects.lights.sun) {
      this.objects.lights.sun.position.set(x, y, z);
    }
    this.config.sky.sunPosition = { x, y, z };
  }

  /**
   * Personnalisation : active/désactive un élément
   */
  setElementEnabled(element, enabled) {
    const mapping = {
      ocean: this.objects.ocean,
      sky: this.objects.sky,
      palmTrees: this.objects.palmTrees,
      rocks: this.objects.rocks,
      clouds: this.objects.clouds,
    };

    const obj = mapping[element];
    if (obj) {
      if (Array.isArray(obj)) {
        obj.forEach(o => o.visible = enabled);
      } else {
        obj.visible = enabled;
      }
    }

    if (this.config[element]) {
      this.config[element].enabled = enabled;
    }
  }

  /**
   * Obtient la configuration actuelle
   */
  getConfig() {
    return JSON.parse(JSON.stringify(this.config));
  }

  /**
   * Applique une configuration
   */
  applyConfig(config) {
    this.config = { ...this.config, ...config };
    // Reconstruit les éléments si nécessaire
    this.clear();
    this.build();
  }

  /**
   * Nettoie tous les objets du décor
   */
  clear() {
    if (this.objects.ocean) this.scene.remove(this.objects.ocean);
    if (this.objects.sky) this.scene.remove(this.objects.sky);
    this.objects.palmTrees.forEach(t => this.scene.remove(t));
    this.objects.rocks.forEach(r => this.scene.remove(r));
    this.objects.clouds.forEach(c => this.scene.remove(c));
    if (this.objects.lights.ambient) this.scene.remove(this.objects.lights.ambient);
    if (this.objects.lights.sun) this.scene.remove(this.objects.lights.sun);

    this.objects = {
      ocean: null,
      oceanGeometry: null,
      sky: null,
      palmTrees: [],
      rocks: [],
      clouds: [],
      lights: {},
    };
  }
}

export default Environment3D;
