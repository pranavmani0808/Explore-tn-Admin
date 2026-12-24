import { Component, type ErrorInfo, type ReactNode } from 'react';
import type React from 'react';
import { captureReactException } from '@sentry/react';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Catches render errors anywhere in the app so a crash in one screen shows a
 * recovery screen instead of a blank white page. The error details stay in
 * the browser console; users only see a short message.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Explore TN Admin] screen crashed:', error, info.componentStack);
    captureReactException(error, info);
  }

  private retry = () => this.setState({ error: null });

  private goHome = () => {
    window.location.assign('/');
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          background: '#0b0b0f',
          color: '#f4f4f5',
        }}
      >
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 20px', color: '#a1a1aa', lineHeight: 1.5 }}>
            This screen hit an error. Your data is safe. Try again, or go back to the start.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={this.retry} style={buttonStyle(true)}>
              Try again
            </button>
            <button type="button" onClick={this.goHome} style={buttonStyle(false)}>
              Go to home
            </button>
          </div>
        </div>
      </div>
    );
  }
}

function buttonStyle(primary: boolean): React.CSSProperties {
  return {
    minHeight: 44,
    padding: '10px 18px',
    borderRadius: 10,
    border: primary ? 'none' : '1px solid #3f3f46',
    background: primary ? '#f59e0b' : 'transparent',
    color: primary ? '#111' : '#f4f4f5',
    fontWeight: 600,
    fontSize: 16,
    cursor: 'pointer',
  };
}
