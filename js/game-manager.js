import { Ball } from '../entities/ball.js';
import { Player } from '../entities/player.js';
import { TacticalAI } from '../ai/tactical-ai.js';
import { DeformableSand } from '../physics/sand-system.js';
import { Vector3, MathUtils } from '../utils/math-utils.js';
import { PhysicsConfig } from '../config/physics-config.js';

/**
 * Game Manager
 * Orchestre toute la simulation :
 * - Gestion du match (score, phases, service)
 * - Coordination ballon / joueurs / IA / sable
 * - Arbitrage des points
 * - Prédiction de trajectory
 */
export class GameManager {
  constructor() {
    // Entités
    this.ball = new Ball();
    this.sand = new DeformableSand();

    // Joueurs (2v2)
    this.players = [
      new Player(0, 0, true),   // Humain équipeBleue
      new Player(1, 0, false),  // IA équipe Bleue
      new Player(2, 1, false),  // IA équipe Corail
      new Player(3, 1, false),  // IA équipe Corail
    ];

    // Prédiction de trajectory
    this.forecast = {
      landingX: 8,
      landingZ: 0,
      timeToLand: 1.0,
      crossesNet: false,
      netCrossZ: 0,
      timeToNet: 0,
    };

    // IA
    this.ai = new TacticalAI(this.players, this.ball, this.forecast);

    // État du match
    this.match = {
      started: false,
      phase: 'serve', // 'serve' | 'rally' | 'point_pause' | 'gameover'
      servingTeam: 0,
      score: [0, 0],
      possessingTeam: 0,
      touches: 0,
      lastTouchPlayer: -1,
      phaseTimer: 0,
      winScore: 11,
    };

    // Contrôles en attente
    this.pendingActions = {
      jump: false,
      primaryStrike: false,
      tacticalStrike: false,
    };

    // Temps de simulation
    this.simTime = 0;

    this.setupNextServe();
  }

  /**
   * Configure le prochain service
   */
  setupNextServe() {
    this.match.phase = 'serve';
    this.match.touches = 0;
    this.match.lastTouchPlayer = -1;
    this.match.possessingTeam = this.match.servingTeam;

    // Positions de départ
    const spawns = [
      { x: this.match.servingTeam === 0 ? 2.2 : 13.8, z: -1.4 },
      { x: 5.8, z: 1.4 },
      { x: 9.4, z: -1.2 },
      { x: this.match.servingTeam === 1 ? 13.8 : 2.2, z: 1.4 },
    ];

    this.players.forEach((p, i) => {
      p.reset(new Vector3(spawns[i].x, 0, spawns[i].z), p.team === 0 ? 0 : Math.PI);
    });

    // Ballon avec le serveur
    const server = this.players[this.match.servingTeam === 0 ? 0 : 3];
    this.ball.reset(new Vector3(
      server.position.x + (server.team === 0 ? 0.45 : -0.45),
      1.45,
      server.position.z
    ));

    // Reset du sable partiellement
    this.sand.reset();
  }

  /**
   * Lance le service
   */
  launchServe(isFloat = false) {
    const team = this.match.servingTeam;
    this.match.phase = 'rally';
    this.match.touches = 0;
    this.match.lastTouchPlayer = -1;
    this.match.possessingTeam = 1 - team;

    const server = this.players[team === 0 ? 0 : 3];
    const targetX = team === 0 ? (11.5 + Math.random() * 3.2) : (1.5 + Math.random() * 3.2);
    const targetZ = (Math.random() - 0.5) * 6.0;

    this.ball.position.y = 2.65;

    const flightTime = isFloat ? 1.08 : 0.86;
    const g = PhysicsConfig.GRAVITY.default * 0.96;
    const vx = (targetX - this.ball.position.x) / flightTime;
    const vz = (targetZ - this.ball.position.z) / flightTime;
    const vy = (0.15 - this.ball.position.y + 0.5 * g * flightTime * flightTime) / flightTime;

    const velocity = new Vector3(
      vx * (isFloat ? 1.0 : 1.08),
      vy + (isFloat ? 0.6 : 0.9),
      vz
    );

    const angularVel = isFloat
      ? new Vector3(0.2, 0.3, -0.3)
      : new Vector3(0, 0, (team === 0 ? -1 : 1) * 42);

    this.ball.launch(velocity, angularVel);
    server.animPose = 'spike';
    server.animTimer = 0.35;
  }

