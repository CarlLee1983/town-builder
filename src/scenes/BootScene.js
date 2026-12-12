import Phaser from 'phaser';
import { loadTileTextures } from './textures/index.js';
import { bakeFx } from './textures/fx.js';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    loadTileTextures(this.load, import.meta.env.BASE_URL);
  }

  create() {
    bakeFx(this);
    this.scene.start('town');
  }
}
