import { createRoot } from 'react-dom/client';
import PreferenceEnginePage from './modules/user-preference-engine/PreferenceEnginePage';
const root = document.getElementById('root');
if (!root) throw new Error('Application root not found');
createRoot(root).render(<PreferenceEnginePage />);
