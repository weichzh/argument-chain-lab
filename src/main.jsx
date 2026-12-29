import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { ReportRoute } from './components/ReportRoute.jsx';
import './styles-base.css';
import './styles-survey.css';
import './styles-questions.css';
import './styles-review.css';
import './styles-report.css';
import './styles-topics.css';
import './styles-reading.css';
import './styles-method.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ReportRoute>{destination => <App destination={destination} />}</ReportRoute>
  </React.StrictMode>,
);
