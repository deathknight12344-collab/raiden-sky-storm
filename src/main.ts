import './styles/main.css';
import { GameEngine } from './game/gameEngine';
import { spriteLoader } from './renderer/spriteLoader';
import { audioSys } from './systems/audioSystem';
import { UIManager } from './ui/uiManager';

function bootstrap(): void {
  const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #gameCanvas element');
  }

  spriteLoader.preloadShips();
  audioSys.preloadBgm();
  audioSys.startLobbyBgm();
  const engine = new GameEngine(canvas);
  new UIManager(engine);
  engine.startLoop();
}

bootstrap();
