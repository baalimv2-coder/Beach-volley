import { PhysicsConfig } from '../config/physics-config.js';
import { Vector3, Quaternion, MathUtils } from '../utils/math-utils.js';

/**
 * Entité Joueur avec biomécanique simplifiée
 * Gère :
 * - Déplacement au sol (sable)
 * - Saut
 * - Plongeon
 * - Frappes (smash, passe, manchette)
 * - Animation du rig
 */
export class Player {
  constructor(id, team, isHuman = false) {
    this.id = id;
    this.team = team; // 0 = Bleue, 1 = Corail
    this.isHuman = isHuman;

    // Position et mouvement
    this.position = new Vector3(0, 0, 0);
    this.previousPosition = this.position.clone();
    this.velocity = new Vector3(0, 0, 0);
    this.yaw = team === 0 ? 0 : Math.PI;

    // État physique
    this.onGround = true;
    this.diveTimer = 0;
    this.hitCooldown = 0;
    this.jumpVelocity = 0;

    // Propriétés
    this.radius = PhysicsConfig.PLAYER.radius;
    this.height = PhysicsConfig.PLAYER.height;
    this.moveSpeed = PhysicsConfig.PLAYER.moveSpeed;
    this.sprintSpeed = PhysicsConfig.PLAYER.sprintSpeed;

    // Animation
    this.animPose = 'idle'; // 'idle' | 'run' | 'jump' | 'dive' | 'spike' | 'pass' | 'set' | 'block'
    this.animTimer = 0;

    // Rôle tactique (pour l'IA)
    this.role = 'idle';

    // Rig 3D (sera attaché par le renderer)
    this.rig = null;
  }

  /**
   * Réinitialise le joueur à une position
   */
  reset(position, yaw = null) {
    this.position.copy(position);
    this.previousPosition.copy(position);
    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this.diveTimer = 0;
    this.hitCooldown = 0;
    this.animPose = 'idle';
    this.animTimer = 0;
    if (yaw !== null) this.yaw = yaw;
  }

  /**
   * Sauvegarde l'état pour l'interpolation
   */
  savePreviousState() {
    this.previousPosition.copy(this.position);
  }

  /**
   * Demande un saut
   */
  jump(sandMoisture = 0.1) {
    if (!this.onGround || this.diveTimer > 0) return false;

    const jumpRetention = 0.80 + 0.12 * sandMoisture;
    this.velocity.y = PhysicsConfig.PLAYER.jumpVelocity * jumpRetention;
    this.onGround = false;
    this.animPose = 'jump';
    this.animTimer = 0.5;
    return true;
  }

  /**
   * Demande un plongeon
   */
  dive(direction) {
    if (!this.onGround || this.diveTimer > 0) return false;

    this.diveTimer = 0.42;
    const diveSpeed = 6.2;
    this.velocity.x = direction.x * diveSpeed;
    this.velocity.z = direction.z * diveSpeed;
    this.animPose = 'dive';
    this.animTimer = 0.42;
    return true;
  }

  /**
   * Exécute une frappe sur le ballon
   * @param {string} type - 'smash' | 'pass' | 'set' | 'block' | 'cut'
   * @param {Vector3} targetPos - Position cible du ballon
   * @param {Ball} ball - Le ballon à frapper
   */
  strike(type, targetPos, ball) {
    if (this.hitCooldown > 0) return false;

    this.hitCooldown = 0.24;
    this.animTimer = 0.3;

    const ballPos = ball.position;
    const flightTime = this.getFlightTime(type);

    // Calcul balistique pour atteindre la cible
    const g = PhysicsConfig.GRAVITY.default * 0.96;
    const vx = (targetPos.x - ballPos.x) / flightTime;
    const vz = (targetPos.z - ballPos.z) / flightTime;
    const vy = (0.15 - ballPos.y + 0.5 * g * flightTime * flightTime) / flightTime;

    // Vitesse angulaire selon le type de frappe
    const dirSign = this.team === 0 ? 1 : -1;
    let angularVel = new Vector3(0, 0, 0);

    switch (type) {
      case 'smash':
        ball.velocity.set(vx * 1.12, Math.min(vy, -2.8), vz);
        angularVel.set(0, 0, -dirSign * 44); // Fort topspin
        this.animPose = 'spike';
        break;
      case 'cut':
        ball.velocity.set(vx, Math.max(vy, 1.8), vz);
        angularVel.set(0, targetPos.z > ballPos.z ? -26 : 26, -dirSign * 22);
        this.animPose = 'spike';
        break;
      case 'block':
        ball.velocity.set(dirSign * 8, -4.2, (Math.random() - 0.5) * 3);
        angularVel.set(0, 0, -dirSign * 28);
        this.animPose = 'block';
        break;
      case 'set':
        ball.velocity.set(vx, Math.max(5.8, vy + 1.6), vz);
        ball.angularVelocity.scale(0.1); // Extinction du spin
        this.animPose = 'set';
        break;
      case 'pass':
      default:
        ball.velocity.set(vx, Math.max(6.2, vy + 1.8), vz);
        ball.angularVelocity.scale(0.3);
        this.animPose = 'pass';
        break;
    }

    if (type !== 'set' && type !== 'pass') {
      ball.angularVelocity.copy(angularVel);
    }

    return true;
  }

