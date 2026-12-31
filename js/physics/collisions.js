import { PhysicsConfig } from '../config/physics-config.js';
import { Vector3, MathUtils } from '../utils/math-utils.js';

/**
 * Module de gestion des collisions pour le ballon de beach-volley
 * Gère :
 * - Collision avec le sol (sable)
 * - Collision avec le filet
 * - Collision avec les joueurs
 * - Détection de sortie des limites
 */
export class CollisionManager {
  constructor() {
    this.court = PhysicsConfig.COURT;
    this.ball = PhysicsConfig.BALL;
    this.bounce = PhysicsConfig.BOUNCE;
  }

  /**
   * Vérifie si le ballon est dans les limites du terrain
   * @param {Vector3} position - Position du ballon
   * @returns {boolean} True si dans les limites
   */
  isInBounds(position) {
    return position.x >= 0 &&
           position.x <= this.court.length &&
           Math.abs(position.z) <= this.court.width * 0.5;
  }

  /**
   * Détermine quel équipe marque le point
   * @param {Vector3} position - Position d'atterrissage du ballon
   * @returns {number} 0 pour équipe bleue (côté X < netX), 1 pour équipe corail
   */
  getScoringTeam(position) {
    if (!this.isInBounds(position)) {
      // Hors limites : le point va à l'équipe qui n'a pas touché la balle en dernier
      return -1; // À déterminer par le game manager
    }
    return position.x < this.court.netX ? 1 : 0;
  }

  /**
   * Résout la collision ballon ↔ sol (sable)
   * @param {Object} ballState - État du ballon { position, velocity }
   * @param {number} sandHeight - Hauteur du sable au point d'impact
   * @param {number} sandMoisture - Humidité du sable (0=sec, 1=humide)
   * @param {number} pressureBar - Pression interne du ballon
   * @returns {Object} Résultat de la collision { hit: boolean, restitution: number }
   */
  resolveGroundCollision(ballState, sandHeight, sandMoisture, pressureBar) {
    const pos = ballState.position;
    const vel = ballState.velocity;
    const radius = this.ball.radius;

    // Vérification de collision
    if (pos.y <= sandHeight + radius && vel.y < 0) {
      // Coefficient de restitution viscoélastique
      const pScale = 0.83 + ((pressureBar - 0.175) / 0.05) * this.bounce.pressureRestitutionScale;
      const sandRest = this.bounce.restitutionDry +
                       (this.bounce.restitutionWet - this.bounce.restitutionDry) * sandMoisture;
      const restitution = pScale * sandRest;

      // Réponse à l'impact
      pos.y = sandHeight + radius;
      vel.y = -vel.y * restitution;
      vel.x *= this.bounce.frictionCoeff;
      vel.z *= this.bounce.frictionCoeff;

      return {
        hit: true,
        restitution: restitution,
        impactSpeed: Math.abs(vel.y) / Math.max(restitution, 0.01),
        inBounds: this.isInBounds(pos),
        scoringTeam: this.getScoringTeam(pos),
      };
    }

    return { hit: false };
  }

  /**
   * Résout la collision ballon ↔ filet
   * @param {Object} ballState - État du ballon { position, velocity, prevPosition }
   * @returns {Object} Résultat de la collision
   */
  resolveNetCollision(ballState) {
    const pos = ballState.position;
    const prevPos = ballState.prevPosition;
    const vel = ballState.velocity;
    const radius = this.ball.radius;
    const net = this.court;

    // Vérification si le ballon est dans la zone vertically du filet
    if (pos.y >= net.netBottomY - radius && pos.y <= net.netTopY + radius &&
        Math.abs(pos.z) <= net.netLength * 0.5) {

      // Détection de franchissement du plan du filet
      const crossed = (prevPos.x - net.netX) * (pos.x - net.netX) <= 0;
      const nearNet = Math.abs(pos.x - net.netX) < radius;

      if (crossed || nearNet) {
        const isTopTape = pos.y >= net.netTopY - 0.08;

        if (isTopTape && pos.y > net.netTopY - 0.02) {
          // Impact sur la bande supérieure (let serve)
          // Le ballon accroche et gagne du topspin
          vel.y = Math.max(1.8, Math.abs(vel.y) * 0.55);
          vel.x *= 0.72;
          vel.z -= Math.sign(vel.x || 1) * 18.0 * 0.1; // Topspin

          return {
            hit: true,
            type: 'top_tape',
            effect: 'let_serve',
          };
        } else {
          // Impact dans les mailles du filet (poche de nylon)
          const side = prevPos.x < net.netX ? -1 : 1;
          const impactVx = vel.x;

          // Repositionnement du ballon
          pos.x = net.netX + side * (radius + 0.01);

          // Réponse physique : absorption d'énergie
          vel.x = -impactVx * 0.18;
          vel.y *= 0.55;
          vel.z *= 0.65;

          return {
            hit: true,
            type: 'net_mesh',
            effect: 'energy_absorption',
          };
        }
      }
    }

    return { hit: false };
  }

  /**
   * Vérifie la collision ballon ↔ joueur (capsule)
   * @param {Vector3} ballPos - Position du ballon
   * @param {Vector3} playerPos - Position du joueur (pieds)
   * @param {number} playerHeight - Hauteur du joueur
   * @param {number} playerRadius - Rayon de la capsule du joueur
   * @returns {Object} Résultat { hit: boolean, contactPoint: Vector3 }
   */
  checkPlayerCollision(ballPos, playerPos, playerHeight, playerRadius) {
    const radius = this.ball.radius;

    // Projection du ballon sur l'axe vertical du joueur
    const closestY = MathUtils.clamp(ballPos.y, playerPos.y, playerPos.y + playerHeight);
    const closestPoint = new Vector3(playerPos.x, closestY, playerPos.z);

    const distance = ballPos.distanceTo(closestPoint);
    const minDistance = radius + playerRadius;

    if (distance < minDistance) {
      return {
        hit: true,
        contactPoint: closestPoint,
        penetration: minDistance - distance,
        normal: ballPos.clone().sub(closestPoint).normalize(),
      };
    }

    return { hit: false };
  }

  /**
   * Détecte si le ballon a franchi le filet
   * @param {Vector3} prevPos - Position précédente
   * @param {Vector3} currPos - Position actuelle
   * @returns {Object} { crossed: boolean, direction: number }
   */
  detectNetCrossing(prevPos, currPos) {
    const netX = this.court.netX;
    const prevSide = prevPos.x < netX ? -1 : 1;
    const currSide = currPos.x < netX ? -1 : 1;

    if (prevSide !== currSide) {
      // interpolation pour trouver le point de croisement exact
      const t = (netX - prevPos.x) / (currPos.x - prevPos.x);
      const crossZ = prevPos.z + (currPos.z - prevPos.z) * t;
      const crossY = prevPos.y + (currPos.y - prevPos.y) * t;

      return {
        crossed: true,
        direction: currSide, // -1 : vers équipe bleue, +1 : vers équipe corail
        crossPoint: new Vector3(netX, crossY, crossZ),
        isLegal: crossY <= this.court.netTopY + this.ball.radius &&
                 Math.abs(crossZ) <= this.court.netLength * 0.5,
      };
    }

    return { crossed: false };
  }
}

export default CollisionManager;
