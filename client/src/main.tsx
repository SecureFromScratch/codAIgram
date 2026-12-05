/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import { App } from './app/index';
import { logAndThrow } from './client_utils/index';
import './style.css';

window.logAndThrow = logAndThrow;

// UNTRUST-ALLOW-NULLISH: The browser returns null when the document has no root element; the following guard avoids mounting React into an absent DOM node.
const ROOT: HTMLElement | null = document.getElementById('root');
if (ROOT) createRoot(ROOT).render(<App />);
