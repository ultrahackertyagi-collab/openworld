/**
 * Frame pacing + automatic quality scaling.
 *
 * Budget Android phones throttle after a few minutes of play, so a fixed
 * quality preset is not enough: we watch the rolling frame time and step the
 * world down (chunk radius, grass, resolution) before the player feels it.
 */

export class PerfMonitor {
  constructor({ sampleWindow = 60, onQualityChange = null } = {}) {
    this.frames = 0;
    this.acc = 0;
    this.fps = 60;
    this.frameMs = 16.7;
    this.samples = [];
    this.sampleWindow = sampleWindow;
    this.onQualityChange = onQualityChange;

    this.autoQuality = true;
    this.level = 2; // index into QUALITY_LEVELS
    this._cooldown = 0;
    this._goodTime = 0;
    this._badTime = 0;

    this.minFps = 24;
    this.maxFps = 52;
  }

  /** Call once per rendered frame with the frame delta in seconds. */
  frame(dt) {
    this.frames++;
    this.acc += dt;
    this.samples.push(dt);
    if (this.samples.length > this.sampleWindow) this.samples.shift();

    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      this.frameMs = (this.acc / this.frames) * 1000;
      this.frames = 0;
      this.acc = 0;
      this._evaluate();
    }
  }

  _averageFrameMs() {
    if (!this.samples.length) return 16.7;
    let sum = 0;
    for (const s of this.samples) sum += s;
    return (sum / this.samples.length) * 1000;
  }

  _evaluate() {
    if (!this.autoQuality) return;
    if (this._cooldown > 0) {
      this._cooldown--;
      return;
    }

    const ms = this._averageFrameMs();

    if (ms > 1000 / this.minFps) {
      this._badTime += 0.5;
      this._goodTime = 0;
      if (this._badTime > 2 && this.level > 0) {
        this.level--;
        this._badTime = 0;
        this._cooldown = 6;
        this.onQualityChange?.(this.level, 'down');
      }
    } else if (ms < 1000 / this.maxFps) {
      this._goodTime += 0.5;
      this._badTime = 0;
      if (this._goodTime > 8 && this.level < 2) {
        this.level++;
        this._goodTime = 0;
        this._cooldown = 10;
        this.onQualityChange?.(this.level, 'up');
      }
    } else {
      this._badTime = Math.max(0, this._badTime - 0.5);
      this._goodTime = Math.max(0, this._goodTime - 0.5);
    }
  }

  setLevel(level) {
    this.level = level;
    this._cooldown = 8;
    this._badTime = 0;
    this._goodTime = 0;
  }

  get qualityLabel() {
    return `${this.fps.toFixed(0)} fps`;
  }
}

/**
 * Draw-call / triangle budget tracking. Three.js already counts these; we just
 * sample them so the HUD can show whether we are inside the mobile budget.
 */
export function rendererStats(renderer) {
  const info = renderer.info;
  return {
    calls: info.render.calls,
    triangles: info.render.triangles,
    geometries: info.memory.geometries,
    textures: info.memory.textures,
    programs: info.programs?.length ?? 0,
  };
}
