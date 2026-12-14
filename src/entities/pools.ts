import { ObjectPool, type Poolable } from './objectPool';

export type PlayerBulletType =
  | 'vulcan'
  | 'laser'
  | 'wave'
  | 'magma'
  | 'missile'
  | 'nuke_m'
  | 'pod_shot'
  | 'diag'
  | 'rear'
  | 'drone_bolt';

export type EnemyBulletShape = 'orb' | 'diamond' | 'star' | 'slash' | 'gravity';

export type EnemyType =
  | 'scout'
  | 'interceptor'
  | 'kamikaze'
  | 'spinner'
  | 'drone'
  | 'gunship'
  | 'sniper'
  | 'carrier_mid'
  | 'bomber'
  | 'supply';

export type EnemySizeClass = 'small' | 'medium' | 'special';
export type ItemType = 'W' | 'S' | 'B' | 'H' | 'C' | 'G' | 'U';
export type HazardType =
  | 'mine'
  | 'lava'
  | 'debris'
  | 'cross_laser'
  | 'v_pillar'
  | 'spore'
  | 'ice'
  | 'gear';
export type HazardPhase = 'warn' | 'active' | 'erupt' | 'fire';
export type ParticleKind = 'glow' | 'spark' | 'smoke';
export type BulletHitTargetId = number | 'BOSS' | 'TURRET_0' | 'TURRET_1' | 'MINIBOSS';

export interface PlayerBullet extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  type: PlayerBulletType;
  r: number;
  life: number;
  pierce: boolean;
  hitIds: Set<BulletHitTargetId> | null;
  aoe: number;
  burn: number;
  pierceDef: number;
  color: string;
}

export interface EnemyBullet extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  shape: EnemyBulletShape;
  rot: number;
  grazed: boolean;
  waveAmp: number;
  waveFreq: number;
  baseVy: number;
  age: number;
  splitTimer: number;
  splitColor: string;
  splitCount: number;
  homing: number;
  gravityPull: number;
  reverseTimer: number;
}

export interface EnemyEntity extends Poolable {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  w: number;
  h: number;
  type: EnemyType;
  sizeClass: EnemySizeClass;
  t: number;
  shootCd: number;
  hitFlash: number;
  aimTimer: number;
  aimY: number;
  dashed: boolean;
  burnTimer: number;
  burnStacks: number;
  shockTimer: number;
  phaseCd: number;
  ghostX: number;
  ghostY: number;
  ghostAlpha: number;
}

export interface ItemEntity extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: ItemType;
  subIdx: number;
  cycleTimer: number;
  t: number;
}

export interface ParticleEntity extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  kind: ParticleKind;
}

