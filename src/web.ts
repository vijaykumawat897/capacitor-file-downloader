import { WebPlugin, PluginListenerHandle } from '@capacitor/core';

import type {
  CapacitorFileDownloaderPlugin,
  DownloadOptions,
  DownloadResult,
  DownloadIdOptions,
  DownloadStatus,
  ProgressEvent,
  DownloadCompleteEvent,
  DownloadErrorEvent,
} from './definitions';

export class CapacitorFileDownloaderWeb
  extends WebPlugin
  implements CapacitorFileDownloaderPlugin
{
  async download(options: DownloadOptions): Promise<DownloadResult> {
    console.warn('CapacitorFileDownloader: download not implemented on web');
    
    // Simple web implementation using download attribute
    const link = document.createElement('a');
    link.href = options.url;
    link.download = options.fileName;
    link.click();

    return {
      id: Math.random().toString(36).substring(7),
      filePath: options.fileName,
    };
  }

  async pause(options: DownloadIdOptions): Promise<void> {
    console.warn('CapacitorFileDownloader: pause not implemented on web');
  }

  async resume(options: DownloadIdOptions): Promise<void> {
    console.warn('CapacitorFileDownloader: resume not implemented on web');
  }

  async cancel(options: DownloadIdOptions): Promise<void> {
    console.warn('CapacitorFileDownloader: cancel not implemented on web');
  }

  async getStatus(options: DownloadIdOptions): Promise<DownloadStatus> {
    console.warn('CapacitorFileDownloader: getStatus not implemented on web');
    return {
      id: options.id,
      status: 'completed',
      progress: 100,
    };
  }

  addListener(
    eventName: 'progress',
    listenerFunc: (progress: ProgressEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;
  addListener(
    eventName: 'complete',
    listenerFunc: (result: DownloadCompleteEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;
  addListener(
    eventName: 'error',
    listenerFunc: (error: DownloadErrorEvent) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle;
  addListener(
    eventName: string,
    listenerFunc: (...args: any[]) => void,
  ): Promise<PluginListenerHandle> & PluginListenerHandle {
    const handle = super.addListener(eventName, listenerFunc);
    return handle as Promise<PluginListenerHandle> & PluginListenerHandle;
  }
}

