import { Capacitor } from '@capacitor/core';
import { CapacitorFileDownloader } from './index';
import type {
  DownloadOptions,
  DownloadResult,
  ProgressEvent,
  DownloadCompleteEvent,
  DownloadErrorEvent,
  DownloadStatus,
} from './definitions';

/**
 * Enhanced wrapper for Capacitor File Downloader with Ionic/React integration
 * Provides additional utilities for working with downloaded files in WebView
 */
export class FileDownloaderWrapper {
  private activeDownloads: Map<string, DownloadResult> = new Map();
  private progressCallbacks: Map<string, (progress: ProgressEvent) => void> = new Map();
  private completeCallbacks: Map<string, (result: DownloadCompleteEvent) => void> = new Map();
  private errorCallbacks: Map<string, (error: DownloadErrorEvent) => void> = new Map();

  constructor() {
    // Set up global event listeners
    this.setupListeners();
  }

  private setupListeners() {
    // Progress listener
    CapacitorFileDownloader.addListener('progress', (event: ProgressEvent) => {
      const callback = this.progressCallbacks.get(event.id);
      if (callback) {
        callback(event);
      }
    });

    // Complete listener
    CapacitorFileDownloader.addListener('complete', (event: DownloadCompleteEvent) => {
      const callback = this.completeCallbacks.get(event.id);
      if (callback) {
        callback(event);
      }
      // Clean up callbacks for this download
      this.progressCallbacks.delete(event.id);
      this.completeCallbacks.delete(event.id);
      this.errorCallbacks.delete(event.id);
      this.activeDownloads.delete(event.id);
    });

    // Error listener
    CapacitorFileDownloader.addListener('error', (event: DownloadErrorEvent) => {
      const callback = this.errorCallbacks.get(event.id);
      if (callback) {
        callback(event);
      }
      // Clean up callbacks for this download
      this.progressCallbacks.delete(event.id);
      this.completeCallbacks.delete(event.id);
      this.errorCallbacks.delete(event.id);
      this.activeDownloads.delete(event.id);
    });
  }

  /**
   * Download a file with progress tracking
   */
  async download(
    options: DownloadOptions,
    callbacks?: {
      onProgress?: (progress: ProgressEvent) => void;
      onComplete?: (result: DownloadCompleteEvent) => void;
      onError?: (error: DownloadErrorEvent) => void;
    }
  ): Promise<DownloadResult> {
    const result = await CapacitorFileDownloader.download(options);

    // Store download info
    this.activeDownloads.set(result.id, result);

    // Register callbacks
    if (callbacks?.onProgress) {
      this.progressCallbacks.set(result.id, callbacks.onProgress);
    }
    if (callbacks?.onComplete) {
      this.completeCallbacks.set(result.id, callbacks.onComplete);
    }
    if (callbacks?.onError) {
      this.errorCallbacks.set(result.id, callbacks.onError);
    }

    return result;
  }

  /**
   * Pause a download (iOS only - on Android, this will throw an error)
   * Check platform before calling: Capacitor.getPlatform() === 'ios'
   */
  async pause(id: string): Promise<void> {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      throw new Error('Pause is not supported on Android. Android DownloadManager does not support pause/resume. Use cancel() instead.');
    }
    return CapacitorFileDownloader.pause({ id });
  }

  /**
   * Resume a paused download (iOS only - on Android, this will throw an error)
   * Check platform before calling: Capacitor.getPlatform() === 'ios'
   */
  async resume(id: string): Promise<void> {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      throw new Error('Resume is not supported on Android. Android DownloadManager does not support pause/resume.');
    }
    return CapacitorFileDownloader.resume({ id });
  }

  /**
   * Check if pause/resume is supported on current platform
   */
  isPauseResumeSupported(): boolean {
    return Capacitor.getPlatform() === 'ios';
  }

  /**
   * Cancel a download
   */
  async cancel(id: string): Promise<void> {
    await CapacitorFileDownloader.cancel({ id });
    
    // Clean up callbacks
    this.progressCallbacks.delete(id);
    this.completeCallbacks.delete(id);
    this.errorCallbacks.delete(id);
    this.activeDownloads.delete(id);
  }

  /**
   * Get the status of a download
   */
  async getStatus(id: string): Promise<DownloadStatus> {
    return CapacitorFileDownloader.getStatus({ id });
  }

  /**
   * Convert a native file path to a WebView-safe URL
   * This is essential for displaying downloaded videos/images in the WebView
   */
  getWebViewPath(nativeFilePath: string): string {
    return Capacitor.convertFileSrc(nativeFilePath);
  }

  /**
   * Download a video file optimized for offline playback
   */
  async downloadVideo(
    url: string,
    fileName: string,
    onProgress?: (progress: ProgressEvent) => void
  ): Promise<{ id: string; filePath: string; webViewUrl: string }> {
    const result = await this.download(
      {
        url,
        fileName,
        directory: 'videos',
      },
      {
        onProgress,
      }
    );

    return {
      id: result.id,
      filePath: result.filePath,
      webViewUrl: this.getWebViewPath(result.filePath),
    };
  }

  /**
   * Get all active downloads
   */
  getActiveDownloads(): DownloadResult[] {
    return Array.from(this.activeDownloads.values());
  }

  /**
   * Clean up all listeners and callbacks
   */
  async cleanup(): Promise<void> {
    this.progressCallbacks.clear();
    this.completeCallbacks.clear();
    this.errorCallbacks.clear();
    this.activeDownloads.clear();
    await CapacitorFileDownloader.removeAllListeners();
  }
}

// Export singleton instance
export const fileDownloader = new FileDownloaderWrapper();

