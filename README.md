# 🏐 Beach Volley 3D - Moteur Physique Modulaire

Jeu de beach-volley 3D avec un moteur physique réaliste et modulaire, développé en JavaScript ES6+ avec Three.js.

## ✨ Fonctionnalités

### Physique du ballon (prioritaire)
- **Traînée quadratique** avec crise de Reynolds (transition laminaire/turbulent)
- **Effet Magnus saturé** pour les trajectoires avec topspin
- **Service flottant (float serve)** avec oscillation déterministe
- **Gravité asymétrique** : hangtime au sommet, mordant sur smash
- **Rebond viscoélastique** couplé à la pression et l'humidité du sable
- **Champ de vent 3D** avec rafales oscillatoires

### Architecture modulaire
- Configuration centralisée (`js/config/`)
- Modules physique séparés (`js/physics/`)
- Entités encapsulées (`js/entities/`)
- Utilitaires mathématiques réutilisables (`js/utils/`)

### Simulation
- Pas de temps fixe à **240 Hz** avec interpolation de rendu
- Intégration symplectique d'Euler
- Rotation quaternionique
- Prédiction de trajectory
- Télémétrie en temps réel

## 📁 Structure du projet

```
Beach-volley/
├── index.html              # Point d'entrée principal
├── css/
│   └── style.css           # Styles (optionnel)
└── js/
    ├── main.js             # Point d'entrée JS (optionnel)
    ├── config/
    │   └── physics-config.js   # Constantes physiques centralisées
    ├── physics/
    │   ├── aerodynamics.js     # Module aérodynamique du ballon
    │   └── collisions.js       # Gestion des collisions
    ├── entities/
    │   ├── ball.js             # Entité ballon avec physique complète
    │   ├── player.js           # Entité joueur (à venir)
    │   └── court.js            # Terrain et filet (à venir)
    ├── input/
    │   └── controls.js         # Gestion des contrôles (à venir)
    ├── ai/
    │   └── opponent.js         # IA adverse (à venir)
    └── utils/
        └── math-utils.js       # Vecteurs, quaternions, helpers math
```

## 🚀 Démarrage

1. Clonez le repository
2. Ouvrez `index.html` dans un navigateur moderne (Chrome, Firefox, Edge)
3. Cliquez sur "JOUER" pour commencer

> **Note** : Le jeu utilise des modules ES6, vous devez le servir via un serveur HTTP local ou ouvrir directement le fichier (certains navigateurs bloquent les modules en `file://`).

Pour un serveur local avec Python :
```bash
python -m http.server 8000
# Puis ouvrez http://localhost:8000
```

## 🎮 Contrôles

| Action | Contrôle |
|--------|----------|
| Servir (lifté) | `Espace` ou `Clic Gauche` |
| Service flottant | `Clic Droit` |
| Frapper le ballon | `Clic Gauche` / `F` / `J` |
| Sauter | `Espace` (en jeu) |

## 🔬 Modèle physique

### Équations de force

La force totale appliquée au ballon :

```
F_tot = m·g + F_drag + F_magnus + F_float
```

### Traînée (Drag)

```
F_drag = -½ ρ A C_d(Re, S) |v_rel| v_rel
```

Avec transition de Reynolds :
- `C_d ≈ 0.48` en régime laminaire (Re < 2.2×10⁵)
- `C_d ≈ 0.17` en régime turbulent (Re > 2.2×10⁵)

### Effet Magnus

```
F_magnus = ½ ρ A C_L(S) |v_rel|² n_Magnus
```

Avec saturation : `C_L(S) = C_L,max · tanh(3.1 · S)`

### Service flottant

Lorsque `|ω| < 6 rad/s` et Re proche de la critique, une force oscillatoire est appliquée :

```
F_float = A · sin(φ) · ĵ + A · cos(1.2φ) · k̂
```

## ⚙️ Paramètres physiques

Tous les paramètres sont modifiables dans `js/config/physics-config.js` :

- Masse du ballon : 0.270 kg
- Rayon : 0.105 m
- Pression : 0.175 - 0.225 bar
- Gravité : 9.81 m/s²
- Densité de l'air : 1.196 kg/m³

## 🗺️ Roadmap

- [x] Module aérodynamique du ballon
- [x] Gestion des collisions (sol, filet)
- [x] Entité ballon avec physique complète
- [x] Interface de télémétrie
- [ ] Entités joueurs avec biomécanique
- [ ] Sable déformable
- [ ] Filet XPBD
- [ ] IA tactique 2v2
- [ ] Instant replay
- [ ] Audio procédural
- [ ] Multijoueur (rollback netcode)

## 📚 Références

Basé sur la spécification technique "Moteur Physique 3D de Beach-Volley" (15 modules, C++20/UE5).

## 📄 Licence

MIT
