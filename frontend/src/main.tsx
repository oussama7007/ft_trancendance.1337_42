import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/geist';
import '@fontsource-variable/noto-sans-arabic';

const application = (
    <BrowserRouter>
        <App />
    </BrowserRouter>
);


createRoot(document.getElementById('root')!).render(application);
