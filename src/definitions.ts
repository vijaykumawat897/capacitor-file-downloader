import type { PluginListenerHandle } from '@capacitor/core';

export interface CapacitorFileDownloaderPlugin {
  /**
   * Start downloading a file
   * @param options Download options including url, fileName, and optional directory
   * @returns Promise with download id and file path
   */
  download(options: DownloadOptions): Promise<DownloadResult>;

  /**
   * Pause an active download
   * @param options Options with download id
   */
  pause(options: DownloadIdOptions): Promise<void>;

  /**
   * Resume a paused download
   * @param options Options with download id
   */
  resume(options: DownloadIdOptions): Promise<void>;

  /**
   * Cancel an active or paused download
   * @param options Options with download id
   */
  cancel(options: DownloadIdOptions): Promise<void>;

  /**
   * Get the status of a download
   * @param options Options with download id
   */
  getStatus(options: DownloadIdOptions): Promise<DownloadStatus>;

  /**
   * Add a listener for download progress events
   * @param eventName Event name ('progress')
   * @param listenerFunc Callback function that receives progress updates
   */
  addListener(
    eventName: 'progress',
    listenerFunc: (progress: ProgressEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;

  /**
   * Add a listener for download completion events
   * @param eventName Event name ('complete')
   * @param listenerFunc Callback function that receives completion info
   */
  addListener(
    eventName: 'complete',
    listenerFunc: (result: DownloadCompleteEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;

  /**
   * Add a listener for download error events
   * @param eventName Event name ('error')
   * @param listenerFunc Callback function that receives error info
   */
  addListener(
    eventName: 'error',
    listenerFunc: (error: DownloadErrorEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;

  /**
   * Remove all listeners for this plugin
   */
  removeAllListeners(): Promise<void>;
}

export interface DownloadOptions {
  /**
   * The URL to download from
   */
  url: string;

  /**
   * The name to save the file as
   */
  fileName: string;

  /**
   * Optional directory to save to (defaults to app's Documents/Files directory)
   * Can be a subdirectory like 'videos' or 'downloads'
   */
  directory?: string;

  /**
   * Optional headers for the download request
   */
  headers?: { [key: string]: string };
}

export interface DownloadResult {
  /**
   * Unique identifier for this download
   */
  id: string;

  /**
   * Native file path where the file will be/is saved
   */
  filePath: string;
}

export interface DownloadIdOptions {
  /**
   * The download id to operate on
   */
  id: string;
}

export interface DownloadStatus {
  /**
   * The download id
   */
  id: string;

  /**
   * Current status of the download
   */
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'cancelled';

  /**
   * Current progress (0-100)
   */
  progress: number;

  /**
   * File path (available when completed)
   */
  filePath?: string;

  /**
   * Error message (available when failed)
   */
  error?: string;
}

export interface ProgressEvent {
  /**
   * The download id
   */
  id: string;

  /**
   * Download progress (0-100)
   */
  progress: number;

  /**
   * Bytes downloaded
   */
  bytesDownloaded: number;

  /**
   * Total bytes to download (-1 if unknown)
   */
  totalBytes: number;
}

export interface DownloadCompleteEvent {
  /**
   * The download id
   */
  id: string;

  /**
   * Native file path where the file is saved
   */
  filePath: string;
}

export interface DownloadErrorEvent {
  /**
   * The download id
   */
  id: string;

  /**
   * Error message
   */
  error: string;
}