export interface ShockwaveEntity extends Poolable {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatTextEntity extends Poolable {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HazardEntity extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  type: HazardType;
  timer: number;
  phase: HazardPhase;
  hp: number;
  maxHp: number;
  hitFlash: number;
  t: number;
}

export interface LightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

export interface GamePools {
  pBullets: ObjectPool<PlayerBullet>;
  eBullets: ObjectPool<EnemyBullet>;
  enemies: ObjectPool<EnemyEntity>;
  items: ObjectPool<ItemEntity>;
  particles: ObjectPool<ParticleEntity>;
  shockwaves: ObjectPool<ShockwaveEntity>;
  floatTexts: ObjectPool<FloatTextEntity>;
  hazards: ObjectPool<HazardEntity>;
  clearAll(): void;
}

export function createGamePools(): GamePools {
  const pBullets = new ObjectPool<PlayerBullet>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      dmg: 1,
      type: 'vulcan',
      r: 5,
      life: 0,
      pierce: false,
      hitIds: null,
      aoe: 0,
      burn: 0,
      pierceDef: 0,
      color: '#38bdf8',
    }),
    320
  );

  const eBullets = new ObjectPool<EnemyBullet>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 6,
      color: '#ff2e63',
      shape: 'orb',
      rot: 0,
      grazed: false,
      waveAmp: 0,
      waveFreq: 0,
      baseVy: 0,
      age: 0,
      splitTimer: 0,
      splitColor: '',
      splitCount: 0,
      homing: 0,
      gravityPull: 0,
      reverseTimer: 0,
    }),
    520
  );

  const enemies = new ObjectPool<EnemyEntity>(
    () => ({
      active: false,
      id: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      hp: 1,
      maxHp: 1,
      w: 36,
      h: 28,
      type: 'scout',
      sizeClass: 'small',
      t: 0,
      shootCd: 0,
      hitFlash: 0,
      aimTimer: 0,
      aimY: 0,
      dashed: false,
      burnTimer: 0,
      burnStacks: 0,
      shockTimer: 0,
      phaseCd: 0,
      ghostX: 0,
      ghostY: 0,
      ghostAlpha: 0,
    }),
    96
  );

  const items = new ObjectPool<ItemEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: -38,
      vy: 0,
      type: 'W',
      subIdx: 0,
      cycleTimer: 0,
      t: 0,
    }),
    64
  );

  const particles = new ObjectPool<ParticleEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 3,
      color: '#ffffff',
      life: 0,
      maxLife: 0.5,
      kind: 'glow',
    }),
    340
  );

  const shockwaves = new ObjectPool<ShockwaveEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      r: 5,
      maxR: 80,
      color: '#fb923c',
      life: 0.25,
      maxLife: 0.25,
    }),
    36
  );

  const floatTexts = new ObjectPool<FloatTextEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -45,
      text: '',
      color: '#ffffff',
      life: 0.65,
      maxLife: 0.65,
    }),
    48
  );

  const hazards = new ObjectPool<HazardEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      w: 36,
      h: 36,
      type: 'mine',
      timer: 0,
      phase: 'warn',
      hp: 1,
      maxHp: 1,
      hitFlash: 0,
      t: 0,
    }),
    32
  );

  return {
    pBullets,
    eBullets,
    enemies,
    items,
    particles,
    shockwaves,
    floatTexts,
    hazards,
    clearAll() {
      pBullets.clear();
      eBullets.clear();
      enemies.clear();
      items.clear();
      particles.clear();
      shockwaves.clear();
      floatTexts.clear();
      hazards.clear();
    },
  };
}

export function spawnExplosion(
  pools: GamePools,
  x: number,
  y: number,
  count = 12,
  color = '#ff9800',
  speed = 180
): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const isSpark = i % 3 === 0;
    const s = (isSpark ? 0.55 + Math.random() * 0.75 : 0.28 + Math.random() * 0.68) * speed;
    pools.particles.spawn((p) => {
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.r = isSpark ? 1.8 + Math.random() * 2.4 : 2.2 + Math.random() * 4.2;
      p.color = color;
      p.life = 0.22 + Math.random() * 0.34;
      p.maxLife = p.life;
      p.kind = isSpark ? 'spark' : 'glow';
    });
  }
}

export function spawnFloatText(
  pools: GamePools,
  x: number,
  y: number,
  text: string,
  color = '#ffffff'
): void {
  pools.floatTexts.spawn((ft) => {
    ft.x = x + (Math.random() - 0.5) * 16;
    ft.y = y - 10;
    ft.vy = -48;
    ft.text = text;
    ft.color = color;
    ft.life = 0.65;
    ft.maxLife = 0.65;
  });
}

export function spawnShockwave(
  pools: GamePools,
  x: number,
  y: number,
  maxR: number,
  color: string
): void {
  pools.shockwaves.spawn((sw) => {
    sw.x = x;
    sw.y = y;
    sw.r = 8;
    sw.maxR = maxR;
    sw.color = color;
    sw.life = 0.25;
    sw.maxLife = 0.25;
  });
}

export function spawnSmokeSpark(pools: GamePools, x: number, y: number): void {
  // Billowing dark smoke puff drifting backwards and upward
  pools.particles.spawn((p) => {
    p.x = x + (Math.random() - 0.5) * 12;
    p.y = y + (Math.random() - 0.5) * 10;
    p.vx = -38 - Math.random() * 34;
    p.vy = -28 - Math.random() * 26;
    p.r = 6 + Math.random() * 6;
    p.color = Math.random() < 0.5 ? '#1e293b' : '#334155';
    p.life = 0.55 + Math.random() * 0.4;
    p.maxLife = p.life;
    p.kind = 'smoke';
  });

  // Intermittent bright crackling sparks from damaged turret mount
  if (Math.random() < 0.65) {
    const a = Math.PI + (Math.random() - 0.5) * 2.2;
    const s = 90 + Math.random() * 140;
    pools.particles.spawn((p) => {
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.r = 1.8 + Math.random() * 2.0;
      p.color = Math.random() < 0.5 ? '#fb923c' : '#fde047';
      p.life = 0.18 + Math.random() * 0.22;
      p.maxLife = p.life;
      p.kind = 'spark';
    });
  }
}

