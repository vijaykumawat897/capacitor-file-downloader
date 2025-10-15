import { useState, useEffect, useCallback, useRef } from 'react';
import { fileDownloader } from './wrapper';
import type { DownloadOptions, ProgressEvent, DownloadResult } from './definitions';

/**
 * React hook for file downloading with progress tracking
 */
export function useFileDownloader() {
  const [downloads, setDownloads] = useState<Map<string, DownloadState>>(new Map());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const updateDownload = useCallback((id: string, update: Partial<DownloadState>) => {
    if (!isMountedRef.current) return;
    
    setDownloads((prev: Map<string, DownloadState>) => {
      const newMap = new Map(prev);
      const existing = newMap.get(id) || {};
      newMap.set(id, { ...existing, ...update } as DownloadState);
      return newMap;
    });
  }, []);

  const download = useCallback(async (options: DownloadOptions): Promise<DownloadResult> => {
    const result = await fileDownloader.download(options, {
      onProgress: (progress: ProgressEvent) => {
        updateDownload(progress.id, {
          id: progress.id,
          progress: progress.progress,
          bytesDownloaded: progress.bytesDownloaded,
          totalBytes: progress.totalBytes,
          status: 'downloading',
        });
      },
      onComplete: (complete) => {
        updateDownload(complete.id, {
          id: complete.id,
          status: 'completed',
          progress: 100,
          filePath: complete.filePath,
          webViewUrl: fileDownloader.getWebViewPath(complete.filePath),
        });
      },
      onError: (error) => {
        updateDownload(error.id, {
          id: error.id,
          status: 'error',
          error: error.error,
        });
      },
    });

    // Initialize download state
    updateDownload(result.id, {
      id: result.id,
      status: 'pending',
      progress: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
      filePath: result.filePath,
    });

    return result;
  }, [updateDownload]);

  const pause = useCallback(async (id: string) => {
    try {
      if (!fileDownloader.isPauseResumeSupported()) {
        console.warn('Pause is not supported on this platform (Android). Use cancel instead.');
        throw new Error('Pause is not supported on Android');
      }
      await fileDownloader.pause(id);
      updateDownload(id, { status: 'paused' });
    } catch (error) {
      console.error('Pause failed:', error);
      throw error;
    }
  }, [updateDownload]);

  const resume = useCallback(async (id: string) => {
    try {
      if (!fileDownloader.isPauseResumeSupported()) {
        console.warn('Resume is not supported on this platform (Android).');
        throw new Error('Resume is not supported on Android');
      }
      await fileDownloader.resume(id);
      updateDownload(id, { status: 'downloading' });
    } catch (error) {
      console.error('Resume failed:', error);
      throw error;
    }
  }, [updateDownload]);

  const cancel = useCallback(async (id: string) => {
    try {
      await fileDownloader.cancel(id);
      setDownloads((prev: Map<string, DownloadState>) => {
        const newMap = new Map(prev);
        newMap.delete(id);
        return newMap;
      });
    } catch (error) {
      console.error('Cancel failed:', error);
      throw error;
    }
  }, []);

  const getDownload = useCallback((id: string): DownloadState | undefined => {
    return downloads.get(id);
  }, [downloads]);

  const getAllDownloads = useCallback((): DownloadState[] => {
    return Array.from(downloads.values());
  }, [downloads]);

  return {
    download,
    pause,
    resume,
    cancel,
    getDownload,
    getAllDownloads,
    downloads: Array.from(downloads.values()),
    isPauseResumeSupported: fileDownloader.isPauseResumeSupported(),
  };
}

export interface DownloadState {
  id: string;
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'error';
  progress: number;
  bytesDownloaded: number;
  totalBytes: number;
  filePath?: string;
  webViewUrl?: string;
  error?: string;
}

/**
 * Hook for downloading a single file
 */
export function useDownload(url?: string, fileName?: string, directory?: string) {
  const [state, setState] = useState<DownloadState>({
    id: '',
    status: 'pending',
    progress: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
  });

  const downloadFile = useCallback(async (
    downloadUrl?: string,
    downloadFileName?: string,
    downloadDirectory?: string
  ) => {
    const finalUrl = downloadUrl || url;
    const finalFileName = downloadFileName || fileName;
    const finalDirectory = downloadDirectory || directory;

    if (!finalUrl || !finalFileName) {
      throw new Error('URL and fileName are required');
    }

    const result = await fileDownloader.download(
      {
        url: finalUrl,
        fileName: finalFileName,
        directory: finalDirectory,
      },
      {
        onProgress: (progress) => {
          setState({
            id: progress.id,
            status: 'downloading',
            progress: progress.progress,
            bytesDownloaded: progress.bytesDownloaded,
            totalBytes: progress.totalBytes,
          });
        },
        onComplete: (complete) => {
          setState({
            id: complete.id,
            status: 'completed',
            progress: 100,
            bytesDownloaded: 0,
            totalBytes: 0,
            filePath: complete.filePath,
            webViewUrl: fileDownloader.getWebViewPath(complete.filePath),
          });
        },
        onError: (error) => {
          setState((prev: DownloadState) => ({
            ...prev,
            id: error.id,
            status: 'error',
            error: error.error,
          }));
        },
      }
    );

    setState((prev: DownloadState) => ({
      ...prev,
      id: result.id,
      status: 'pending',
    }));

    return result;
  }, [url, fileName, directory]);

  const reset = useCallback(() => {
    setState({
      id: '',
      status: 'pending',
      progress: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
    });
  }, []);

  return {
    ...state,
    download: downloadFile,
    reset,
  };
}

