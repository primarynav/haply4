import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { startNative } from './haply/native';

// Another site showing this one inside a frame can trick people into tapping
// things they can't see. Never render there.
if (window.top !== window.self) {
  document.body.textContent = 'Open Haply at happilyeverafteragain.com';
} else {
  createRoot(document.getElementById('root')!).render(<App />);
  startNative();
}
