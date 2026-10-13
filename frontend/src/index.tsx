import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import Router from './routes';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { RedeVisaoProvider } from './contexts/RedeVisaoContext';
import { MarcaPainelProvider } from './contexts/MarcaPainelContext';
import { GlobalHelpProvider } from './contexts/GlobalHelpContext';
import { ToasterProvider } from './components/ui/toast';
import EnterKeyNavigation from './components/EnterKeyNavigation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initSentry } from './lib/sentry';

import './styles/global.css';

initSentry();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);

root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <GlobalHelpProvider>
              <RedeVisaoProvider>
                <MarcaPainelProvider>
                  <ToasterProvider>
                    <EnterKeyNavigation />
                    <Router />
                  </ToasterProvider>
                </MarcaPainelProvider>
              </RedeVisaoProvider>
            </GlobalHelpProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
