import type { ChemicalAtom, ChemicalBond, ChemicalBondType, ChemistryPayload } from '../types/math';

export interface ElementMetadata {
  symbol: string;
  name: string;
  atomicNumber: number;
  atomicMass: number; // g/mol (IUPAC standard atomic weights)
  cpkColor: string; // Standard CPK hex color
  strokeColor: string; // Contrasting outline for 2D white/light backgrounds
  textColor: string; // Contrasting label color on top of CPK circle
  covalentRadius: number; // Angstroms
  vdwRadius: number; // Angstroms
}

export const ELEMENT_DATA: Record<string, ElementMetadata> = {
  H: {
    symbol: 'H',
    name: 'Hidrógeno',
    atomicNumber: 1,
    atomicMass: 1.008,
    cpkColor: '#f8fafc',
    strokeColor: '#64748b',
    textColor: '#0f172a',
    covalentRadius: 0.31,
    vdwRadius: 1.2,
  },
  He: {
    symbol: 'He',
    name: 'Helio',
    atomicNumber: 2,
    atomicMass: 4.0026,
    cpkColor: '#d9ffff',
    strokeColor: '#0891b2',
    textColor: '#0f172a',
    covalentRadius: 0.28,
    vdwRadius: 1.4,
  },
  Li: {
    symbol: 'Li',
    name: 'Litio',
    atomicNumber: 3,
    atomicMass: 6.94,
    cpkColor: '#cc80ff',
    strokeColor: '#7e22ce',
    textColor: '#ffffff',
    covalentRadius: 1.28,
    vdwRadius: 1.82,
  },
  Be: {
    symbol: 'Be',
    name: 'Berilio',
    atomicNumber: 4,
    atomicMass: 9.0122,
    cpkColor: '#c2ff00',
    strokeColor: '#4d7c0f',
    textColor: '#0f172a',
    covalentRadius: 0.96,
    vdwRadius: 1.53,
  },
  B: {
    symbol: 'B',
    name: 'Boro',
    atomicNumber: 5,
    atomicMass: 10.81,
    cpkColor: '#ffb5b5',
    strokeColor: '#be123c',
    textColor: '#0f172a',
    covalentRadius: 0.84,
    vdwRadius: 1.92,
  },
  C: {
    symbol: 'C',
    name: 'Carbono',
    atomicNumber: 6,
    atomicMass: 12.011,
    cpkColor: '#334155',
    strokeColor: '#0f172a',
    textColor: '#ffffff',
    covalentRadius: 0.76,
    vdwRadius: 1.7,
  },
  N: {
    symbol: 'N',
    name: 'Nitrógeno',
    atomicNumber: 7,
    atomicMass: 14.007,
    cpkColor: '#2563eb',
    strokeColor: '#1d4ed8',
    textColor: '#ffffff',
    covalentRadius: 0.71,
    vdwRadius: 1.55,
  },
  O: {
    symbol: 'O',
    name: 'Oxígeno',
    atomicNumber: 8,
    atomicMass: 15.999,
    cpkColor: '#dc2626',
    strokeColor: '#991b1b',
    textColor: '#ffffff',
    covalentRadius: 0.66,
    vdwRadius: 1.52,
  },
  F: {
    symbol: 'F',
    name: 'Flúor',
    atomicNumber: 9,
    atomicMass: 18.998,
    cpkColor: '#22c55e',
    strokeColor: '#15803d',
    textColor: '#ffffff',
    covalentRadius: 0.57,
    vdwRadius: 1.47,
  },
  Ne: {
    symbol: 'Ne',
    name: 'Neón',
    atomicNumber: 10,
    atomicMass: 20.18,
    cpkColor: '#b3e3f5',
    strokeColor: '#0284c7',
    textColor: '#0f172a',
    covalentRadius: 0.58,
    vdwRadius: 1.54,
  },
  Na: {
    symbol: 'Na',
    name: 'Sodio',
    atomicNumber: 11,
    atomicMass: 22.99,
    cpkColor: '#7c3aed',
    strokeColor: '#5b21b6',
    textColor: '#ffffff',
    covalentRadius: 1.66,
    vdwRadius: 2.27,
  },
  Mg: {
    symbol: 'Mg',
    name: 'Magnesio',
    atomicNumber: 12,
    atomicMass: 24.305,
    cpkColor: '#16a34a',
    strokeColor: '#166534',
    textColor: '#ffffff',
    covalentRadius: 1.41,
    vdwRadius: 1.73,
  },
  Al: {
    symbol: 'Al',
    name: 'Aluminio',
    atomicNumber: 13,
    atomicMass: 26.982,
    cpkColor: '#94a3b8',
    strokeColor: '#475569',
    textColor: '#0f172a',
    covalentRadius: 1.21,
    vdwRadius: 1.84,
  },
  Si: {
    symbol: 'Si',
    name: 'Silicio',
    atomicNumber: 14,
    atomicMass: 28.085,
    cpkColor: '#d97706',
    strokeColor: '#92400e',
    textColor: '#ffffff',
    covalentRadius: 1.11,
    vdwRadius: 2.1,
  },
  P: {
    symbol: 'P',
    name: 'Fósforo',
    atomicNumber: 15,
    atomicMass: 30.974,
    cpkColor: '#ea580c',
    strokeColor: '#9a3412',
    textColor: '#ffffff',
    covalentRadius: 1.07,
    vdwRadius: 1.8,
  },
  S: {
    symbol: 'S',
    name: 'Azufre',
    atomicNumber: 16,
    atomicMass: 32.06,
    cpkColor: '#eab308',
    strokeColor: '#a16207',
    textColor: '#0f172a',
    covalentRadius: 1.05,
    vdwRadius: 1.8,
  },
  Cl: {
    symbol: 'Cl',
    name: 'Cloro',
    atomicNumber: 17,
    atomicMass: 35.45,
    cpkColor: '#16a34a',
    strokeColor: '#14532d',
    textColor: '#ffffff',
    covalentRadius: 1.02,
    vdwRadius: 1.75,
  },
  K: {
    symbol: 'K',
    name: 'Potasio',
    atomicNumber: 19,
    atomicMass: 39.098,
    cpkColor: '#9333ea',
    strokeColor: '#6b21a8',
    textColor: '#ffffff',
    covalentRadius: 2.03,
    vdwRadius: 2.75,
  },
  Ca: {
    symbol: 'Ca',
    name: 'Calcio',
    atomicNumber: 20,
    atomicMass: 40.078,
    cpkColor: '#15803d',
    strokeColor: '#14532d',
    textColor: '#ffffff',
    covalentRadius: 1.76,
    vdwRadius: 2.31,
  },
  Cr: {
    symbol: 'Cr',
    name: 'Cromo',
    atomicNumber: 24,
    atomicMass: 51.996,
    cpkColor: '#64748b',
    strokeColor: '#334155',
    textColor: '#ffffff',
    covalentRadius: 1.39,
    vdwRadius: 2.0,
  },
  Mn: {
    symbol: 'Mn',
    name: 'Manganeso',
    atomicNumber: 25,
    atomicMass: 54.938,
    cpkColor: '#9333ea',
    strokeColor: '#581c87',
    textColor: '#ffffff',
    covalentRadius: 1.39,
    vdwRadius: 2.0,
  },
  Fe: {
    symbol: 'Fe',
    name: 'Hierro',
    atomicNumber: 26,
    atomicMass: 55.845,
    cpkColor: '#c2410c',
    strokeColor: '#7c2d12',
    textColor: '#ffffff',
    covalentRadius: 1.32,
    vdwRadius: 2.0,
  },
  Cu: {
    symbol: 'Cu',
    name: 'Cobre',
    atomicNumber: 29,
    atomicMass: 63.546,
    cpkColor: '#b45309',
    strokeColor: '#78350f',
    textColor: '#ffffff',
    covalentRadius: 1.32,
    vdwRadius: 1.4,
  },
  Zn: {
    symbol: 'Zn',
    name: 'Zinc',
    atomicNumber: 30,
    atomicMass: 65.38,
    cpkColor: '#6366f1',
    strokeColor: '#4338ca',
    textColor: '#ffffff',
    covalentRadius: 1.22,
    vdwRadius: 1.39,
  },
  As: {
    symbol: 'As',
    name: 'Arsénico',
    atomicNumber: 33,
    atomicMass: 74.922,
    cpkColor: '#a855f7',
    strokeColor: '#6b21a8',
    textColor: '#ffffff',
    covalentRadius: 1.19,
    vdwRadius: 1.85,
  },
  Se: {
    symbol: 'Se',
    name: 'Selenio',
    atomicNumber: 34,
    atomicMass: 78.971,
    cpkColor: '#f59e0b',
    strokeColor: '#b45309',
    textColor: '#0f172a',
    covalentRadius: 1.2,
    vdwRadius: 1.9,
  },
  Br: {
    symbol: 'Br',
    name: 'Bromo',
    atomicNumber: 35,
    atomicMass: 79.904,
    cpkColor: '#991b1b',
    strokeColor: '#7f1d1d',
    textColor: '#ffffff',
    covalentRadius: 1.2,
    vdwRadius: 1.85,
  },
  Ag: {
    symbol: 'Ag',
    name: 'Plata',
    atomicNumber: 47,
    atomicMass: 107.87,
    cpkColor: '#cbd5e1',
    strokeColor: '#64748b',
    textColor: '#0f172a',
    covalentRadius: 1.45,
    vdwRadius: 1.72,
  },
  Sn: {
    symbol: 'Sn',
    name: 'Estaño',
    atomicNumber: 50,
    atomicMass: 118.71,
    cpkColor: '#64748b',
    strokeColor: '#334155',
    textColor: '#ffffff',
    covalentRadius: 1.39,
    vdwRadius: 2.17,
  },
  I: {
    symbol: 'I',
    name: 'Yodo',
    atomicNumber: 53,
    atomicMass: 126.9,
    cpkColor: '#7e22ce',
    strokeColor: '#581c87',
    textColor: '#ffffff',
    covalentRadius: 1.39,
    vdwRadius: 1.98,
  },
  Ba: {
    symbol: 'Ba',
    name: 'Bario',
    atomicNumber: 56,
    atomicMass: 137.33,
    cpkColor: '#15803d',
    strokeColor: '#14532d',
    textColor: '#ffffff',
    covalentRadius: 2.15,
    vdwRadius: 2.68,
  },
  Au: {
    symbol: 'Au',
    name: 'Oro',
    atomicNumber: 79,
    atomicMass: 196.97,
    cpkColor: '#f59e0b',
    strokeColor: '#b45309',
    textColor: '#0f172a',
    covalentRadius: 1.36,
    vdwRadius: 1.66,
  },
  Hg: {
    symbol: 'Hg',
    name: 'Mercurio',
    atomicNumber: 80,
    atomicMass: 200.59,
    cpkColor: '#94a3b8',
    strokeColor: '#475569',
    textColor: '#0f172a',
    covalentRadius: 1.32,
    vdwRadius: 1.55,
  },
  Pb: {
    symbol: 'Pb',
    name: 'Plomo',
    atomicNumber: 82,
    atomicMass: 207.2,
    cpkColor: '#475569',
    strokeColor: '#1e293b',
    textColor: '#ffffff',
    covalentRadius: 1.46,
    vdwRadius: 2.02,
  },
};

