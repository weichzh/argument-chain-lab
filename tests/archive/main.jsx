import React from 'react';
import { createRoot } from 'react-dom/client';
import ArchiveApp from './App.jsx';
import '../../src/styles.css';
import '../../src/styles-stance.css';
import '../../src/styles-survey.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><ArchiveApp /></React.StrictMode>,
);