/** Metallic impact sparks + micro expanding halo ring when bullets hit armor */
export function spawnArmorHitFX(
  pools: GamePools,
  x: number,
  y: number,
  color = '#fde047',
  sparkCount = 4
): void {
  // Micro expanding ring
  pools.shockwaves.spawn((sw) => {
    sw.x = x;
    sw.y = y;
    sw.r = 3;
    sw.maxR = 16 + Math.random() * 10;
    sw.color = color;
    sw.life = 0.14;
    sw.maxLife = 0.14;
  });

  // Directional ricochet metallic sparks spraying backward-diagonally
  for (let i = 0; i < sparkCount; i++) {
    const a = Math.PI + (Math.random() - 0.5) * 2.1;
    const s = 140 + Math.random() * 190;
    pools.particles.spawn((p) => {
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.r = 1.4 + Math.random() * 1.6;
      p.color = i === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : color;
      p.life = 0.12 + Math.random() * 0.14;
      p.maxLife = p.life;
      p.kind = 'spark';
    });
  }
}

/** Heavy crimson embers & black smoke emitted continuously from berserk/damaged boss hull */
export function spawnBossBerserkSmoke(pools: GamePools, x: number, y: number): void {
  pools.particles.spawn((p) => {
    p.x = x;
    p.y = y;
    p.vx = -55 - Math.random() * 45;
    p.vy = -34 - Math.random() * 28;
    p.r = 7 + Math.random() * 7;
    p.color = Math.random() < 0.55 ? '#18181b' : '#3f1d1d';
    p.life = 0.6 + Math.random() * 0.45;
    p.maxLife = p.life;
    p.kind = 'smoke';
  });
  if (Math.random() < 0.75) {
    const a = Math.random() * Math.PI * 2;
    const s = 95 + Math.random() * 165;
    pools.particles.spawn((p) => {
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.r = 1.8 + Math.random() * 2.2;
      p.color = Math.random() < 0.55 ? '#ef4444' : '#fde047';
      p.life = 0.16 + Math.random() * 0.22;
      p.maxLife = p.life;
      p.kind = 'spark';
    });
  }
}

export interface EnemyBulletParams {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r?: number;
  color?: string;
  shape?: EnemyBulletShape;
  rot?: number;
  waveAmp?: number;
  waveFreq?: number;
  baseVy?: number;
  age?: number;
  splitTimer?: number;
  splitColor?: string;
  splitCount?: number;
  homing?: number;
  gravityPull?: number;
  reverseTimer?: number;
}

/** Spawns a pooled enemy bullet with all specialty behavior fields cleanly reset */
export function spawnEnemyBullet(pools: GamePools, opts: EnemyBulletParams): void {
  pools.eBullets.spawn((b) => {
    b.x = opts.x;
    b.y = opts.y;
    b.vx = opts.vx;
    b.vy = opts.vy;
    b.r = opts.r ?? 6.5;
    b.color = opts.color ?? '#ff2e63';
    b.shape = opts.shape ?? 'orb';
    b.rot = opts.rot ?? Math.atan2(opts.vy, opts.vx);
    b.grazed = false;
    b.waveAmp = opts.waveAmp ?? 0;
    b.waveFreq = opts.waveFreq ?? 0;
    b.baseVy = opts.baseVy ?? opts.vy;
    b.age = opts.age ?? 0;
    b.splitTimer = opts.splitTimer ?? 0;
    b.splitColor = opts.splitColor ?? '';
    b.splitCount = opts.splitCount ?? 0;
    b.homing = opts.homing ?? 0;
    b.gravityPull = opts.gravityPull ?? 0;
    b.reverseTimer = opts.reverseTimer ?? 0;
  });
}



