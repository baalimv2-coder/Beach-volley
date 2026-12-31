import { PhysicsConfig } from '../config/physics-config.js';
import { Vector3, MathUtils } from '../utils/math-utils.js';

/**
 * Module d'aérodynamique avancé pour le ballon de beach-volley
 * Implémente :
 * - Traînée quadratique avec crise de Reynolds
 * - Effet Magnus saturé
 * - Service flottant (float serve)
 * - Champ de vent avec rafales
 */
export class BallAerodynamics {
  constructor() {
    this.config = PhysicsConfig.AERO;
    this.air = PhysicsConfig.AIR;
    this.ball = PhysicsConfig.BALL;

    // État pour le calcul du vent
    this.windTime = 0;
  }

  /**
   * Calcule le champ de vent local avec rafales
   * @param {Vector3} position - Position du ballon
   * @param {number} time - Temps de simulation
   * @returns {Vector3} Vitesse du vent au point donné
   */
  computeWindField(position, time) {
    const baseWind = this.config.windDefault;

    // Profil de couche limite : le vent ralentit près du sol
    const heightFactor = MathUtils.clamp(position.y / 2.5, 0.45, 1.2);
    const logProfile = Math.pow(Math.max(0.1, heightFactor), 0.15);

    // Rafales oscillatoires
    const gustZ = Math.sin(position.x * 0.35 + time * this.config.windGustFrequency) *
                  this.config.windGustAmplitude;
    const gustX = Math.cos(position.z * 0.28 + time * this.config.windGustFrequency * 0.8) *
                  this.config.windGustAmplitude * 0.5;

    return new Vector3(
      (baseWind.x + gustX) * logProfile,
      0,
      (baseWind.z + gustZ) * logProfile
    );
  }

  /**
   * Calcule le coefficient de traînée avec crise de Reynolds
   * @param {number} reynolds - Nombre de Reynolds
   * @param {number} spinRatio - Ratio de rotation
   * @returns {number} Coefficient de traînée Cd
   */
  computeDragCoeff(reynolds, spinRatio) {
    const cfg = this.config;

    // Transition sigmoïde entre régime laminaire et turbulent
    const transition = MathUtils.sigmoid(
      reynolds,
      cfg.reynoldsCritical,
      cfg.reynoldsTransitionWidth
    );

    // Cd de base : 0.48 (laminaire) → 0.17 (turbulent)
    let cd = cfg.dragCoeffSupercritical +
             (cfg.dragCoeffSubcritical - cfg.dragCoeffSupercritical) * transition;

    // Traînée induite par la rotation
    cd += 0.12 * Math.min(spinRatio, 0.6);

    return cd;
  }

  /**
   * Calcule le coefficient de portance Magnus saturé
   * @param {number} spinRatio - Ratio de rotation transverse
   * @returns {number} Coefficient de portance Cl
   */
  computeMagnusCoeff(spinRatio) {
    const cfg = this.config;
    return cfg.magnusClMax * Math.tanh(cfg.magnusSaturation * spinRatio);
  }

  /**
   * Calcule le nombre de Reynolds
   * @param {number} speed - Vitesse relative à l'air (m/s)
   * @returns {number} Nombre de Reynolds
   */
  computeReynolds(speed) {
    const diameter = 2 * this.ball.radius;
    return (speed * diameter) / this.air.kinematicViscosity;
  }

  /**
   * Calcule le ratio de spin transverse
   * @param {Vector3} omega - Vitesse angulaire (rad/s)
   * @param {Vector3} vRel - Vitesse relative à l'air (m/s)
   * @returns {number} Ratio de spin S
   */
  computeSpinRatio(omega, vRel) {
    const omegaCrossV = omega.cross(vRel);
    const cLen = omegaCrossV.length();
    const vLenSq = vRel.lengthSq();

    if (vLenSq < 1e-6) return 0;

    return (this.ball.radius * cLen) / vLenSq;
  }

