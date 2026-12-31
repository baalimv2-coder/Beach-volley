import { Vector3, MathUtils } from '../utils/math-utils.js';
import { PhysicsConfig } from '../config/physics-config.js';

/**
 * Système de sable déformable
 * Simule :
 * - Heightfield dynamique (grille de hauteurs)
 * - Cratères conservant le volume
 * - Bourrelets de labourage
 * - Avalanches vers l'angle de talus
 * - Humidité et compacité variables
 */
export class DeformableSand {
  constructor(width = 24, depth = 12, resolutionX = 128, resolutionZ = 64) {
    // Dimensions du terrain de sable
    this.width = width;   // X: -4 à 20 (terrain 16m + marges)
    this.depth = depth;   // Z: -6 à 6 (terrain 8m + marges)
    this.originX = -4;
    this.originZ = -6;

    // Résolution de la grille
    this.resX = resolutionX;
    this.resZ = resolutionZ;
    this.cellSizeX = this.width / this.resX;
    this.cellSizeZ = this.depth / this.resZ;

    // Heightfield (double buffer pour ping-pong)
    this.heightField = new Float32Array(this.resX * this.resZ);
    this.nextHeightField = new Float32Array(this.resX * this.resZ);
    this.compaction = new Float32Array(this.resX * this.resZ);
    this.moisture = new Float32Array(this.resX * this.resZ);

    // Paramètres physiques du sable
    this.baseHeight = 0;
    this.angleOfRepose = 34 * Math.PI / 180; // 34° pour sable sec
    this.defaultMoisture = 0.1;
    this.defaultCompaction = 0.2;

    // Initialisation
    this.reset();
  }

  /**
   * Réinitialise le sable à son état initial
   */
  reset() {
    this.heightField.fill(this.baseHeight);
    this.nextHeightField.fill(this.baseHeight);
    this.compaction.fill(this.defaultCompaction);
    this.moisture.fill(this.defaultMoisture);
  }

  /**
   * Convertit des coordonnées monde en indices de grille
   */
  worldToGrid(x, z) {
    const gx = Math.floor((x - this.originX) / this.cellSizeX);
    const gz = Math.floor((z - this.originZ) / this.cellSizeZ);
    return {
      gx: MathUtils.clamp(gx, 0, this.resX - 1),
      gz: MathUtils.clamp(gz, 0, this.resZ - 1),
    };
  }

  /**
   * Convertit des indices de grille en coordonnées monde
   */
  gridToWorld(gx, gz) {
    return {
      x: this.originX + (gx + 0.5) * this.cellSizeX,
      z: this.originZ + (gz + 0.5) * this.cellSizeZ,
    };
  }

  /**
   * Obtient la hauteur du sable à une position monde (interpolation bilinéaire)
   */
  getHeight(x, z) {
    const fx = (x - this.originX) / this.cellSizeX - 0.5;
    const fz = (z - this.originZ) / this.cellSizeZ - 0.5;

    const x0 = MathUtils.clamp(Math.floor(fx), 0, this.resX - 1);
    const z0 = MathUtils.clamp(Math.floor(fz), 0, this.resZ - 1);
    const x1 = MathUtils.clamp(x0 + 1, 0, this.resX - 1);
    const z1 = MathUtils.clamp(z0 + 1, 0, this.resZ - 1);

    const tx = MathUtils.clamp(fx - x0, 0, 1);
    const tz = MathUtils.clamp(fz - z0, 0, 1);

    const h00 = this.heightField[z0 * this.resX + x0];
    const h10 = this.heightField[z0 * this.resX + x1];
    const h01 = this.heightField[z1 * this.resX + x0];
    const h11 = this.heightField[z1 * this.resX + x1];

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;

    return h0 + (h1 - h0) * tz;
  }

  /**
   * Obtient l'humidité du sable à une position
   */
  getMoisture(x, z) {
    const { gx, gz } = this.worldToGrid(x, z);
    return this.moisture[gz * this.resX + gx];
  }

  /**
   * Obtient la compacité du sable à une position
   */
  getCompaction(x, z) {
    const { gx, gz } = this.worldToGrid(x, z);
    return this.compaction[gz * this.resX + gx];
  }