  /**
   * Attribue un point
   */
  awardPoint(winnerTeam, reason = '') {
    if (this.match.phase !== 'rally') return;

    this.match.score[winnerTeam]++;
    this.match.servingTeam = winnerTeam;
    this.match.phase = 'point_pause';
    this.match.phaseTimer = 1.5;

    console.log(`Point équipe ${winnerTeam === 0 ? 'Bleue' : 'Corail'} ! (${reason})`);
    console.log(`Score : ${this.match.score[0]} - ${this.match.score[1]}`);

    if (this.match.score[winnerTeam] >= this.match.winScore) {
      this.match.phase = 'gameover';
      console.log(`Victoire équipe ${winnerTeam === 0 ? 'Bleue' : 'Corail'} !`);
    }
  }

  /**
   * Met à jour la prédiction de trajectory du ballon
   */
  updateForecast() {
    if (!this.ball.isInPlay) return;

    const predicted = this.ball.predictTrajectory(2.0, 64);
    if (predicted.length === 0) return;

    const lastPoint = predicted[predicted.length - 1];
    this.forecast.landingX = lastPoint.x;
    this.forecast.landingZ = lastPoint.z;
    this.forecast.timeToLand = predicted.length / 64 * 2.0;

    // Détection du franchissement du filet
    this.forecast.crossesNet = false;
    for (let i = 1; i < predicted.length; i++) {
      const prev = predicted[i - 1];
      const curr = predicted[i];
      if ((prev.x - 8) * (curr.x - 8) <= 0) {
        this.forecast.crossesNet = true;
        const t = (8 - prev.x) / (curr.x - prev.x);
        this.forecast.netCrossZ = prev.z + (curr.z - prev.z) * t;
        this.forecast.timeToNet = i / 64 * 2.0;
        break;
      }
    }
  }

  /**
   * Traite les actions du joueur humain
   */
  processHumanInput(dt) {
    const human = this.players[0];

    if (this.match.phase === 'serve' && this.match.servingTeam === 0) {
      if (this.pendingActions.jump || this.pendingActions.primaryStrike) {
        this.launchServe(false);
        this.pendingActions.jump = false;
        this.pendingActions.primaryStrike = false;
      } else if (this.pendingActions.tacticalStrike) {
        this.launchServe(true);
        this.pendingActions.tacticalStrike = false;
      }
      return;
    }

    if (this.match.phase !== 'rally') return;

    // Movement du joueur humain (sera géré par les contrôles dans main.js)
    // Les actions de frappe
    if ((this.pendingActions.primaryStrike || this.pendingActions.tacticalStrike) &&
        human.canHitBall(this.ball)) {

      const touches = (this.match.possessingTeam === 0) ? this.match.touches : 0;
      const isAirborne = !human.onGround && this.ball.position.y > 1.95;

      if (isAirborne) {
        // En l'air : smash ou cut
        if (Math.abs(human.position.x - 8) < 1.1 &&
            this.match.possessingTeam === 1 &&
            this.ball.velocity.x < 0) {
          human.strike('block', new Vector3(11.0, 0, human.position.z), this.ball);
        } else if (this.pendingActions.tacticalStrike) {
          human.strike('cut', new Vector3(10.2, 0, human.position.z > 0 ? -3 : 3), this.ball);
        } else {
          human.strike('smash', new Vector3(13.8, 0, human.position.z > 0 ? -2.6 : 2.6), this.ball);
        }
      } else {
        // Au sol : passe ouset
        if (touches >= 2) {
          human.strike('cut', new Vector3(13.0, 0, 0), this.ball);
        } else {
          const partner = this.players[1];
          human.strike(
            touches === 0 ? 'pass' : 'set',
            new Vector3(6.8, 0, MathUtils.clamp(partner.position.z * 0.6, -2.2, 2.2)),
            this.ball
          );
        }
      }

      // Mise à jour du comptage des touches
      if (this.match.possessingTeam !== human.team) {
        this.match.possessingTeam = human.team;
        this.match.touches = 1;
      } else {
        this.match.touches++;
      }
      this.match.lastTouchPlayer = human.id;

      // Faute de 4e touche
      if (this.match.touches > 3) {
        this.awardPoint(1 - human.team, '4 touches');
      }
    }

    this.pendingActions.primaryStrike = false;
    this.pendingActions.tacticalStrike = false;
    this.pendingActions.jump = false;
  }

