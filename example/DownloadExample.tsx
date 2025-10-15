/**
 * Complete example of using Capacitor File Downloader in an Ionic React app
 * 
 * This example demonstrates:
 * - Downloading multiple files
 * - Progress tracking
 * - Offline video playback
 * - Cancel functionality
 * - Error handling
 */

import React, { useState } from 'react';
import {
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  IonButton,
  IonProgressBar,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonAlert,
} from '@ionic/react';
import { cloudDownloadOutline, trashOutline } from 'ionicons/icons';
import { useFileDownloader } from 'capacitor-file-downloader';

// Sample videos to download
const SAMPLE_VIDEOS = [
  {
    id: 1,
    title: 'Sample Video 1',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    thumbnail: 'https://via.placeholder.com/300x200?text=Video+1',
  },
  {
    id: 2,
    title: 'Sample Video 2',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    thumbnail: 'https://via.placeholder.com/300x200?text=Video+2',
  },
  {
    id: 3,
    title: 'Sample Video 3',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    thumbnail: 'https://via.placeholder.com/300x200?text=Video+3',
  },
];

const DownloadExample: React.FC = () => {
  const { downloads, download, cancel } = useFileDownloader();
  const [selectedVideo, setSelectedVideo] = useState<number | null>(null);
  const [showAlert, setShowAlert] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');

  const handleDownload = async (video: typeof SAMPLE_VIDEOS[0]) => {
    try {
      await download({
        url: video.url,
        fileName: `video-${video.id}.mp4`,
        directory: 'videos',
      });
      
      setAlertMessage(`Started downloading: ${video.title}`);
      setShowAlert(true);
    } catch (error) {
      console.error('Download failed:', error);
      setAlertMessage(`Failed to start download: ${error}`);
      setShowAlert(true);
    }
  };

  const handleCancel = async (downloadId: string) => {
    try {
      await cancel(downloadId);
      setAlertMessage('Download cancelled');
      setShowAlert(true);
    } catch (error) {
      console.error('Cancel failed:', error);
      setAlertMessage(`Failed to cancel: ${error}`);
      setShowAlert(true);
    }
  };

  const getDownloadForVideo = (videoId: number) => {
    return downloads.find(d => d.filePath?.includes(`video-${videoId}.mp4`));
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar color="primary">
          <IonTitle>Video Downloader</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent fullscreen>
        <IonHeader collapse="condense">
          <IonToolbar>
            <IonTitle size="large">Video Downloader</IonTitle>
          </IonToolbar>
        </IonHeader>

        {/* Available Videos */}
        <IonCard>
          <IonCardHeader>
            <IonCardTitle>Available Videos</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonList>
              {SAMPLE_VIDEOS.map((video) => {
                const downloadStatus = getDownloadForVideo(video.id);
                const isDownloading = downloadStatus?.status === 'downloading';
                const isCompleted = downloadStatus?.status === 'completed';

                return (
                  <IonItem key={video.id}>
                    <IonLabel>
                      <h2>{video.title}</h2>
                      {isDownloading && (
                        <p>Downloading: {downloadStatus.progress.toFixed(1)}%</p>
                      )}
                      {isCompleted && <p style={{ color: 'green' }}>✓ Downloaded</p>}
                      {!downloadStatus && <p>Not downloaded</p>}
                    </IonLabel>

                    {!downloadStatus && (
                      <IonButton
                        slot="end"
                        onClick={() => handleDownload(video)}
                      >
                        <IonIcon icon={cloudDownloadOutline} />
                      </IonButton>
                    )}

                    {isDownloading && (
                      <IonButton
                        slot="end"
                        color="danger"
                        onClick={() => handleCancel(downloadStatus.id)}
                      >
                        Cancel
                      </IonButton>
                    )}

                    {isCompleted && (
                      <IonButton
                        slot="end"
                        color="success"
                        onClick={() => setSelectedVideo(video.id)}
                      >
                        Play
                      </IonButton>
                    )}
                  </IonItem>
                );
              })}
            </IonList>
          </IonCardContent>
        </IonCard>

        {/* Active Downloads */}
        {downloads.length > 0 && (
          <IonCard>
            <IonCardHeader>
              <IonCardTitle>Downloads</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              {downloads.map((d) => (
                <div
                  key={d.id}
                  style={{
                    marginBottom: '20px',
                    padding: '10px',
                    border: '1px solid #ddd',
                    borderRadius: '8px',
                  }}
                >
                  <div style={{ marginBottom: '10px' }}>
                    <strong>Status: </strong>
                    <span style={{ textTransform: 'capitalize' }}>{d.status}</span>
                  </div>

                  {d.status === 'downloading' && (
                    <>
                      <IonProgressBar value={d.progress / 100} />
                      <div style={{ marginTop: '5px', fontSize: '12px' }}>
                        <div>{d.progress.toFixed(1)}%</div>
                        <div>
                          {formatBytes(d.bytesDownloaded)} / {formatBytes(d.totalBytes)}
                        </div>
                      </div>
                      <IonButton
                        expand="block"
                        color="danger"
                        size="small"
                        onClick={() => handleCancel(d.id)}
                        style={{ marginTop: '10px' }}
                      >
                        <IonIcon icon={trashOutline} slot="start" />
                        Cancel Download
                      </IonButton>
                    </>
                  )}

                  {d.status === 'completed' && d.webViewUrl && (
                    <div style={{ marginTop: '10px' }}>
                      <p style={{ color: 'green' }}>✓ Download Complete</p>
                    </div>
                  )}

                  {d.status === 'error' && (
                    <div style={{ marginTop: '10px', color: 'red' }}>
                      <p>Error: {d.error || 'Unknown error'}</p>
                    </div>
                  )}
                </div>
              ))}
            </IonCardContent>
          </IonCard>
        )}

        {/* Video Player */}
        {selectedVideo && (
          <IonCard>
            <IonCardHeader>
              <IonCardTitle>
                {SAMPLE_VIDEOS.find(v => v.id === selectedVideo)?.title}
              </IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              {(() => {
                const downloadStatus = getDownloadForVideo(selectedVideo);
                if (downloadStatus?.webViewUrl) {
                  return (
                    <>
                      <video
                        src={downloadStatus.webViewUrl}
                        controls
                        style={{ width: '100%', borderRadius: '8px' }}
                      />
                      <IonButton
                        expand="block"
                        onClick={() => setSelectedVideo(null)}
                        style={{ marginTop: '10px' }}
                      >
                        Close Player
                      </IonButton>
                    </>
                  );
                }
                return <p>Video not available</p>;
              })()}
            </IonCardContent>
          </IonCard>
        )}

        {/* Alert */}
        <IonAlert
          isOpen={showAlert}
          onDidDismiss={() => setShowAlert(false)}
          header="Notification"
          message={alertMessage}
          buttons={['OK']}
        />
      </IonContent>
    </IonPage>
  );
};

export default DownloadExample;

