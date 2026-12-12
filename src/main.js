import Phaser from 'phaser';
import BootScene from './scenes/BootScene.js';
import TownScene from './scenes/TownScene.js';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#2a1b2e',
  render: { antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
  scale: { mode: Phaser.Scale.RESIZE },
  input: { activePointers: 3 },
  scene: [BootScene, TownScene],
});