export function normalizeElementSymbol(raw: string): string {
  const cleaned = (raw || '').trim().replace(/[^a-zA-Z]/g, '');
  if (!cleaned) return 'C';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

export function getElementMeta(rawSymbol: string): ElementMetadata {
  const symbol = normalizeElementSymbol(rawSymbol);
  const found = ELEMENT_DATA[symbol];
  if (found) return found;
  return {
    symbol,
    name: symbol,
    atomicNumber: 0,
    atomicMass: 0,
    cpkColor: '#db2777',
    strokeColor: '#9d174d',
    textColor: '#ffffff',
    covalentRadius: 1.0,
    vdwRadius: 1.7,
  };
}

export function computeMolarMass(atoms: ChemicalAtom[]): number | null {
  if (!atoms.length) return null;
  let total = 0;
  for (const atom of atoms) {
    const meta = getElementMeta(atom.elemento);
    if (meta.atomicMass <= 0) return null;
    total += meta.atomicMass;
  }
  return Math.round(total * 1000) / 1000;
}

export function formatFormulaUnicode(formula: string): string {
  const subMap: Record<string, string> = {
    '0': '₀',
    '1': '₁',
    '2': '₂',
    '3': '₃',
    '4': '₄',
    '5': '₅',
    '6': '₆',
    '7': '₇',
    '8': '₈',
    '9': '₉',
  };
  return formula.replace(/([A-Za-z)\]])(\d+)/g, (_, prefix: string, digits: string) => {
    const sub = digits
      .split('')
      .map((d) => subMap[d] ?? d)
      .join('');
    return `${prefix}${sub}`;
  });
}

