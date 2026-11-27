import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { restoreSession, startAutosave } from './persistence/session';
import './styles/global.css';

async function start() {
  // Bring back the last project; if storage isn't available, start with the sample project.
  await restoreSession().catch(() => false);
  startAutosave();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
