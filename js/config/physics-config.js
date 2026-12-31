/**
 * Configuration physique centralisée pour le jeu de Beach-Volley
 * Toutes les constantes sont en unités SI (mètres, kilogrammes, secondes)
 */
export const PhysicsConfig = {
  // ===== Constantes du ballon de beach-volley (règlement FIVB) =====
  BALL: {
    mass: 0.270,              // kg
    radius: 0.105,            // m
    inertia: (2/3) * 0.270 * 0.105 * 0.105, // kg·m² (coque sphérique mince)
    pressureMin: 0.175,       // bar
    pressureMax: 0.225,       // bar
    pressureDefault: 0.200,   // bar
  },

  // ===== Constantes de l'air =====
  AIR: {
    density: 1.196,           // kg/m³ (à 20°C, niveau de la mer)
    kinematicViscosity: 1.53e-5, // m²/s
  },

  // ===== Gravité =====
  GRAVITY: {
    default: 9.81,            // m/s²
    smashMultiplier: 1.05,    // Gravité accentuée sur smash descendant
    hangtimeMultiplier: 0.85, // Gravité allégée au sommet des passes hautes
  },

  // ===== Aérodynamique =====
  AERO: {
    // Coefficient de traînée
    dragCoeffSubcritical: 0.48,  // Régime laminaire (Re < Re_crit)
    dragCoeffSupercritical: 0.17, // Régime turbulent (Re > Re_crit)
    reynoldsCritical: 2.20e5,     // Nombre de Reynolds critique
    reynoldsTransitionWidth: 2.4e4, // Largeur de la transition

    // Effet Magnus
    magnusClMax: 0.36,            // Coefficient de portance Magnus max
    magnusSaturation: 3.1,        // Paramètre de saturation tanh

    // Service flottant (float serve)
    floatForceCoeff: 0.14,        // Coefficient de force flottante
    floatSpinThreshold: 6.0,      // Seuil de spin (rad/s) en dessous duquel le float serve est actif

    // Vent
    windDefault: { x: -0.6, z: 1.5 }, // m/s
    windGustAmplitude: 0.45,          // m/s
    windGustFrequency: 1.4,           // Hz
  },

  // ===== Rebond viscoélastique =====
  BOUNCE: {
    restitutionDry: 0.22,         // Sable sec
    restitutionWet: 0.58,         // Sable humide
    frictionCoeff: 0.68,          // Coefficient de friction tangentielle
    pressureRestitutionScale: 0.05, // Variation de restitution avec la pression
  },

  // ===== Terrain de jeu =====
  COURT: {
    length: 16.0,             // m (X: 0..16)
    width: 8.0,               // m (Z: -4..+4)
    netX: 8.0,                // Position X du filet
    netTopY: 2.43,            // Hauteur du haut du filet
    netBottomY: 1.43,         // Hauteur du bas du filet
    netLength: 8.5,           // Longueur du filet (dépasse les lignes latérales)
  },

  // ===== Simulation =====
  SIMULATION: {
    fixedDt: 1.0 / 240.0,     // Pas de temps fixe à 240 Hz
    maxFrameDt: 0.08,         // Delta max par frame (protection spiral of death)
    maxSubsteps: 8,           // Nombre max de substeps par frame
  },

  // ===== Joueurs =====
  PLAYER: {
    radius: 0.35,             // Rayon de collision (Capsule)
    height: 1.80,             // Hauteur totale
    moveSpeed: 4.4,           // Vitesse de déplacement normale (m/s)
    sprintSpeed: 5.6,         // Vitesse de sprint (m/s)
    jumpVelocity: 5.1,        // Vitesse initiale du saut (m/s)
    gravity: 9.81,            // Gravité appliquée aux joueurs
  },
};

// Export par défaut également pour compatibilité
export default PhysicsConfig;