export function formatFormalCharge(charge?: number): string {
  if (!charge || charge === 0) return '';
  const abs = Math.abs(charge);
  const sign = charge > 0 ? '+' : '−';
  return abs === 1 ? sign : `${abs}${sign}`;
}

export interface NormalizedMoleculeResult {
  molecule: ChemistryPayload;
  molarMass: number | null;
  was2dRelaxed: boolean;
  was3dRelaxed: boolean;
}

function targetBondLength3D(elA: string, elB: string, order: number, bondType: ChemicalBondType): number {
  const a = getElementMeta(elA);
  const b = getElementMeta(elB);
  const base = a.covalentRadius + b.covalentRadius;
  if (bondType === 'ionico') return Math.max(2.0, base * 1.12);
  if (bondType === 'aromatico') return base * 0.92;
  if (order === 3) return base * 0.79;
  if (order === 2) return base * 0.88;
  return Math.max(0.95, base);
}

function centerAtoms(atoms: ChemicalAtom[]): void {
  if (!atoms.length) return;
  let cx2 = 0;
  let cy2 = 0;
  let cx3 = 0;
  let cy3 = 0;
  let cz3 = 0;
  for (const a of atoms) {
    cx2 += a.x2d;
    cy2 += a.y2d;
    cx3 += a.x3d;
    cy3 += a.y3d;
    cz3 += a.z3d;
  }
  const n = atoms.length;
  cx2 /= n;
  cy2 /= n;
  cx3 /= n;
  cy3 /= n;
  cz3 /= n;
  for (const a of atoms) {
    a.x2d -= cx2;
    a.y2d -= cy2;
    a.x3d -= cx3;
    a.y3d -= cy3;
    a.z3d -= cz3;
  }
}

