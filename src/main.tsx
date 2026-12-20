import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initPwa } from './game/pwa';
import './styles.css';

initPwa();

interface BoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            background: '#141516',
            color: '#d8c7a3',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            fontFamily: 'sans-serif',
          }}
        >
          <h2 style={{ color: '#f09c4a', marginBottom: 8 }}>炉火同步更新中遇到状态变动</h2>
          <p style={{ color: '#989386', fontSize: 14, maxWidth: 360 }}>
            {this.state.error.message}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: 14,
              padding: '10px 20px',
              borderRadius: 8,
              border: '1px solid #f09c4a',
              background: '#d66a2c',
              color: '#fff',
              fontSize: 15,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            刷新页面恢复
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
