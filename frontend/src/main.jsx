import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';

class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Application rendering failed', error, info);
  }

  render() {
    if (this.state.hasError) {
      return <main className="app-failure" role="alert"><h1>SAFM could not load this page</h1><p>Please reload the application. If the problem continues, contact your system administrator.</p><button onClick={() => window.location.reload()}>Reload</button></main>;
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></ErrorBoundary>
  </React.StrictMode>,
);
