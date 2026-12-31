/**
 * Utilitaires mathématiques pour la physique 3D
 * Operations sur les vecteurs 3D et quaternions
 */

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }

  clone() {
    return new Vector3(this.x, this.y, this.z);
  }

  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }

  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    return this;
  }

  scale(s) {
    this.x *= s;
    this.y *= s;
    this.z *= s;
    return this;
  }

  divide(s) {
    this.x /= s;
    this.y /= s;
    this.z /= s;
    return this;
  }

  dot(v) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  cross(v) {
    const cx = this.y * v.z - this.z * v.y;
    const cy = this.z * v.x - this.x * v.z;
    const cz = this.x * v.y - this.y * v.x;
    return new Vector3(cx, cy, cz);
  }

  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  normalize() {
    const len = this.length();
    if (len > 1e-10) {
      this.divide(len);
    }
    return this;
  }

  distanceTo(v) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    const dz = this.z - v.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  lerp(v, alpha) {
    this.x += (v.x - this.x) * alpha;
    this.y += (v.y - this.y) * alpha;
    this.z += (v.z - this.z) * alpha;
    return this;
  }

  static add(a, b) {
    return new Vector3(a.x + b.x, a.y + b.y, a.z + b.z);
  }

  static sub(a, b) {
    return new Vector3(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  static scale(v, s) {
    return new Vector3(v.x * s, v.y * s, v.z * s);
  }

  static dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  static cross(a, b) {
    return new Vector3(
      a.y * b.z - a.z * b.y,
      a.z * b.x - a.x * b.z,
      a.x * b.y - a.y * b.x
    );
  }

  static distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}

/**
 * Utilitaires pour les quaternions (rotations 3D)
 */
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  static fromAxisAngle(axis, angle) {
    const halfAngle = angle * 0.5;
    const s = Math.sin(halfAngle);
    return new Quaternion(
      axis.x * s,
      axis.y * s,
      axis.z * s,
      Math.cos(halfAngle)
    );
  }

  static multiply(q1, q2) {
    return new Quaternion(
      q1.w * q2.x + q1.x * q2.w + q1.y * q2.z - q1.z * q2.y,
      q1.w * q2.y - q1.x * q2.z + q1.y * q2.w + q1.z * q2.x,
      q1.w * q2.z + q1.x * q2.y - q1.y * q2.x + q1.z * q2.w,
      q1.w * q2.w - q1.x * q2.x - q1.y * q2.y - q1.z * q2.z
    );
  }

  normalize() {
    const len = Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    if (len > 1e-10) {
      this.x /= len;
      this.y /= len;
      this.z /= len;
      this.w /= len;
    }
    return this;
  }

  slerp(q, t) {
    // Interpolation sphérique simplifiée
    let cosTheta = this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w;

    if (cosTheta < 0) {
      q = new Quaternion(-q.x, -q.y, -q.z, -q.w);
      cosTheta = -cosTheta;
    }

    if (cosTheta > 0.9995) {
      // Interpolation linéaire pour les quaternions proches
      this.x += (q.x - this.x) * t;
      this.y += (q.y - this.y) * t;
      this.z += (q.z - this.z) * t;
      this.w += (q.w - this.w) * t;
      return this.normalize();
    }

    const theta = Math.acos(cosTheta);
    const sinTheta = Math.sin(theta);
    const w1 = Math.sin((1 - t) * theta) / sinTheta;
    const w2 = Math.sin(t * theta) / sinTheta;

    this.x = this.x * w1 + q.x * w2;
    this.y = this.y * w1 + q.y * w2;
    this.z = this.z * w1 + q.z * w2;
    this.w = this.w * w1 + q.w * w2;
    return this;
  }
}

/**
 * Fonctions utilitaires diverses
 */
export const MathUtils = {
  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },

  lerp(a, b, t) {
    return a + (b - a) * t;
  },

  // Sigmoïde pour transitions smoothly
  sigmoid(x, midpoint, width) {
    const clamped = Math.max(-20, Math.min(20, (x - midpoint) / width));
    return 1.0 / (1.0 + Math.exp(-clamped));
  },

  // Interpolation smoothstep
  smoothstep(edge0, edge1, x) {
    const t = MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  },

  // Wrap angle to [-PI, PI]
  wrapAngle(angle) {
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
  },

  // Degrees to radians
  degToRad(degrees) {
    return degrees * Math.PI / 180;
  },

  // Radians to degrees
  radToDeg(radians) {
    return radians * 180 / Math.PI;
  },
};
