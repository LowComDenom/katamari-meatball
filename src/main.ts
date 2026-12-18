import './styles.css';
import { GameEngine } from './game/GameEngine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
if (!canvas) {
  throw new Error('Could not find #game-canvas element');
}

new GameEngine(canvas);
