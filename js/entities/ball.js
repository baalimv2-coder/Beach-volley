import { PhysicsConfig } from '../config/physics-config.js';
import { Vector3, Quaternion, MathUtils } from '../utils/math-utils.js';
import { BallAerodynamics } from '../physics/aerodynamics.js';
import { CollisionManager } from '../physics/collisions.js';

/**
 * Entité Ballon avec physique complète
 * Intègre :
 * - Aérodynamique (traînée, Magnus, float serve)
 * - Collisions (sol, filet, joueurs)
 * - Rotation quaternionique
 * - Intégration symplectique à 240 Hz
 */
export class Ball {
  constructor() {
    // État physique
    this.position = new Vector3(1.5, 2.0, 0.0);
    this.previousPosition = this.position.clone();
    this.velocity = new Vector3(0, 0, 0);
    this.angularVelocity = new Vector3(0, 0, 0);
    this.orientation = new Quaternion();
    this.previousOrientation = new Quaternion();

    // Propriétés physiques
    this.mass = PhysicsConfig.BALL.mass;
    this.radius = PhysicsConfig.BALL.radius;
    this.inertia = PhysicsConfig.BALL.inertia;
    this.pressureBar = PhysicsConfig.BALL.pressureDefault;

    // État de vol
    this.airPath = 0;
    this.seed = 1337;
    this.isInPlay = false;

    // Modules physiques
    this.aerodynamics = new BallAerodynamics();
    this.collisions = new CollisionManager();

    // Télémétrie
    this.lastForces = null;
    this.lastGravityMode = 'Nominale';
  }

  /**
   * Réinitialise le ballon à une position donnée
   * @param {Vector3} position - Position initiale
   */
  reset(position) {
    this.position.copy(position);
    this.previousPosition.copy(position);
    this.velocity.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.orientation = new Quaternion();
    this.previousOrientation = new Quaternion();
    this.airPath = 0;
    this.isInPlay = false;
  }

  /**
   * Lance le ballon avec une vitesse initiale
   * @param {Vector3} velocity - Vitesse initiale
   * @param {Vector3} angularVelocity - Vitesse angulaire initiale
   */
  launch(velocity, angularVelocity = new Vector3(0, 0, 0)) {
    this.velocity.copy(velocity);
    this.angularVelocity.copy(angularVelocity);
    this.isInPlay = true;
    this.seed++;
  }

  /**
   * Sauvegarde l'état pour l'interpolation de rendu
   */
  savePreviousState() {
    this.previousPosition.copy(this.position);
    this.previousOrientation = new Quaternion(
      this.orientation.x,
      this.orientation.y,
      this.orientation.z,
      this.orientation.w
    );
  }

  /**
   * Étape de physique à pas fixe (240 Hz)
   * @param {number} dt - Delta temps fixe (1/240 s)
   * @param {number} time - Temps de simulation global
   * @param {Object} environment - Environnement { sandHeight, sandMoisture }
   * @returns {Object} Événements de collision
   */
  step(dt, time, environment = {}) {
    if (!this.isInPlay) return { events: [] };

    this.savePreviousState();

    const events = [];
    const sandHeight = environment.sandHeight ?? 0;
    const sandMoisture = environment.sandMoisture ?? 0.1;

    // ===== 1. Calcul des forces aérodynamiques =====
    const forces = this.aerodynamics.computeForces(
      this.position,
      this.velocity,
      this.angularVelocity,
      this.airPath,
      this.seed,
      time
    );
    this.lastForces = forces;

    // ===== 2. Gravité effective =====
    const speed = this.velocity.length();
    const gravity = this.aerodynamics.computeEffectiveGravity(
      this.position.y,
      this.velocity.y,
      speed
    );

    // Détection du mode gravité pour télémétrie
    if (this.velocity.y <= -2.5 && speed >= 16.0) {
      this.lastGravityMode = 'Smash (1.05g)';
    } else if (this.position.y >= 2.55 && speed <= 12.5) {
      this.lastGravityMode = 'Hangtime (0.85g)';
    } else {
      this.lastGravityMode = 'Nominale';
    }

    // ===== 3. Intégration symplectique d'Euler =====
    // Mise à jour des vitesses AVANT les positions
    const accel = new Vector3(
      (forces.total.x) / this.mass,
      (forces.total.y) / this.mass - gravity,
      (forces.total.z) / this.mass
    );

    this.velocity.x += accel.x * dt;
    this.velocity.y += accel.y * dt;
    this.velocity.z += accel.z * dt;

    // Avance des positions
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    // Distance parcourue dans l'air
    this.airPath += speed * dt;

    // ===== 4. Amortissement du spin =====
    const spinDecay = Math.max(0, 1 - 0.14 * dt);
    this.angularVelocity.scale(spinDecay);

    // ===== 5. Intégration de la rotation (quaternion) =====
    const omegaMag = this.angularVelocity.length();
    if (omegaMag > 1e-4) {
      const axis = new Vector3(
        this.angularVelocity.x / omegaMag,
        this.angularVelocity.y / omegaMag,
        this.angularVelocity.z / omegaMag
      );
      const deltaQ = Quaternion.fromAxisAngle(axis, omegaMag * dt);
      this.orientation = Quaternion.multiply(deltaQ, this.orientation).normalize();
    }

    // ===== 6. Détection de franchissement du filet =====
    const netCrossing = this.collisions.detectNetCrossing(
      this.previousPosition,
      this.position
    );
    if (netCrossing.crossed) {
      events.push({ type: 'net_crossing', data: netCrossing });
    }

    // ===== 7. Collision avec le filet =====
    const netCollision = this.collisions.resolveNetCollision({
      position: this.position,
      previousPosition: this.previousPosition,
      velocity: this.velocity,
    });
    if (netCollision.hit) {
      events.push({ type: 'net_collision', data: netCollision });
    }

    // ===== 8. Collision avec le sol =====
    const groundCollision = this.collisions.resolveGroundCollision(
      { position: this.position, velocity: this.velocity },
      sandHeight,
      sandMoisture,
      this.pressureBar
    );
    if (groundCollision.hit) {
      events.push({ type: 'ground_collision', data: groundCollision });
      this.isInPlay = false; // Le ballon est mort après toucher le sol
    }

    // ===== 9. Vérification des limites =====
    if (this.position.y < -1.0) {
      // Ballon tombé hors du monde
      events.push({ type: 'out_of_bounds', data: { reason: 'fell_below_world' } });
      this.isInPlay = false;
    }

    // Mise à jour du module aérodynamique
    this.aerodynamics.update(dt);

    return { events };
  }