function needs2DRelaxation(atoms: ChemicalAtom[], bonds: ChemicalBond[]): boolean {
  if (atoms.length <= 1) return false;
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const dx = atoms[i].x2d - atoms[j].x2d;
      const dy = atoms[i].y2d - atoms[j].y2d;
      const dist = Math.hypot(dx, dy);
      if (!Number.isFinite(dist) || dist < 0.55) return true;
    }
  }
  const byId = new Map(atoms.map((a) => [a.id, a]));
  for (const b of bonds) {
    const a = byId.get(b.origen);
    const c = byId.get(b.destino);
    if (!a || !c) continue;
    const d = Math.hypot(a.x2d - c.x2d, a.y2d - c.y2d);
    if (d < 0.5 || d > 5.0) return true;
  }
  return false;
}

function relax2D(atoms: ChemicalAtom[], bonds: ChemicalBond[]): void {
  const n = atoms.length;
  if (n <= 1) return;

  // Deterministic initial kick if atoms are collapsed at origin
  let maxExtent = 0;
  for (const a of atoms) {
    maxExtent = Math.max(maxExtent, Math.hypot(a.x2d, a.y2d));
  }
  if (maxExtent < 0.25) {
    const radius = Math.max(1.2, n * 0.35);
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2;
      atoms[i].x2d = Math.cos(angle) * radius;
      atoms[i].y2d = Math.sin(angle) * radius;
    }
  }

  const indexById = new Map(atoms.map((a, idx) => [a.id, idx]));
  const targetLen = 1.55;
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);

  for (let iter = 0; iter < 140; iter++) {
    fx.fill(0);
    fy.fill(0);

    // Pairwise Coulomb-like repulsion
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = atoms[i].x2d - atoms[j].x2d;
        let dy = atoms[i].y2d - atoms[j].y2d;
        let dist = Math.hypot(dx, dy);
        if (dist < 1e-4) {
          const angle = ((i * 7 + j * 13) % 360) * (Math.PI / 180);
          dx = Math.cos(angle) * 0.05;
          dy = Math.sin(angle) * 0.05;
          dist = 0.05;
        }
        const rep = 1.25 / (dist * dist + 0.12);
        const ux = dx / dist;
        const uy = dy / dist;
        fx[i] += ux * rep;
        fy[i] += uy * rep;
        fx[j] -= ux * rep;
        fy[j] -= uy * rep;
      }
    }

    // Hooke spring attraction/restoration along bonds
    for (const bond of bonds) {
      const i = indexById.get(bond.origen);
      const j = indexById.get(bond.destino);
      if (i === undefined || j === undefined) continue;
      const dx = atoms[j].x2d - atoms[i].x2d;
      const dy = atoms[j].y2d - atoms[i].y2d;
      const dist = Math.max(1e-4, Math.hypot(dx, dy));
      const force = 3.2 * (dist - targetLen);
      const ux = dx / dist;
      const uy = dy / dist;
      fx[i] += ux * force;
      fy[i] += uy * force;
      fx[j] -= ux * force;
      fy[j] -= uy * force;
    }

    const step = 0.06 * (1 - iter / 180);
    for (let i = 0; i < n; i++) {
      const mag = Math.hypot(fx[i], fy[i]);
      const clamp = Math.min(mag * step, 0.35);
      if (mag > 1e-6) {
        atoms[i].x2d += (fx[i] / mag) * clamp;
        atoms[i].y2d += (fy[i] / mag) * clamp;
      }
    }
  }

  centerAtoms(atoms);
}

function needs3DRelaxation(atoms: ChemicalAtom[], bonds: ChemicalBond[], geometryLabel: string): boolean {
  if (atoms.length <= 1) return false;
  let maxAbsZ = 0;
  for (let i = 0; i < atoms.length; i++) {
    maxAbsZ = Math.max(maxAbsZ, Math.abs(atoms[i].z3d));
    for (let j = i + 1; j < atoms.length; j++) {
      const d = Math.hypot(
        atoms[i].x3d - atoms[j].x3d,
        atoms[i].y3d - atoms[j].y3d,
        atoms[i].z3d - atoms[j].z3d
      );
      if (!Number.isFinite(d) || d < 0.48) return true;
    }
  }

  const byId = new Map(atoms.map((a) => [a.id, a]));
  const degree = new Map<number, number>();
  for (const b of bonds) {
    degree.set(b.origen, (degree.get(b.origen) ?? 0) + 1);
    degree.set(b.destino, (degree.get(b.destino) ?? 0) + 1);
    const a = byId.get(b.origen);
    const c = byId.get(b.destino);
    if (!a || !c) continue;
    const d = Math.hypot(a.x3d - c.x3d, a.y3d - c.y3d, a.z3d - c.z3d);
    const target = targetBondLength3D(a.elemento, c.elemento, b.orden, b.tipo ?? 'covalente');
    if (d < target * 0.45 || d > target * 2.4) return true;
  }

  // If geometry mentions tetrahedral/pyramidal/octahedral or any atom has 4+ neighbors, flat z=0 is broken
  const lowerGeom = geometryLabel.toLowerCase();
  const expects3DDepth =
    /tetra|piramid|octa|bipiramid/.test(lowerGeom) ||
    Array.from(degree.values()).some((deg) => deg >= 4);
  if (expects3DDepth && maxAbsZ < 0.08 && atoms.length >= 4) {
    return true;
  }

  return false;
}

