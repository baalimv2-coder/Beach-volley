# 🏐 Beach Volley 3D - Moteur Physique Complet

Jeu de beach-volley 3D 2v2 avec un moteur physique réaliste, IA tactique, sable déformable et décors 3D customisables. Développé en JavaScript ES6+ avec Three.js.

## ✨ Fonctionnalités

### 🏐 Physique du ballon (avancée)
- **Traînée quadratique** avec crise de Reynolds (transition laminaire/turbulent Cd 0.48 ↔ 0.17)
- **Effet Magnus saturé** pour les trajectoires avec topspin
- **Service flottant (float serve)** avec oscillation déterministe
- **Gravité asymétrique** : hangtime au sommet (0.85g), mordant sur smash (1.05g)
- **Rebond viscoélastique** couplé à la pression et l'humidité du sable
- **Champ de vent 3D** avec rafales oscillatoires
- **Prédiction de trajectory** sur 2 secondes

### 👥 Joueurs & Biomécanique
- 4 joueurs (2v2) : 1 humain + 3 IA
- Déplacement avec acceleration réaliste sur sable
- Saut avec rétention selon l'humidité
- Plongeon d'urgence
- Frappes multiples : smash, cut-shot, passe, passe haute, block
- Rig 3D articulé avec animations
- Anneau de sélection pour le joueur humain

### 🧠 IA Tactique 2v2
- Prédiction de trajectory avec oracle aérodynamique
- Attribution dynamique des rôles :
  - Réceptionneur / Passeur / Attaquant (phase offensive)
  - Contreur / Défenseur (phase défensive)
- Coordination d'équipe avec hystérésis
- Sélection tactique : smash vs cut-shot vs lob
- Plongeons d'urgence et sauts d'attaque

### 🏖️ Sable Déformable
- Heightfield dynamique 128×64
- Cratères d'impact avec **conservation du volume**
- Bourrelets de labourage directionnels
- Empreintes de pas des joueurs
- Relaxation d'avalanche vers l'angle de talus (34°-44°)
- Humidité et compacité variables
- Interpolation bilinéaire pour les collisions

### 🌴 Décors 3D Customisables
- **Océan animé** avec vagues procedurales
- **Ciel avec dégradé** shader personnalisé
- **Palmiers** avec tronc, feuilles et noix de coco
- **Rochers** en dodecaèdres
- **Nuages dynamiques** en mouvement
- **Système de lighting** : soleil directionnel avec ombres
- Personnalisation en temps réel :
  - Couleurs de l'océan et du ciel
  - Position du soleil
  - Activation/désactivation des éléments

### ⚙️ Live Tuning
- Gravité adjustable (7-12 m/s²)
- Vent latéral (-6 à +6 m/s)
- Pression du ballon (0.175-0.225 bar)
- Coefficient Magnus (0-0.6)
- Humidité du sable (0-100%)
- Reset du sable

## 📁 Structure du projet

```
Beach-volley/
├── index.html                    # Point d'entrée principal
├── README.md
├── .gitignore
└── js/
    ├── game-manager.js           # Orchestrateur principal du jeu
    ├── config/
    │   └── physics-config.js     # Constantes physiques centralisées
    ├── physics/
    │   ├── aerodynamics.js       # Module aérodynamique du ballon
    │   ├── collisions.js         # Gestion des collisions
    │   └── sand-system.js        # Sable déformable
    ├── entities/
    │   ├── ball.js               # Entité ballon avec physique
    │   ├── player.js             # Entité joueur avec biomécanique
    │   ├── player-renderer.js    # Renderer 3D des joueurs
    │   └── environment.js        # Décors 3D environnants
    ├── ai/
    │   └── tactical-ai.js        # IA tactique 2v2
    └── utils/
        └── math-utils.js         # Vecteurs, quaternions, helpers math
```

## 🚀 Démarrage

1. Clonez le repository
2. Servez le dossier via HTTP (les modules ES6 ne fonctionnent pas en `file://`) :
   ```bash
   python -m http.server 8000
   # ou
   npx serve
   ```
3. Ouvrez http://localhost:8000 dans votre navigateur
4. Cliquez sur "JOUER 2v2"

## 🎮 Contrôles

| Action | Contrôle |
|--------|----------|
| Se déplacer | `ZQSD` / `WASD` / Flèches |
| Sprint | `Shift` |
| Servir (lifté) | `Espace` ou `Clic Gauche` |
| Service flottant | `Clic Droit` |
| Sauter | `Espace` (en jeu) |
| Frapper (smash/passe) | `Clic Gauche` / `F` / `J` |
| Cut-shot / Plongeon | `Clic Droit` / `E` / `K` |
| Panel de tuning | `T` |
| Ratisser le sable | `R` |

## 🔬 Modèle physique

### Équations de force

```
F_tot = m·g + F_drag + F_magnus + F_float
```

### Traînée avec crise de Reynolds

```
F_drag = -½ ρ A C_d(Re, S) |v_rel| v_rel
```

Transition sigmoïde : `C_d ≈ 0.48` (laminaire) ↔ `C_d ≈ 0.17` (turbulent) à Re ≈ 2.2×10⁵

### Effet Magnus saturé

```
F_magnus = ½ ρ A C_L(S) |v_rel|² n_Magnus
C_L(S) = C_L,max · tanh(3.1 · S)
```

### Service flottant

Lorsque `|ω| < 6 rad/s` et Re proche de la critique :

```
F_float = A · sin(φ) · ẑ + A · cos(1.2φ) · ŷ
```

### Sable déformable

Conservation du volume :
- Cuvette négative : `ψ(u) = -depth · ½(1 + cos(πu))` pour u < 1
- Bourrelet positif avec ratio `W-/W+` pour annuler la dérive de volume
- Angle de talus : `tan(θcrit) = 0.6745 + 0.32·4w(1-w) - 0.12w²`

## ⚙️ Paramètres physiques

Tous les paramètres sont modifiables dans `js/config/physics-config.js` :

| Paramètre | Valeur | Unité |
|-----------|--------|-------|
| Masse ballon | 0.270 | kg |
| Rayon ballon | 0.105 | m |
| Pression ballon | 0.175-0.225 | bar |
| Gravité | 9.81 | m/s² |
| Densité air | 1.196 | kg/m³ |
| Fréquence simulation | 240 | Hz |
| Dimensions terrain | 16×8 | m |
| Hauteur filet | 2.43 | m |

## 🗺️ Roadmap

- [x] Module aérodynamique du ballon
- [x] Gestion des collisions (sol, filet)
- [x] Entité ballon avec physique complète
- [x] Entités joueurs avec biomécanique
- [x] IA tactique 2v2
- [x] Sable déformable
- [x] Décors 3D environnants
- [x] Live tuning
- [x] Renderer 3D des joueurs
- [ ] Instant replay
- [ ] Audio procédural
- [ ] Multijoueur (rollback netcode)
- [ ] Antennes avec physique
- [ ] Filet XPBD complet

## 📚 Références

Inspiré de la spécification technique "Moteur Physique 3D de Beach-Volley" (15 modules, C++20/UE5).

## 📄 Licence

MIT