  /**
   * Calcule toutes les forces aérodynamiques sur le ballon
   * @param {Vector3} position - Position du ballon
   * @param {Vector3} velocity - Vitesse du ballon
   * @param {Vector3} omega - Vitesse angulaire
   * @param {number} airPath - Distance parcourue dans l'air
   * @param {number} seed - Graine pour la déterminisme du float serve
   * @param {number} time - Temps de simulation
   * @returns {Object} Forces et moments aérodynamiques
   */
  computeForces(position, velocity, omega, airPath, seed, time) {
    const wind = this.computeWindField(position, time);

    // Vitesse relative à l'air
    const vRel = new Vector3(
      velocity.x - wind.x,
      velocity.y - wind.y,
      velocity.z - wind.z
    );

    const speed = vRel.length();

    const forces = {
      drag: new Vector3(0, 0, 0),
      magnus: new Vector3(0, 0, 0),
      float: new Vector3(0, 0, 0),
      total: new Vector3(0, 0, 0),
      reynolds: 0,
      dragCoeff: 0.48,
      magnusCoeff: 0,
      spinRatio: 0,
    };

    if (speed < 1e-3) {
      return forces;
    }

    // Calcul des coefficients
    const reynolds = this.computeReynolds(speed);
    const spinRatio = this.computeSpinRatio(omega, vRel);
    const cd = this.computeDragCoeff(reynolds, spinRatio);
    const cl = this.computeMagnusCoeff(spinRatio);

    // Pression dynamique × surface
    const area = Math.PI * this.ball.radius * this.ball.radius;
    const qArea = 0.5 * this.air.density * area * speed * speed;

    // ===== Traînée =====
    // F_drag = -½ ρ A Cd |v_rel| v_rel
    const dragMagnitude = cd * qArea;
    forces.drag.set(
      -dragMagnitude * (vRel.x / speed),
      -dragMagnitude * (vRel.y / speed),
      -dragMagnitude * (vRel.z / speed)
    );

    forces.reynolds = reynolds;
    forces.dragCoeff = cd;
    forces.magnusCoeff = cl;
    forces.spinRatio = spinRatio;

    // ===== Effet Magnus =====
    // F_magnus = ½ ρ A Cl |v_rel|² (ω × v_rel) / |ω × v_rel|
    const omegaCrossV = omega.cross(vRel);
    const crossLen = omegaCrossV.length();

    if (crossLen > 1e-4 && cl > 0) {
      const magnusMagnitude = cl * qArea;
      forces.magnus.set(
        magnusMagnitude * (omegaCrossV.x / crossLen),
        magnusMagnitude * (omegaCrossV.y / crossLen),
        magnusMagnitude * (omegaCrossV.z / crossLen)
      );
    }

    // ===== Service flottant (Float Serve) =====
    const omegaMag = omega.length();
    if (omegaMag < this.config.floatSpinThreshold && this.config.floatForceCoeff > 0) {
      // Portes gaussiennes : spin faible ET Reynolds proche de la critique
      const spinGate = Math.exp(-Math.pow(omegaMag / 4.5, 2));
      const reGate = Math.exp(-0.5 * Math.pow(
        (reynolds - this.config.reynoldsCritical) / 8.5e4, 2
      ));

      // Oscillation déterministe basée sur la graine et la distance parcourue
      const phase = (seed % 17) * 0.7 + (2 * Math.PI / 11.5) * airPath;
      const amplitude = this.config.floatForceCoeff * spinGate * reGate * qArea;

      forces.float.set(
        0,
        amplitude * Math.cos(phase * 1.2) * 0.55,
        amplitude * Math.sin(phase) * 1.45
      );
    }

    // Force totale
    forces.total.copy(forces.drag).add(forces.magnus).add(forces.float);

    return forces;
  }

  /**
   * Calcule la gravité effective avec asymétrie gameplay
   * @param {number} height - Hauteur du ballon
   * @param {number} verticalVelocity - Vitesse verticale
   * @param {number} speed - Vitesse totale
   * @returns {number} Accélération gravitationnelle effective
   */
  computeEffectiveGravity(height, verticalVelocity, speed) {
    const g = PhysicsConfig.GRAVITY;

    // Smash descendant : gravité accentuée
    if (verticalVelocity <= -2.5 && speed >= 16.0) {
      return g.default * g.smashMultiplier;
    }

    // Passes hautes au sommet : hangtime (gravité allégée)
    if (height >= 2.55 && speed <= 12.5) {
      const apexGate = Math.exp(-0.22 * verticalVelocity * verticalVelocity);
      const scale = 1.0 - 0.15 * apexGate;
      return g.default * scale;
    }

    return g.default;
  }

  /**
   * Met à jour le temps interne pour les rafales de vent
   * @param {number} dt - Delta temps
   */
  update(dt) {
    this.windTime += dt;
  }
}

export default BallAerodynamics;