function relax3D(atoms: ChemicalAtom[], bonds: ChemicalBond[]): void {
  const n = atoms.length;
  if (n <= 1) return;

  // Deterministic initialization / z-breaking when degenerate or planar-collapsed
  let max3D = 0;
  let maxZ = 0;
  for (const a of atoms) {
    max3D = Math.max(max3D, Math.hypot(a.x3d, a.y3d, a.z3d));
    maxZ = Math.max(maxZ, Math.abs(a.z3d));
  }

  if (max3D < 0.25) {
    for (let i = 0; i < n; i++) {
      // Golden spiral deterministic points on sphere
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963229728653;
      const scale = 1.4;
      atoms[i].x3d = Math.cos(theta) * r * scale;
      atoms[i].y3d = y * scale;
      atoms[i].z3d = Math.sin(theta) * r * scale;
    }
  } else if (maxZ < 0.08 && n >= 4) {
    for (let i = 0; i < n; i++) {
      atoms[i].z3d += ((i % 2 === 0 ? 1 : -1) * ((i % 3) + 1)) * 0.22;
    }
  }

  const indexById = new Map(atoms.map((a, idx) => [a.id, idx]));
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const fz = new Float64Array(n);

  // Build adjacency for 1-3 VSEPR angular separation
  const neighbors: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    const i = indexById.get(b.origen);
    const j = indexById.get(b.destino);
    if (i !== undefined && j !== undefined) {
      neighbors[i].push(j);
      neighbors[j].push(i);
    }
  }

  for (let iter = 0; iter < 180; iter++) {
    fx.fill(0);
    fy.fill(0);
    fz.fill(0);

    // Pairwise non-bonded repulsion
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = atoms[i].x3d - atoms[j].x3d;
        let dy = atoms[i].y3d - atoms[j].y3d;
        let dz = atoms[i].z3d - atoms[j].z3d;
        let dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-4) {
          dx = 0.04 * ((i % 3) - 1 || 1);
          dy = 0.04 * ((j % 3) - 1 || -1);
          dz = 0.04 * (((i + j) % 2) === 0 ? 1 : -1);
          dist = Math.hypot(dx, dy, dz);
        }
        const rep = 0.85 / (dist * dist + 0.08);
        const ux = dx / dist;
        const uy = dy / dist;
        const uz = dz / dist;
        fx[i] += ux * rep;
        fy[i] += uy * rep;
        fz[i] += uz * rep;
        fx[j] -= ux * rep;
        fy[j] -= uy * rep;
        fz[j] -= uz * rep;
      }
    }

    // Extra 1-3 VSEPR neighbor repulsion around shared central atom
    for (let center = 0; center < n; center++) {
      const adj = neighbors[center];
      if (adj.length < 2) continue;
      for (let a = 0; a < adj.length; a++) {
        for (let b = a + 1; b < adj.length; b++) {
          const i = adj[a];
          const j = adj[b];
          const dx = atoms[i].x3d - atoms[j].x3d;
          const dy = atoms[i].y3d - atoms[j].y3d;
          const dz = atoms[i].z3d - atoms[j].z3d;
          const dist = Math.max(1e-4, Math.hypot(dx, dy, dz));
          const rep = 1.4 / (dist * dist + 0.1);
          const ux = dx / dist;
          const uy = dy / dist;
          const uz = dz / dist;
          fx[i] += ux * rep;
          fy[i] += uy * rep;
          fz[i] += uz * rep;
          fx[j] -= ux * rep;
          fy[j] -= uy * rep;
          fz[j] -= uz * rep;
        }
      }
    }

    // Bond length springs
    for (const bond of bonds) {
      const i = indexById.get(bond.origen);
      const j = indexById.get(bond.destino);
      if (i === undefined || j === undefined) continue;
      const target = targetBondLength3D(
        atoms[i].elemento,
        atoms[j].elemento,
        bond.orden,
        bond.tipo ?? 'covalente'
      );
      const dx = atoms[j].x3d - atoms[i].x3d;
      const dy = atoms[j].y3d - atoms[i].y3d;
      const dz = atoms[j].z3d - atoms[i].z3d;
      const dist = Math.max(1e-4, Math.hypot(dx, dy, dz));
      const force = 5.5 * (dist - target);
      const ux = dx / dist;
      const uy = dy / dist;
      const uz = dz / dist;
      fx[i] += ux * force;
      fy[i] += uy * force;
      fz[i] += uz * force;
      fx[j] -= ux * force;
      fy[j] -= uy * force;
      fz[j] -= uz * force;
    }

    const step = 0.05 * (1 - iter / 220);
    for (let i = 0; i < n; i++) {
      const mag = Math.hypot(fx[i], fy[i], fz[i]);
      const clamp = Math.min(mag * step, 0.25);
      if (mag > 1e-6) {
        atoms[i].x3d += (fx[i] / mag) * clamp;
        atoms[i].y3d += (fy[i] / mag) * clamp;
        atoms[i].z3d += (fz[i] / mag) * clamp;
      }
    }
  }

  centerAtoms(atoms);
}