  /**
   * Crée un cratère d'impact (conservation du volume)
   * @param {Vector3} position - Position de l'impact
   * @param {number} radius - Rayon du cratère
   * @param {number} depth - Profondeur du cratère
   * @param {Vector3} velocity - Vitesse de l'impacteur (pour le bourrelet directionnel)
   */
  stampImpact(position, radius, depth, velocity = null) {
    const { gx: centerGx, gz: centerGz } = this.worldToGrid(position.x, position.z);
    const radiusCellsX = Math.ceil(radius / this.cellSizeX);
    const radiusCellsZ = Math.ceil(radius / this.cellSizeZ);

    // Calcul de la direction de labourage
    let dirX = 0, dirZ = 0;
    if (velocity) {
      const vLen = Math.hypot(velocity.x, velocity.z);
      if (vLen > 0.1) {
        dirX = velocity.x / vLen;
        dirZ = velocity.z / vLen;
      }
    }

    // Passe 1 : calcul du volume déplacé (cuvette négative)
    let volumeNegative = 0;
    const affectedCells = [];

    for (let dz = -radiusCellsZ; dz <= radiusCellsZ; dz++) {
      for (let dx = -radiusCellsX; dx <= radiusCellsX; dx++) {
        const gx = centerGx + dx;
        const gz = centerGz + dz;
        if (gx < 0 || gx >= this.resX || gz < 0 || gz >= this.resZ) continue;

        const worldPos = this.gridToWorld(gx, gz);
        const dist = Math.hypot(worldPos.x - position.x, worldPos.z - position.z);
        const u = dist / radius;

        if (u < 1.0) {
          // Cuvette : fonction en cosinus lisse
          const profile = -depth * 0.5 * (1 + Math.cos(Math.PI * u));
          const idx = gz * this.resX + gx;
          affectedCells.push({ idx, gx, gz, u, profile, dist, worldPos });
          volumeNegative += Math.abs(profile) * this.cellSizeX * this.cellSizeZ;
        }
      }
    }

    if (volumeNegative < 1e-6) return;

    // Passe 2 : bourrelet positif avec conservation du volume
    let volumePositive = 0;
    const rimCells = [];

    for (let dz = -radiusCellsZ * 2; dz <= radiusCellsZ * 2; dz++) {
      for (let dx = -radiusCellsX * 2; dx <= radiusCellsX * 2; dx++) {
        const gx = centerGx + dx;
        const gz = centerGz + dz;
        if (gx < 0 || gx >= this.resX || gz < 0 || gz >= this.resZ) continue;

        const worldPos = this.gridToWorld(gx, gz);
        const dist = Math.hypot(worldPos.x - position.x, worldPos.z - position.z);
        const u = dist / radius;

        if (u >= 1.0 && u <= 2.2) {
          // Bourrelet : gaussienne avec biais directionnel
          let directionalBias = 1.0;
          if (dirX !== 0 || dirZ !== 0) {
            const toCellX = (worldPos.x - position.x) / dist;
            const toCellZ = (worldPos.z - position.z) / dist;
            const dot = toCellX * dirX + toCellZ * dirZ;
            directionalBias = 1.0 + 0.5 * dot; // Plus de sable devant la direction
          }

          const profile = depth * 0.3 * Math.exp(-Math.pow((u - 1.5) / 0.5, 2)) * directionalBias;
          rimCells.push({ idx: gz * this.resX + gx, profile });
          volumePositive += profile * this.cellSizeX * this.cellSizeZ;
        }
      }
    }

    // Ajustement pour conserv'er le volume
    const volumeRatio = volumePositive > 1e-6 ? volumeNegative / volumePositive : 1.0;

    // Application des déformations
    affectedCells.forEach(cell => {
      this.nextHeightField[cell.idx] += cell.profile;
      // Compactage du fond du cratère
      this.compaction[cell.idx] = MathUtils.clamp(
        this.compaction[cell.idx] + 0.15 * (1 - cell.u), 0, 1
      );
    });

    rimCells.forEach(cell => {
      this.nextHeightField[cell.idx] += cell.profile * volumeRatio;
      // Ameublissement de la crête
      this.compaction[cell.idx] = MathUtils.clamp(
        this.compaction[cell.idx] - 0.1, 0, 1
      );
    });
  }

  /**
   * Empreinte de pas (plus petite que l'impact de ballon)
   */
  stampFootprint(position, velocity, weight = 1.0) {
    this.stampImpact(position, 0.18, 0.04 * weight, velocity);
  }

  /**
   * Relaxation d'avalanche granulaire
   * Fait glisser le sable vers l'angle de talus naturel
   */
  relaxAvalanche(iterations = 1) {
    for (let iter = 0; iter < iterations; iter++) {
      // Copie du heightfield courant
      this.nextHeightField.set(this.heightField);

      // Calcul de l'angle de talus critique selon l'humidité
      const avgMoisture = this.defaultMoisture;
      const tanCritical = 0.6745 + 0.32 * 4 * avgMoisture * (1 - avgMoisture) - 0.12 * avgMoisture * avgMoisture;

      for (let gz = 1; gz < this.resZ - 1; gz++) {
        for (let gx = 1; gx < this.resX - 1; gx++) {
          const idx = gz * this.resX + gx;
          const h = this.heightField[idx];

          // Vérification des 4 voisins
          const neighbors = [
            { idx: idx - 1, dh: h - this.heightField[idx - 1], dist: this.cellSizeX },
            { idx: idx + 1, dh: h - this.heightField[idx + 1], dist: this.cellSizeX },
            { idx: idx - this.resX, dh: h - this.heightField[idx - this.resX], dist: this.cellSizeZ },
            { idx: idx + this.resX, dh: h - this.heightField[idx + this.resX], dist: this.cellSizeZ },
          ];

          neighbors.forEach(n => {
            const slope = n.dh / n.dist;
            if (slope > tanCritical) {
              // Transfert de sable vers le voisin plus bas
              const transfer = (slope - tanCritical) * n.dist * 0.25;
              this.nextHeightField[idx] -= transfer;
              this.nextHeightField[n.idx] += transfer;
            }
          });
        }
      }

      // Swap des buffers
      const temp = this.heightField;
      this.heightField = this.nextHeightField;
      this.nextHeightField = temp;
    }
  }

  /**
   * Met à jour l'humidité globale du sable
   */
  setGlobalMoisture(moisture) {
    this.moisture.fill(MathUtils.clamp(moisture, 0, 1));
    this.defaultMoisture = moisture;
  }

  /**
   * Obtient les données du heightfield pour le rendu 3D
   */
  getHeightfieldData() {
    return {
      heights: this.heightField,
      compaction: this.compaction,
      moisture: this.moisture,
      resX: this.resX,
      resZ: this.resZ,
      originX: this.originX,
      originZ: this.originZ,
      cellSizeX: this.cellSizeX,
      cellSizeZ: this.cellSizeZ,
    };
  }

  /**
   * Étape de simulation du sable
   */
  step(dt) {
    // Relaxation périodique (avalanche)
    this.relaxAvalanche(1);
  }
}

export default DeformableSand;
