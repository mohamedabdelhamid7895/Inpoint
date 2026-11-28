import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { restoreSession, startAutosave } from './persistence/session';
import { useEditor } from './store/editorStore';
import './styles/global.css';

// Profiling builds (VITE_PROFILE=1) expose the store so scripts can load big test projects.
if (import.meta.env.VITE_PROFILE) (window as unknown as { __inpoint: unknown }).__inpoint = { useEditor };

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
