import GameScreen from './components/GameScreen';
import MenuScreen from './components/MenuScreen';
import { useAppStore } from './store';

const App = () => {
  const screen = useAppStore((s) => s.screen);
  return screen === 'MENU' ? <MenuScreen /> : <GameScreen />;
};

export default App;