const VALID_BOND_TYPES = new Set<ChemicalBondType>([
  'covalente',
  'ionico',
  'coordinado',
  'aromatico',
]);

export function sanitizeAndRelaxMolecule(payload: ChemistryPayload): NormalizedMoleculeResult {
  const rawAtoms = Array.isArray(payload.atomos) ? payload.atomos : [];
  const rawBonds = Array.isArray(payload.enlaces) ? payload.enlaces : [];

  const seenIds = new Set<number>();
  const atoms: ChemicalAtom[] = [];

  for (let idx = 0; idx < rawAtoms.length; idx++) {
    const raw = rawAtoms[idx];
    const id = Number.isFinite(raw.id) && !seenIds.has(raw.id) ? Math.trunc(raw.id) : idx;
    seenIds.add(id);
    atoms.push({
      id,
      elemento: normalizeElementSymbol(raw.elemento),
      carga_formal: Number.isFinite(raw.carga_formal)
        ? Math.max(-4, Math.min(4, Math.trunc(raw.carga_formal!)))
        : 0,
      pares_libres: Number.isFinite(raw.pares_libres)
        ? Math.max(0, Math.min(4, Math.trunc(raw.pares_libres!)))
        : 0,
      x2d: Number.isFinite(raw.x2d) ? raw.x2d : 0,
      y2d: Number.isFinite(raw.y2d) ? raw.y2d : 0,
      x3d: Number.isFinite(raw.x3d) ? raw.x3d : 0,
      y3d: Number.isFinite(raw.y3d) ? raw.y3d : 0,
      z3d: Number.isFinite(raw.z3d) ? raw.z3d : 0,
    });
  }

  const validIds = new Set(atoms.map((a) => a.id));
  const seenPairs = new Set<string>();
  const bonds: ChemicalBond[] = [];

  for (const raw of rawBonds) {
    const origen = Math.trunc(raw.origen);
    const destino = Math.trunc(raw.destino);
    if (origen === destino) continue;
    if (!validIds.has(origen) || !validIds.has(destino)) continue;
    const key = origen < destino ? `${origen}-${destino}` : `${destino}-${origen}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const ordenRaw = Math.trunc(raw.orden);
    const orden: 1 | 2 | 3 = ordenRaw === 3 ? 3 : ordenRaw === 2 ? 2 : 1;
    const tipo: ChemicalBondType =
      raw.tipo && VALID_BOND_TYPES.has(raw.tipo) ? raw.tipo : 'covalente';

    bonds.push({ origen, destino, orden, tipo });
  }

  centerAtoms(atoms);

  let was2dRelaxed = false;
  if (needs2DRelaxation(atoms, bonds)) {
    relax2D(atoms, bonds);
    was2dRelaxed = true;
  }

  let was3dRelaxed = false;
  if (needs3DRelaxation(atoms, bonds, payload.geometria_molecular || '')) {
    relax3D(atoms, bonds);
    was3dRelaxed = true;
  }

  const normalized: ChemistryPayload = {
    disponible: atoms.length > 0,
    nombre: payload.nombre?.trim() || 'Compuesto químico',
    formula_molecular: payload.formula_molecular?.trim() || '',
    nomenclatura_iupac: payload.nomenclatura_iupac?.trim() || '',
    nomenclatura_tradicional: payload.nomenclatura_tradicional?.trim() || '',
    geometria_molecular: payload.geometria_molecular?.trim() || '',
    tipo_enlace: payload.tipo_enlace?.trim() || 'Covalente',
    atomos: atoms,
    enlaces: bonds,
  };

  return {
    molecule: normalized,
    molarMass: computeMolarMass(atoms),
    was2dRelaxed,
    was3dRelaxed,
  };
}

export const PRESET_MOLECULES: ChemistryPayload[] = [
  {
    disponible: true,
    nombre: 'Ácido sulfúrico',
    formula_molecular: 'H2SO4',
    nomenclatura_iupac: 'Dihidroxidodioxidoazufre / Tetraoxosulfato(VI) de hidrógeno',
    nomenclatura_tradicional: 'Ácido sulfúrico',
    geometria_molecular: 'Tetraédrica alrededor del azufre (109,5° aprox.)',
    tipo_enlace: 'Covalente polar (dos enlaces S=O y dos grupos -OH)',
    atomos: [
      { id: 0, elemento: 'S', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 0, x3d: 0, y3d: 0, z3d: 0 },
      { id: 1, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 0, y2d: -1.6, x3d: 0, y3d: 1.18, z3d: 0.84 },
      { id: 2, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 0, y2d: 1.6, x3d: 0, y3d: -1.18, z3d: 0.84 },
      { id: 3, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: -1.65, y2d: 0, x3d: -1.26, y3d: 0, z3d: -0.96 },
      { id: 4, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 1.65, y2d: 0, x3d: 1.26, y3d: 0, z3d: -0.96 },
      { id: 5, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -2.95, y2d: 0, x3d: -1.96, y3d: 0.56, z3d: -0.62 },
      { id: 6, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 2.95, y2d: 0, x3d: 1.96, y3d: -0.56, z3d: -0.62 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 2, tipo: 'covalente' },
      { origen: 0, destino: 2, orden: 2, tipo: 'covalente' },
      { origen: 0, destino: 3, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 4, orden: 1, tipo: 'covalente' },
      { origen: 3, destino: 5, orden: 1, tipo: 'covalente' },
      { origen: 4, destino: 6, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Agua',
    formula_molecular: 'H2O',
    nomenclatura_iupac: 'Oxidano / Óxido de dihidrógeno',
    nomenclatura_tradicional: 'Agua',
    geometria_molecular: 'Angular (104,5°)',
    tipo_enlace: 'Covalente polar',
    atomos: [
      { id: 0, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 0, y2d: -0.45, x3d: 0, y3d: 0.35, z3d: 0 },
      { id: 1, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.2, y2d: 0.5, x3d: -0.76, y3d: -0.24, z3d: 0 },
      { id: 2, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 1.2, y2d: 0.5, x3d: 0.76, y3d: -0.24, z3d: 0 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 2, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Etanol',
    formula_molecular: 'C2H6O',
    nomenclatura_iupac: 'Etanol',
    nomenclatura_tradicional: 'Alcohol etílico',
    geometria_molecular: 'Tetraédrica en carbonos y angular en oxígeno',
    tipo_enlace: 'Covalente (polar en el grupo hidroxilo -OH)',
    atomos: [
      { id: 0, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: -1.55, y2d: 0, x3d: -1.18, y3d: -0.22, z3d: 0 },
      { id: 1, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 0, x3d: 0.24, y3d: 0.32, z3d: 0 },
      { id: 2, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 1.55, y2d: 0, x3d: 1.15, y3d: -0.77, z3d: 0 },
      { id: 3, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -2.85, y2d: 0, x3d: -1.87, y3d: 0.62, z3d: 0 },
      { id: 4, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.55, y2d: -1.35, x3d: -1.36, y3d: -0.82, z3d: 0.89 },
      { id: 5, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.55, y2d: 1.35, x3d: -1.36, y3d: -0.82, z3d: -0.89 },
      { id: 6, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: -1.35, x3d: 0.42, y3d: 0.94, z3d: 0.89 },
      { id: 7, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 1.35, x3d: 0.42, y3d: 0.94, z3d: -0.89 },
      { id: 8, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 2.75, y2d: 0, x3d: 2.04, y3d: -0.4, z3d: 0 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 1, tipo: 'covalente' },
      { origen: 1, destino: 2, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 3, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 4, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 5, orden: 1, tipo: 'covalente' },
      { origen: 1, destino: 6, orden: 1, tipo: 'covalente' },
      { origen: 1, destino: 7, orden: 1, tipo: 'covalente' },
      { origen: 2, destino: 8, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Benceno',
    formula_molecular: 'C6H6',
    nomenclatura_iupac: 'Benceno',
    nomenclatura_tradicional: 'Benceno (anillo aromático)',
    geometria_molecular: 'Hexagonal plana (120°, hibridación sp²)',
    tipo_enlace: 'Covalente aromático deslocalizado',
    atomos: Array.from({ length: 12 }, (_, idx) => {
      const isC = idx < 6;
      const k = idx % 6;
      const angle = (k * Math.PI) / 3 - Math.PI / 2;
      const r2 = isC ? 1.55 : 2.75;
      const r3 = isC ? 1.39 : 2.48;
      return {
        id: idx,
        elemento: isC ? 'C' : 'H',
        carga_formal: 0,
        pares_libres: 0,
        x2d: Math.cos(angle) * r2,
        y2d: Math.sin(angle) * r2,
        x3d: Math.cos(angle) * r3,
        y3d: Math.sin(angle) * r3,
        z3d: 0,
      };
    }),
    enlaces: [
      { origen: 0, destino: 1, orden: 2, tipo: 'aromatico' },
      { origen: 1, destino: 2, orden: 1, tipo: 'aromatico' },
      { origen: 2, destino: 3, orden: 2, tipo: 'aromatico' },
      { origen: 3, destino: 4, orden: 1, tipo: 'aromatico' },
      { origen: 4, destino: 5, orden: 2, tipo: 'aromatico' },
      { origen: 5, destino: 0, orden: 1, tipo: 'aromatico' },
      { origen: 0, destino: 6, orden: 1, tipo: 'covalente' },
      { origen: 1, destino: 7, orden: 1, tipo: 'covalente' },
      { origen: 2, destino: 8, orden: 1, tipo: 'covalente' },
      { origen: 3, destino: 9, orden: 1, tipo: 'covalente' },
      { origen: 4, destino: 10, orden: 1, tipo: 'covalente' },
      { origen: 5, destino: 11, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Metano',
    formula_molecular: 'CH4',
    nomenclatura_iupac: 'Metano',
    nomenclatura_tradicional: 'Metano',
    geometria_molecular: 'Tetraédrica regular (109,5°)',
    tipo_enlace: 'Covalente apolar',
    atomos: [
      { id: 0, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 0, x3d: 0, y3d: 0, z3d: 0 },
      { id: 1, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: -1.5, x3d: 0.63, y3d: 0.63, z3d: 0.63 },
      { id: 2, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 1.5, x3d: -0.63, y3d: -0.63, z3d: 0.63 },
      { id: 3, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.5, y2d: 0, x3d: -0.63, y3d: 0.63, z3d: -0.63 },
      { id: 4, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 1.5, y2d: 0, x3d: 0.63, y3d: -0.63, z3d: -0.63 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 2, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 3, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 4, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Amoníaco',
    formula_molecular: 'NH3',
    nomenclatura_iupac: 'Azano / Trihidruro de nitrógeno',
    nomenclatura_tradicional: 'Amoníaco',
    geometria_molecular: 'Piramidal trigonal (107°)',
    tipo_enlace: 'Covalente polar',
    atomos: [
      { id: 0, elemento: 'N', carga_formal: 0, pares_libres: 1, x2d: 0, y2d: -0.4, x3d: 0, y3d: 0.38, z3d: 0 },
      { id: 1, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.45, y2d: 0.45, x3d: 0.94, y3d: -0.09, z3d: 0 },
      { id: 2, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 1.15, x3d: -0.47, y3d: -0.09, z3d: 0.81 },
      { id: 3, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 1.45, y2d: 0.45, x3d: -0.47, y3d: -0.09, z3d: -0.81 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 2, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 3, orden: 1, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Dióxido de carbono',
    formula_molecular: 'CO2',
    nomenclatura_iupac: 'Dióxido de carbono',
    nomenclatura_tradicional: 'Anhídrido carbónico',
    geometria_molecular: 'Lineal (180°)',
    tipo_enlace: 'Covalente doble (molécula apolar por simetría)',
    atomos: [
      { id: 0, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: 0, y2d: 0, x3d: 0, y3d: 0, z3d: 0 },
      { id: 1, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: -1.8, y2d: 0, x3d: -1.16, y3d: 0, z3d: 0 },
      { id: 2, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 1.8, y2d: 0, x3d: 1.16, y3d: 0, z3d: 0 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 2, tipo: 'covalente' },
      { origen: 0, destino: 2, orden: 2, tipo: 'covalente' },
    ],
  },
  {
    disponible: true,
    nombre: 'Ácido acético',
    formula_molecular: 'CH3COOH',
    nomenclatura_iupac: 'Ácido etanoico',
    nomenclatura_tradicional: 'Ácido acético',
    geometria_molecular: 'Tetraédrica en C1 y trigonal plana en el grupo carboxilo',
    tipo_enlace: 'Covalente polar',
    atomos: [
      { id: 0, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: -1.45, y2d: 0, x3d: -1.35, y3d: -0.1, z3d: 0 },
      { id: 1, elemento: 'C', carga_formal: 0, pares_libres: 0, x2d: 0.25, y2d: 0, x3d: 0.14, y3d: 0.08, z3d: 0 },
      { id: 2, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 1.25, y2d: -1.35, x3d: 0.72, y3d: 1.16, z3d: 0 },
      { id: 3, elemento: 'O', carga_formal: 0, pares_libres: 2, x2d: 1.35, y2d: 1.25, x3d: 0.84, y3d: -1.07, z3d: 0 },
      { id: 4, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: 2.6, y2d: 1.25, x3d: 1.79, y3d: -0.89, z3d: 0 },
      { id: 5, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -2.75, y2d: 0, x3d: -1.78, y3d: 0.9, z3d: 0 },
      { id: 6, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.45, y2d: -1.35, x3d: -1.68, y3d: -0.63, z3d: 0.89 },
      { id: 7, elemento: 'H', carga_formal: 0, pares_libres: 0, x2d: -1.45, y2d: 1.35, x3d: -1.68, y3d: -0.63, z3d: -0.89 },
    ],
    enlaces: [
      { origen: 0, destino: 1, orden: 1, tipo: 'covalente' },
      { origen: 1, destino: 2, orden: 2, tipo: 'covalente' },
      { origen: 1, destino: 3, orden: 1, tipo: 'covalente' },
      { origen: 3, destino: 4, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 5, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 6, orden: 1, tipo: 'covalente' },
      { origen: 0, destino: 7, orden: 1, tipo: 'covalente' },
    ],
  },
];
