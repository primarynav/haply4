import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { startDeviceFit, startDialogFocus, startNative } from './haply/native';

// Another site showing this one inside a frame can trick people into tapping
// things they can't see. Never render there.
if (window.top !== window.self) {
  document.body.textContent = 'Open Freshly at happilyeverafteragain.com';
} else {
  startDeviceFit();
  startDialogFocus();
  createRoot(document.getElementById('root')!).render(<App />);
  startNative();
}
