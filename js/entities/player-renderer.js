import { Vector3 } from '../utils/math-utils.js';

/**
 * Renderer 3D pour les joueurs (rig articulé)
 * Crée un modèle humanoïde simple avec :
 * - Torse, tête, bras, jambes
 * - Animation de course
 * - Postures de frappe (smash, passe, block)
 * - Plongeon
 */
export class PlayerRenderer {
  constructor(scene, THREE, player, isHuman = false) {
    this.scene = scene;
    this.THREE = THREE;
    this.player = player;
    this.isHuman = isHuman;

    this.rig = this.createRig();
    this.scene.add(this.rig.root);
  }

  /**
   * Crée le rig 3D du joueur
   */
  createRig() {
    const root = new this.THREE.Group();
    const bodyPivot = new this.THREE.Group();
    root.add(bodyPivot);

    // Couleurs selon l'équipe
    const kitColor = this.player.team === 0
      ? (this.isHuman ? 0x0ea5e9 : 0x38bdf8)
      : 0xf43f5e;
    const skinColor = 0xf1c27d;
    const hairColor = this.player.team === 0 ? 0x1e293b : 0x451a03;

    const kitMat = new this.THREE.MeshStandardMaterial({ color: kitColor, roughness: 0.5 });
    const skinMat = new this.THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
    const hairMat = new this.THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.6 });

    // Anneau de sélection pour le joueur humain
    if (this.isHuman) {
      const selRing = new this.THREE.Mesh(
        new this.THREE.RingGeometry(0.42, 0.52, 28),
        new this.THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: this.THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        })
      );
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.y = 0.03;
      root.add(selRing);
    }

    // Bassin / Short
    const pelvis = new this.THREE.Mesh(
      new this.THREE.BoxGeometry(0.28, 0.22, 0.34),
      kitMat
    );
    pelvis.position.y = 0.90;
    pelvis.castShadow = true;
    bodyPivot.add(pelvis);

    // Torse
    const torso = new this.THREE.Mesh(
      new this.THREE.CylinderGeometry(0.17, 0.14, 0.48, 10),
      kitMat
    );
    torso.position.y = 1.24;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Tête
    const head = new this.THREE.Mesh(
      new this.THREE.SphereGeometry(0.135, 14, 12),
      skinMat
    );
    head.position.y = 1.62;
    head.castShadow = true;
    bodyPivot.add(head);

    // Cheveux
    const hairCap = new this.THREE.Mesh(
      new this.THREE.SphereGeometry(0.142, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat
    );
    hairCap.position.y = 1.64;
    bodyPivot.add(hairCap);

    // Bras
    const makeArm = (side) => {
      const pivot = new this.THREE.Group();
      const mesh = new this.THREE.Mesh(
        new this.THREE.BoxGeometry(0.09, 0.56, 0.09),
        skinMat
      );
      mesh.position.y = -0.28;
      mesh.castShadow = true;
      pivot.add(mesh);
      pivot.position.set(0, 1.44, side * 0.23);
      bodyPivot.add(pivot);
      return pivot;
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Jambes
    const makeLeg = (side) => {
      const pivot = new this.THREE.Group();
      const mesh = new this.THREE.Mesh(
        new this.THREE.BoxGeometry(0.12, 0.84, 0.12),
        skinMat
      );
      mesh.position.y = -0.42;
      mesh.castShadow = true;
      pivot.add(mesh);
      pivot.position.set(0, 0.84, side * 0.10);
      bodyPivot.add(pivot);
      return pivot;
    };

    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    return {
      root,
      bodyPivot,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      head,
      torso,
    };
  }

  /**
   * Met à jour la position et l'animation du rig
   * @param {Object} state - État interpolé du joueur
   * @param {number} time - Temps de simulation
   */
  update(state, time) {
    const rig = this.rig;

    // Position et rotation
    rig.root.position.set(state.position.x, state.position.y, state.position.z);
    rig.root.rotation.y = state.yaw;

    // Posture de plongeon
    if (state.isDiving) {
      rig.bodyPivot.rotation.z = -1.25;
      rig.bodyPivot.position.y = 0.32;
    } else {
      rig.bodyPivot.rotation.z = 0;
      rig.bodyPivot.position.y = 0;
    }

    // Animation de course
    const moveSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const isRunning = this.player.onGround && moveSpeed > 0.4 && !state.isDiving;
    const runCycle = isRunning ? Math.sin(time * 11) * 0.55 : 0;

    rig.leftLeg.rotation.z = runCycle;
    rig.rightLeg.rotation.z = -runCycle;

    // Postures de frappe
    const pose = state.animPose;
    if (pose === 'pass') {
      rig.leftArm.rotation.set(0.25, 0, 1.15);
      rig.rightArm.rotation.set(-0.25, 0, 1.15);
    } else if (pose === 'set' || pose === 'block') {
      rig.leftArm.rotation.set(0.15, 0, 2.75);
      rig.rightArm.rotation.set(-0.15, 0, 2.75);
    } else if (pose === 'spike') {
      rig.leftArm.rotation.set(0, 0, 0.4);
      rig.rightArm.rotation.set(0, 0, 2.65);
    } else if (pose === 'jump') {
      rig.leftArm.rotation.set(0, 0, 2.5);
      rig.rightArm.rotation.set(0, 0, 2.5);
      rig.leftLeg.rotation.x = 0.3;
      rig.rightLeg.rotation.x = -0.3;
    } else {
      // Idle / run
      rig.leftArm.rotation.set(0, 0, -runCycle * 0.6 + 0.15);
      rig.rightArm.rotation.set(0, 0, runCycle * 0.6 + 0.15);
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
    }
  }

  /**
   * Nettoie le renderer
   */
  dispose() {
    this.scene.remove(this.rig.root);
  }
}

export default PlayerRenderer;