  /**
   * Étape principale de simulation
   * @param {number} dt - Delta temps fixe
   */
  step(dt) {
    this.simTime += dt;

    // Phase de service
    if (this.match.phase === 'serve') {
      if (this.match.servingTeam === 1) {
        // Service IA automatique après un délai
        this.match.phaseTimer -= dt;
        if (this.match.phaseTimer <= 0) {
          this.launchServe(Math.random() < 0.45);
          this.match.phaseTimer = 0.9;
        }
      }
      this.processHumanInput(dt);
      return;
    }

    // Phase de pause post-point
    if (this.match.phase === 'point_pause') {
      this.match.phaseTimer -= dt;
      if (this.match.phaseTimer <= 0) {
        this.setupNextServe();
      }
      return;
    }

    if (this.match.phase !== 'rally') return;

    // Sauvegarde des états précédents
    this.ball.savePreviousState();
    this.players.forEach(p => p.savePreviousState());

    // Actions du joueur humain
    this.processHumanInput(dt);

    // IA tactique
    this.updateForecast();
    this.ai.update(dt, {
      possessingTeam: this.match.possessingTeam,
      touches: this.match.touches,
      lastTouchPlayer: this.match.lastTouchPlayer,
    });

    // Physique des joueurs
    const bounds = [
      { minX: -2.5, maxX: 7.62, minZ: -5.2, maxZ: 5.2 }, // Équipe Bleue
      { minX: 8.38, maxX: 18.5, minZ: -5.2, maxZ: 5.2 }, // Équipe Corail
    ];

    this.players.forEach((p, i) => {
      const teamBounds = p.team === 0 ? bounds[0] : bounds[1];
      p.step(dt, teamBounds);

      // Empreintes de pas dans le sable
      if (p.onGround && Math.hypot(p.velocity.x, p.velocity.z) > 1.0) {
        const footPos = new Vector3(p.position.x, 0, p.position.z);
        this.sand.stampFootprint(footPos, p.velocity, 0.5);
      }
    });

    // Physique du ballon
    const sandHeight = this.sand.getHeight(this.ball.position.x, this.ball.position.z);
    const sandMoisture = this.sand.getMoisture(this.ball.position.x, this.ball.position.z);

    const result = this.ball.step(dt, this.simTime, {
      sandHeight,
      sandMoisture,
    });

    // Traitement des événements du ballon
    result.events.forEach(event => {
      if (event.type === 'ground_collision') {
        const data = event.data;

        // Impact dans le sable
        this.sand.stampImpact(
          this.ball.position,
          this.ball.radius * 1.35,
          0.08,
          this.ball.velocity
        );

        if (data.inBounds) {
          const winner = data.scoringTeam;
          this.awardPoint(winner, 'Dans le terrain');
        } else {
          const winner = 1 - this.match.possessingTeam;
          this.awardPoint(winner, 'Hors limites');
        }
      }

      if (event.type === 'net_collision') {
        console.log('Impact filet:', event.data.type);
      }
    });

    // Mise à jour du sable
    this.sand.step(dt);
  }

  /**
   * Démarre le match
   */
  start() {
    this.match.started = true;
    this.match.phaseTimer = 0.9;
    this.setupNextServe();
  }

  /**
   * Réinitialise le match
   */
  reset() {
    this.match.score = [0, 0];
    this.match.servingTeam = 0;
    this.match.phase = 'serve';
    this.sand.reset();
    this.setupNextServe();
  }

  /**
   * Definit une action en attente pour le joueur humain
   */
  queueAction(action) {
    if (action in this.pendingActions) {
      this.pendingActions[action] = true;
    }
  }

  /**
   * Obtient l'état complet pour le rendu
   */
  getRenderState(alpha) {
    return {
      ball: this.ball.getInterpolatedState(alpha),
      players: this.players.map(p => p.getInterpolatedState(alpha)),
      sand: this.sand.getHeightfieldData(),
      match: { ...this.match },
    };
  }

  /**
   * Obtient les informations de télémétrie
   */
  getTelemetry() {
    return {
      ball: this.ball.getTelemetry(),
      score: [...this.match.score],
      phase: this.match.phase,
      touches: this.match.touches,
      possessingTeam: this.match.possessingTeam,
      players: this.players.map(p => ({
        id: p.id,
        role: p.role,
        position: { x: p.position.x, y: p.position.y, z: p.position.z },
      })),
    };
  }
}

export default GameManager;