  /**
   * Obtient le temps de vol selon le type de frappe
   */
  getFlightTime(type) {
    switch (type) {
      case 'smash': return 0.52 + Math.random() * 0.08;
      case 'cut': return 0.72;
      case 'block': return 0.4;
      case 'set': return 1.05;
      case 'pass': return 1.18;
      default: return 1.0;
    }
  }

  /**
   * Déplace le joueur vers une cible
   * @param {Vector3} target - Position cible
   * @param {boolean} sprint - Mode sprint
   * @param {number} dt - Delta temps
   * @param {number} sandMoisture - Humidité du sable
   */
  moveTowards(target, sprint = false, dt = 1/60, sandMoisture = 0.1) {
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    if (this.diveTimer > 0) {
      // Phase de plongeon : décélération
      this.diveTimer -= dt;
      this.velocity.x *= Math.max(0, 1 - 3.8 * dt);
      this.velocity.z *= Math.max(0, 1 - 3.8 * dt);
    } else {
      // Locomotion normale
      const moistureBoost = 0.88 + 0.16 * sandMoisture;
      const maxSpd = (sprint ? this.sprintSpeed : this.moveSpeed) * moistureBoost;

      let targetVx = 0;
      let targetVz = 0;
      if (dist > 0.08) {
        const factor = Math.min(1, dist / 0.35);
        targetVx = (dx / dist) * maxSpd * factor;
        targetVz = (dz / dist) * maxSpd * factor;
      }

      const accel = (this.onGround ? 26.0 : 5.0) * dt;
      this.velocity.x += MathUtils.clamp(targetVx - this.velocity.x, -accel, accel);
      this.velocity.z += MathUtils.clamp(targetVz - this.velocity.z, -accel, accel);
    }

    // Mise à jour de l'orientation
    const speedXZ = Math.hypot(this.velocity.x, this.velocity.z);
    if (speedXZ > 0.6) {
      const targetYaw = Math.atan2(-this.velocity.z, this.velocity.x);
      let dYaw = targetYaw - this.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.yaw += dYaw * Math.min(1, 14 * dt);
    }
  }

  /**
   * Étape de physique du joueur
   */
  step(dt, bounds = null) {
    this.savePreviousState();

    // Gravité si en l'air
    if (!this.onGround) {
      this.velocity.y -= PhysicsConfig.PLAYER.gravity * dt;
    }

    // Intégration des positions
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Collision avec le sol
    if (this.position.y <= 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.onGround = true;
      if (this.animPose === 'jump' || this.animPose === 'dive') {
        this.animPose = 'idle';
      }
    }

    // Bornes du terrain
    if (bounds) {
      this.position.x = MathUtils.clamp(this.position.x, bounds.minX, bounds.maxX);
      this.position.z = MathUtils.clamp(this.position.z, bounds.minZ, bounds.maxZ);
    }

    // Timers
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.animTimer > 0) {
      this.animTimer -= dt;
      if (this.animTimer <= 0 && this.animPose !== 'idle') {
        this.animPose = this.onGround ? 'idle' : 'jump';
      }
    }
  }

  /**
   * Obtient l'état interpolé pour le rendu
   */
  getInterpolatedState(alpha) {
    const t = MathUtils.clamp(alpha, 0, 1);
    return {
      position: new Vector3(
        this.previousPosition.x + (this.position.x - this.previousPosition.x) * t,
        this.previousPosition.y + (this.position.y - this.previousPosition.y) * t,
        this.previousPosition.z + (this.position.z - this.previousPosition.z) * t
      ),
      yaw: this.yaw,
      animPose: this.animPose,
      isDiving: this.diveTimer > 0,
    };
  }

  /**
   * Vérifie si le joueur peut frapper le ballon
   */
  canHitBall(ball) {
    if (this.hitCooldown > 0) return false;

    const distXZ = Math.hypot(ball.position.x - this.position.x, ball.position.z - this.position.z);
    const maxDist = 1.35;
    const minHeight = 0.25;
    const maxHeight = this.position.y + 2.45;

    return distXZ < maxDist &&
           ball.position.y >= minHeight &&
           ball.position.y <= maxHeight;
  }

  /**
   * Obtient la position de frappe optimale (mains)
   */
  getHitPosition() {
    const reach = this.animPose === 'spike' || this.animPose === 'block' ? 2.3 : 1.8;
    return new Vector3(
      this.position.x + Math.cos(this.yaw) * 0.3,
      this.position.y + reach,
      this.position.z + Math.sin(this.yaw) * 0.3
    );
  }
}

export default Player;
