import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './index.css';
import { App } from './App';
import { ShiftReportPage } from './ui/report/ShiftReportPage';
import { applyDocumentLang, useLang } from './lib/i18n';

applyDocumentLang(useLang.getState().lang);
const report = new URLSearchParams(location.search).get('report') === 'shift';

createRoot(document.getElementById('root')!).render(<StrictMode>{report ? <ShiftReportPage /> : <App />}</StrictMode>);
