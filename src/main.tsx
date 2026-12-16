import React from 'react';
import ReactDOM from 'react-dom/client';
import { FutureApp } from './FutureApp';
import { THEME, applyTheme } from './embed';

applyTheme(THEME);

const root = document.getElementById('root');
if (!root) throw new Error('Could not find root element to mount to');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <FutureApp />
  </React.StrictMode>
);
