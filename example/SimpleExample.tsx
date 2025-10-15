/**
 * Simple example for quick testing
 * Copy this into your React component to test the plugin
 */

import React from 'react';
import { useDownload } from 'capacitor-file-downloader';

const SimpleDownloadExample: React.FC = () => {
  const { progress, status, webViewUrl, download, reset } = useDownload();

  const handleDownload = () => {
    // Replace with your actual file URL
    download(
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      'test-video.mp4',
      'videos'
    );
  };

  return (
    <div style={{ padding: '20px' }}>
      <h1>Simple Download Test</h1>

      {/* Initial state */}
      {status === 'pending' && (
        <button onClick={handleDownload} style={buttonStyle}>
          Download Test Video
        </button>
      )}

      {/* Downloading state */}
      {status === 'downloading' && (
        <div>
          <h3>Downloading...</h3>
          <progress 
            value={progress} 
            max={100} 
            style={{ width: '100%', height: '30px' }}
          />
          <p style={{ fontSize: '24px', fontWeight: 'bold' }}>
            {progress.toFixed(1)}%
          </p>
        </div>
      )}

      {/* Completed state */}
      {status === 'completed' && webViewUrl && (
        <div>
          <h3>✓ Download Complete!</h3>
          <video 
            src={webViewUrl} 
            controls 
            style={{ width: '100%', maxWidth: '600px' }}
          />
          <br />
          <button onClick={reset} style={buttonStyle}>
            Download Another
          </button>
        </div>
      )}

      {/* Error state */}
      {status === 'error' && (
        <div>
          <h3 style={{ color: 'red' }}>Download Failed</h3>
          <button onClick={reset} style={buttonStyle}>
            Try Again
          </button>
        </div>
      )}
    </div>
  );
};

const buttonStyle: React.CSSProperties = {
  padding: '15px 30px',
  fontSize: '18px',
  backgroundColor: '#3880ff',
  color: 'white',
  border: 'none',
  borderRadius: '8px',
  cursor: 'pointer',
  marginTop: '10px',
};

export default SimpleDownloadExample;

