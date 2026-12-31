import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/700.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import './styles/app.css';
// The area styles (src/styles/areas/*.css) load after app.css: see src/styles/areas.ts.
import './styles/areas';
// The look layer (depth, type, motion) loads last, over app.css and the area files.
import './styles/look.css';
import App from './App';

// No StrictMode: in dev it mounts every page twice, so each page asked the API twice (and a typed address
// for something that does not exist logged its 404 twice).
createRoot(document.getElementById('root')!).render(<App />);