  /**
   * Obtient l'état interpolé pour le rendu
   * @param {number} alpha - Facteur d'interpolation [0,1]
   * @returns {Object} État interpolé
   */
  getInterpolatedState(alpha) {
    const t = MathUtils.clamp(alpha, 0, 1);

    return {
      position: new Vector3(
        this.previousPosition.x + (this.position.x - this.previousPosition.x) * t,
        this.previousPosition.y + (this.position.y - this.previousPosition.y) * t,
        this.previousPosition.z + (this.position.z - this.previousPosition.z) * t
      ),
      orientation: new Quaternion(
        this.previousOrientation.x +
        (this.orientation.x - this.previousOrientation.x) * t,
        this.previousOrientation.y +
        (this.orientation.y - this.previousOrientation.y) * t,
        this.previousOrientation.z +
        (this.orientation.z - this.previousOrientation.z) * t,
        this.previousOrientation.w +
        (this.orientation.w - this.previousOrientation.w) * t
      ).normalize(),
    };
  }

  /**
   * Prédit la trajectory du ballon sur une durée donnée
   * @param {number} duration - Durée de prédiction (secondes)
   * @param {number} steps - Nombre de pas de prédiction
   * @returns {Array<Vector3>} Points de la trajectory prédite
   */
  predictTrajectory(duration = 2.0, steps = 64) {
    const points = [];
    const dt = duration / steps;

    // Copie de l'état actuel pour la simulation
    const simPos = this.position.clone();
    const simVel = this.velocity.clone();
    const simOmega = this.angularVelocity.clone();
    let simAirPath = this.airPath;

    for (let i = 0; i < steps; i++) {
      points.push(simPos.clone());

      const forces = this.aerodynamics.computeForces(
        simPos, simVel, simOmega, simAirPath, this.seed, i * dt
      );

      const speed = simVel.length();
      const gravity = this.aerodynamics.computeEffectiveGravity(
        simPos.y, simVel.y, speed
      );

      simVel.x += (forces.total.x / this.mass) * dt;
      simVel.y += (forces.total.y / this.mass - gravity) * dt;
      simVel.z += (forces.total.z / this.mass) * dt;

      simPos.x += simVel.x * dt;
      simPos.y += simVel.y * dt;
      simPos.z += simVel.z * dt;

      simAirPath += speed * dt;

      // Arrêt si le ballon touche le sol
      if (simPos.y <= this.radius) {
        points.push(new Vector3(simPos.x, this.radius, simPos.z));
        break;
      }
    }

    return points;
  }

  /**
   * Calcule les informations de télémétrie
   * @returns {Object} Données de télémétrie
   */
  getTelemetry() {
    const speed = this.velocity.length();
    const omegaMag = this.angularVelocity.length();

    return {
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      velocity: { x: this.velocity.x, y: this.velocity.y, z: this.velocity.z },
      speed: speed,
      speedKmh: speed * 3.6,
      angularVelocity: omegaMag,
      airPath: this.airPath,
      gravityMode: this.lastGravityMode,
      reynolds: this.lastForces?.reynolds ?? 0,
      dragCoeff: this.lastForces?.dragCoeff ?? 0.48,
      magnusCoeff: this.lastForces?.magnusCoeff ?? 0,
      spinRatio: this.lastForces?.spinRatio ?? 0,
      isInPlay: this.isInPlay,
    };
  }
}

export default Ball;
