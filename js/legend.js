// Controller legend: an etched-glass card listing the Quest Touch scheme. Shown on first VR entry and from the menu.
import * as THREE from 'three';
import { createGlassPanel } from './etchedGlass.js';

const ROWS = [
  ['Left stick', 'Walk (push forward past the click to aim a teleport)'],
  ['Right stick', 'Turn 30° (or smooth) · push forward = teleport'],
  ['Trigger', 'Select / click'],
  ['Grip', 'Grab and move the menu or tablet'],
  ['Y  (or left-stick click)', 'Theophany Menu'],
  ['B', 'Back  (close ornament → tablet → menu → stand up)'],
  ['X', 'Pause / resume narration'],
  ['A', 'Ask Lux about what is in front of you'],
];

export class ControllerLegend {
  constructor({ width = 0.78 } = {}) {
    this.W = 1024; this.H = 640;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const h = width * (this.H / this.W);
    this.panel = createGlassPanel({ w: width, h, bezel: 0.045, screenTexture: this.texture });
    this.group = this.panel.group;
    this.screen = this.panel.screen;
    this.name = 'legend';
    this.visible = false;
    this.group.visible = false;
    this._until = 0;
    this._draw();
  }

  _draw() {
    const g = this.canvas.getContext('2d');
    g.fillStyle = '#0a0d14'; g.fillRect(0, 0, this.W, this.H);
    g.fillStyle = '#e8c982'; g.font = 'bold 40px Georgia, serif'; g.textBaseline = 'alphabetic';
    g.fillText('Controls', 48, 74);
    g.fillStyle = 'rgba(232,201,130,0.35)'; g.fillRect(48, 92, this.W - 96, 2);
    let y = 150;
    for (const [k, v] of ROWS) {
      g.fillStyle = '#e8c982'; g.font = 'bold 28px Georgia, serif'; g.fillText(k, 48, y);
      g.fillStyle = '#f5e6c4'; g.font = '26px Georgia, serif'; g.fillText(v, 330, y);
      y += 56;
    }
    g.fillStyle = 'rgba(245,230,196,0.6)'; g.font = 'italic 24px Georgia, serif';
    g.fillText('Squeeze a grip to move this card · pull a trigger on it to dismiss', 48, this.H - 36);
    this.texture.needsUpdate = true;
  }

  hover() {}
  click() { this.hide(); }

  show(camera, seconds = 14) {
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    camera.getWorldPosition(p);
    camera.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
    this.group.position.copy(p).addScaledVector(d, 1.35); this.group.position.y = p.y - 0.08;
    this.group.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
    this.visible = true; this.group.visible = true;
    this._until = seconds > 0 ? performance.now() + seconds * 1000 : 0;
  }
  hide() { this.visible = false; this.group.visible = false; this._until = 0; }
  tick() { if (this.visible && this._until && performance.now() > this._until) this.hide(); }
}
