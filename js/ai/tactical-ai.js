import { Vector3, MathUtils } from '../utils/math-utils.js';
import { PhysicsConfig } from '../config/physics-config.js';

/**
 * IA Tactique 2v2
 * Contrôle les joueurs non-humains avec :
 * - Prédiction de trajectory du ballon
 * - Attribution des rôles (réception, passe, attaque, contre, défense)
 * - Sélection tactique des frappes
 * - Coordination d'équipe
 */
export class TacticalAI {
  constructor(players, ball, forecast) {
    this.players = players; // Tableau de 4 joueurs
    this.ball = ball;
    this.forecast = forecast; // Objet de prédiction de trajectory

    this.netX = PhysicsConfig.COURT.netX;
    this.courtLength = PhysicsConfig.COURT.length;
    this.courtWidth = PhysicsConfig.COURT.width;
  }

  /**
   * Mise à jour de l'IA pour tous les joueurs non-humains
   * @param {number} dt - Delta temps
   * @param {Object} matchState - État du match { possessingTeam, touches, lastTouchPlayer }
   */
  update(dt, matchState) {
    const ballOnLeft = this.ball.position.x < this.netX;
    const landOnLeft = this.forecast.landingX < this.netX;

    this.players.forEach(player => {
      if (player.isHuman) return; // Skip le joueur humain

      const team = player.team;
      const mySide = team === 0;
      const partner = this.getPartner(player);

      // Détermine si la balle va venir de notre côté
      const ballComingToMySide = mySide
        ? (ballOnLeft || landOnLeft)
        : (!ballOnLeft || !landOnLeft);

      // Position de repos par défaut
      let targetX = mySide
        ? (player.id === 1 ? 6.2 : 3.0)
        : (player.id === 2 ? 9.4 : 13.0);
      let targetZ = (player.id % 2 === 1) ? 1.5 : -1.5;
      let sprint = false;
      let wantJump = false;
      let wantDive = false;

      if (!ballComingToMySide) {
        // ===== PHASE DÉFENSIVE =====
        const isBlocker = (team === 0) ? (player.id === 1) : (player.id === 2);

        if (isBlocker) {
          player.role = 'Contreur';
          targetX = mySide ? 7.35 : 8.65;
          targetZ = MathUtils.clamp(
            this.forecast.crossesNet ? this.forecast.netCrossZ : this.ball.position.z,
            -3.3, 3.3
          );

          // Saut au contre si la balle arrive haute près du filet
          if (player.onGround &&
              Math.abs(this.ball.position.x - this.netX) < 1.3 &&
              this.ball.position.y > 2.25 &&
              Math.abs(player.position.z - this.ball.position.z) < 0.85) {
            wantJump = true;
          }
        } else {
          player.role = 'Défenseur';
          targetX = mySide ? 3.2 : 12.8;
          targetZ = MathUtils.clamp(
            -Math.sign(this.ball.position.z || 1) * 1.6,
            -3.0, 3.0
          );
        }
      } else {
        // ===== PHASE OFFENSIVE =====
        const iTouchedLast = (matchState.possessingTeam === team &&
                              matchState.lastTouchPlayer === player.id);
        const touches = (matchState.possessingTeam === team) ? matchState.touches : 0;

        // Détermine qui doit jouer la balle
        let iShouldPlayBall = false;
        if (touches === 0) {
          const dSelf = Math.hypot(
            this.forecast.landingX - player.position.x,
            this.forecast.landingZ - player.position.z
          );
          const dPart = Math.hypot(
            this.forecast.landingX - partner.position.x,
            this.forecast.landingZ - partner.position.z
          );
          iShouldPlayBall = (dSelf <= dPart + 0.25);
        } else if (!iTouchedLast) {
          iShouldPlayBall = true;
        }

        if (iShouldPlayBall) {
          player.role = touches === 0 ? 'Réceptionneur' :
                       touches === 1 ? 'Passeur' : 'Attaquant';

          targetX = MathUtils.clamp(
            this.forecast.landingX,
            mySide ? 0.2 : 8.45,
            mySide ? 7.55 : 15.8
          );
          targetZ = MathUtils.clamp(this.forecast.landingZ, -4.2, 4.2);
          sprint = true;

          const distToTarget = Math.hypot(
            targetX - player.position.x,
            targetZ - player.position.z
          );

          // Plongeon d'urgence
          if (player.onGround && player.diveTimer <= 0 &&
              touches === 0 && distToTarget > 0.9 && distToTarget < 2.6 &&
              this.forecast.timeToLand < 0.42) {
            wantDive = true;
          }

          // Saut d'attaque en 3e touche
          if (player.onGround && touches >= 2 &&
              Math.abs(targetX - this.netX) < 2.3 &&
              this.ball.position.y > 2.2 &&
              distToTarget < 0.75 &&
              this.forecast.timeToLand < 0.65) {
            wantJump = true;
          }

          // Frappe lorsque le ballon est à portée
          const distBall = Math.hypot(
            this.ball.position.x - player.position.x,
            this.ball.position.z - player.position.z
          );
          const inHeight = this.ball.position.y >= 0.35 &&
                          this.ball.position.y <= (player.position.y + 2.35);

          if (player.hitCooldown <= 0 && distBall < 0.85 && inHeight &&
              (this.ball.velocity.y < 2.5 || touches >= 2)) {
            this.executeAIPhit(player, touches, partner, mySide);
          }
        } else {
          // Soutien / Appel de passe
          player.role = touches === 0 ? 'Montée Passe' : 'Appel Attaque';
          targetX = mySide ? 6.8 : 9.2;
          targetZ = MathUtils.clamp(
            -Math.sign(this.forecast.landingZ || 1) * 1.6,
            -2.4, 2.4
          );
        }
      }

      // Exécution du mouvement
      const target = new Vector3(targetX, 0, targetZ);

      if (wantDive && player.onGround && player.diveTimer <= 0) {
        const dir = new Vector3(targetX - player.position.x, 0, targetZ - player.position.z).normalize();
        player.dive(dir);
      } else if (wantJump && player.onGround && player.diveTimer <= 0) {
        player.jump();
      }

      player.moveTowards(target, sprint, dt);
    });
  }

  /**
   * Exécute une frappe de l'IA selon la situation
   */
  executeAIPhit(player, touches, partner, mySide) {
    const ball = this.ball;

    if (touches === 0) {
      // 1re touche -> Passe propre vers le partenaire près du filet
      const setX = mySide ? 6.6 : 9.4;
      const setZ = MathUtils.clamp(partner.position.z * 0.5, -2.2, 2.2);
      player.strike('pass', new Vector3(setX, 0, setZ), ball);
    } else if (touches === 1) {
      // 2e touche -> Passe haute pour l'attaque
      const atkX = mySide ? 7.05 : 8.95;
      const atkZ = MathUtils.clamp(partner.position.z, -2.5, 2.5);
      player.strike('set', new Vector3(atkX, 0, atkZ), ball);
    } else {
      // 3e touche -> Choix tactique
      const oppBlocker = this.players[mySide ? 2 : 1];
      const oppDef = this.players[mySide ? 3 : 0];
      const blockerClose = Math.abs(oppBlocker.position.z - ball.position.z) < 0.9;
      const defDeep = Math.abs(oppDef.position.x - this.netX) > 4.6;

      if (!player.onGround && ball.position.y > 2.35 && !blockerClose) {
        // Smash puissant
        const aimX = mySide ? 14.2 : 1.8;
        const aimZ = oppDef.position.z > 0 ? -2.8 : 2.8;
        player.strike('smash', new Vector3(aimX, 0, aimZ), ball);
      } else if (defDeep && ball.position.y > 1.85) {
        // Cut-shot court
        const aimX = mySide ? 10.2 : 5.8;
        const aimZ = ball.position.z > 0 ? -3.1 : 3.1;
        player.strike('cut', new Vector3(aimX, 0, aimZ), ball);
      } else {
        // Renvoi profond
        const aimX = mySide ? 13.8 : 2.2;
        const aimZ = (Math.random() - 0.5) * 5.6;
        player.strike(ball.position.y > 2.2 ? 'smash' : 'cut',
                      new Vector3(aimX, 0, aimZ), ball);
      }
    }
  }

  /**
   * Obtient le partenaire d'un joueur
   */
  getPartner(player) {
    return this.players.find(p => p !== player && p.team === player.team);
  }
}

export default TacticalAI;
