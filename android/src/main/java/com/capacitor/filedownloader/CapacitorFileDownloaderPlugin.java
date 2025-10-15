package com.capacitor.filedownloader;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.Timer;
import java.util.TimerTask;

import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

@CapacitorPlugin(name = "CapacitorFileDownloader")
public class CapacitorFileDownloaderPlugin extends Plugin {

    private static final String TAG = "FileDownloader";
    private DownloadManager downloadManager;
    private OkHttpClient httpClient;
    private Map<String, Long> downloadIds = new HashMap<>();
    private Map<String, String> downloadPaths = new HashMap<>();
    private Map<String, Timer> progressTimers = new HashMap<>();
    private Map<String, Long> lastStatusLogTime = new HashMap<>();
    private Map<String, Long> pausedStartTime = new HashMap<>();
    // Downloads that we intentionally force to complete regardless of DownloadManager status
    private Set<String> forceCompleteIds = new HashSet<>();
    private BroadcastReceiver downloadCompleteReceiver;
    private Handler mainHandler;

    @Override
    public void load() {
        super.load();
        downloadManager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        mainHandler = new Handler(Looper.getMainLooper());
        httpClient = new OkHttpClient.Builder().build();
        
        // Plugin loaded
        
        // Register broadcast receiver for download completion
        downloadCompleteReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long downloadId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                handleDownloadComplete(downloadId);
            }
        };
        
        try {
            IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                getContext().registerReceiver(downloadCompleteReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
                getContext().registerReceiver(downloadCompleteReceiver, filter);
            }
        } catch (Exception e) {
            Log.e(TAG, "!!! FAILED to register broadcast receiver !!!", e);
            e.printStackTrace();
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (downloadCompleteReceiver != null) {
            try {
                getContext().unregisterReceiver(downloadCompleteReceiver);
            } catch (Exception e) {
                Log.e(TAG, "Error unregistering receiver", e);
            }
        }
        
        // Cancel all progress timers
        for (Timer timer : progressTimers.values()) {
            timer.cancel();
        }
        progressTimers.clear();
        
        super.handleOnDestroy();
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String fileName = call.getString("fileName");
        String directory = call.getString("directory", "downloads");

        if (url == null || url.isEmpty()) {
            call.reject("URL is required");
            return;
        }

        if (fileName == null || fileName.isEmpty()) {
            call.reject("fileName is required");
            return;
        }

        try {
            // Determine save location
            File downloadDir = new File(getContext().getExternalFilesDir(null), directory);
            if (!downloadDir.exists()) {
                downloadDir.mkdirs();
            }

            File destinationFile = new File(downloadDir, fileName);
            
            // Create an ID for this OkHttp download (no DownloadManager ID)
            long timestampId = System.currentTimeMillis();
            String downloadIdStr = String.valueOf(timestampId);
            downloadIds.put(downloadIdStr, timestampId);
            downloadPaths.put(downloadIdStr, destinationFile.getAbsolutePath());

            // Start OkHttp download

            // Build request with optional headers
            Request.Builder reqBuilder = new Request.Builder().url(url);
            JSObject headers = call.getObject("headers");
            if (headers != null) {
                Iterator<String> keys = headers.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    reqBuilder.addHeader(key, headers.getString(key));
                }
            }
            Request request = reqBuilder.build();

            // Execute asynchronously to avoid blocking main thread
            Call httpCall = httpClient.newCall(request);

            // Provide immediate response with id & path
            JSObject result = new JSObject();
            result.put("id", downloadIdStr);
            result.put("filePath", destinationFile.getAbsolutePath());
            call.resolve(result);

            new Thread(() -> {
                try (Response response = httpCall.execute()) {
                    if (!response.isSuccessful()) {
                        Log.e(TAG, "HTTP error: " + response.code());
                        JSObject errorData = new JSObject();
                        errorData.put("id", downloadIdStr);
                        errorData.put("error", "HTTP " + response.code());
                        notifyListeners("error", errorData);
                        return;
                    }

                    long totalBytes = 0L;
                    if (response.body() != null) {
                        totalBytes = response.body().contentLength();
                    }

                    InputStream in = response.body() != null ? response.body().byteStream() : null;
                    if (in == null) {
                        JSObject errorData = new JSObject();
                        errorData.put("id", downloadIdStr);
                        errorData.put("error", "Empty body");
                        notifyListeners("error", errorData);
                        return;
                    }

                    byte[] buffer = new byte[8192];
                    long downloaded = 0L;
                    int read;
                    try (FileOutputStream out = new FileOutputStream(destinationFile)) {
                        while ((read = in.read(buffer)) != -1) {
                            out.write(buffer, 0, read);
                            downloaded += read;

                            // progress
                            int progress = 0;
                            if (totalBytes > 0) {
                                progress = (int) ((downloaded * 100L) / totalBytes);
                            }
                            JSObject progressData = new JSObject();
                            progressData.put("id", downloadIdStr);
                            progressData.put("progress", progress);
                            progressData.put("bytesDownloaded", downloaded);
                            progressData.put("totalBytes", totalBytes);
                            notifyListeners("progress", progressData);
                        }
                        out.flush();
                    }

                    // final 100% if content-length known
                    if (totalBytes > 0) {
                        JSObject finalProgressData = new JSObject();
                        finalProgressData.put("id", downloadIdStr);
                        finalProgressData.put("progress", 100);
                        finalProgressData.put("bytesDownloaded", totalBytes);
                        finalProgressData.put("totalBytes", totalBytes);
                        notifyListeners("progress", finalProgressData);
                    }

                    // complete
                    JSObject completeData = new JSObject();
                    completeData.put("id", downloadIdStr);
                    completeData.put("filePath", destinationFile.getAbsolutePath());
                    notifyListeners("complete", completeData);

                } catch (Exception ex) {
                    Log.e(TAG, "OkHttp download failed", ex);
                    JSObject errorData = new JSObject();
                    errorData.put("id", downloadIdStr);
                    errorData.put("error", ex.getMessage());
                    notifyListeners("error", errorData);
                }
            }).start();

        } catch (Exception e) {
            Log.e(TAG, "Error starting download", e);
            call.reject("Failed to start download: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        call.reject("Pause is not supported by Android DownloadManager. Use cancel instead.");
    }

    @PluginMethod
    public void resume(PluginCall call) {
        call.reject("Resume is not supported by Android DownloadManager.");
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        String id = call.getString("id");
        
        if (id == null || id.isEmpty()) {
            call.reject("Download id is required");
            return;
        }

        Long downloadId = downloadIds.get(id);
        if (downloadId == null) {
            call.reject("Download not found");
            return;
        }

        try {
            downloadManager.remove(downloadId);
            
            // Stop progress monitoring
            stopProgressMonitoring(id);
            
            // Clean up
            downloadIds.remove(id);
            downloadPaths.remove(id);
            
            call.resolve();
        } catch (Exception e) {
            Log.e(TAG, "Error canceling download", e);
            call.reject("Failed to cancel download: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkAllDownloads(PluginCall call) {
        try {
            Log.d(TAG, "=== Checking ALL downloads in DownloadManager ===");
            DownloadManager.Query query = new DownloadManager.Query();
            Cursor cursor = downloadManager.query(query);
            
            if (cursor != null) {
                int count = cursor.getCount();
                Log.d(TAG, "Total downloads in system: " + count);
                
                while (cursor.moveToNext()) {
                    long id = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_ID));
                    int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    String uri = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_URI));
                    
                    Log.d(TAG, "  Download ID: " + id + ", Status: " + status + " (" + getStatusString(status) + "), URI: " + uri);
                }
                cursor.close();
                
                call.resolve(new JSObject().put("count", count));
            } else {
                Log.w(TAG, "Query returned null cursor");
                call.reject("Query failed");
            }
        } catch (Exception e) {
            Log.e(TAG, "Error checking downloads", e);
            call.reject("Error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        String id = call.getString("id");
        
        if (id == null || id.isEmpty()) {
            call.reject("Download id is required");
            return;
        }

        Long downloadId = downloadIds.get(id);
        if (downloadId == null) {
            call.reject("Download not found");
            return;
        }

        try {
            DownloadManager.Query query = new DownloadManager.Query();
            query.setFilterById(downloadId);
            
            Cursor cursor = downloadManager.query(query);
            if (cursor != null && cursor.moveToFirst()) {
                int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                int bytesDownloaded = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                int bytesTotal = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                
                JSObject result = new JSObject();
                result.put("id", id);
                result.put("status", getStatusString(status));
                
                int progress = 0;
                if (bytesTotal > 0) {
                    progress = (int) ((bytesDownloaded * 100L) / bytesTotal);
                }
                result.put("progress", progress);
                
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    result.put("filePath", downloadPaths.get(id));
                } else if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    result.put("error", getErrorReason(reason));
                }
                
                cursor.close();
                call.resolve(result);
            } else {
                call.reject("Download not found in system");
            }
        } catch (Exception e) {
            Log.e(TAG, "Error getting status", e);
            call.reject("Failed to get status: " + e.getMessage());
        }
    }

    private void startProgressMonitoring(String downloadIdStr, long downloadId) {
        Timer timer = new Timer();
        timer.scheduleAtFixedRate(new TimerTask() {
            @Override
            public void run() {
                updateProgress(downloadIdStr, downloadId);
            }
        }, 0, 500); // Update every 500ms
        
        progressTimers.put(downloadIdStr, timer);
    }

    private void stopProgressMonitoring(String downloadIdStr) {
        Timer timer = progressTimers.get(downloadIdStr);
        if (timer != null) {
            timer.cancel();
            progressTimers.remove(downloadIdStr);
        }
    }

    private void updateProgress(String downloadIdStr, long downloadId) {
        try {
            DownloadManager.Query query = new DownloadManager.Query();
            query.setFilterById(downloadId);
            
            Cursor cursor = downloadManager.query(query);
            if (cursor != null && cursor.moveToFirst()) {
                int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long bytesDownloaded = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long bytesTotal = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                
                // Minimal status tracking
                long currentTime = System.currentTimeMillis();
                
                // Check if download is actually complete (bytes match) regardless of status
                if (bytesTotal > 0 && bytesDownloaded >= bytesTotal) {
                    Log.d(TAG, "!!! Download " + downloadIdStr + " COMPLETE (bytes match: " + bytesDownloaded + "/" + bytesTotal + ") - Current status: " + getStatusString(status));
                    stopProgressMonitoring(downloadIdStr);
                    forceCompleteIds.add(downloadIdStr);
                    handleDownloadComplete(downloadId);
                } else if (status == DownloadManager.STATUS_RUNNING || status == DownloadManager.STATUS_PAUSED || status == DownloadManager.STATUS_PENDING) {
                    int progress = 0;
                    if (bytesTotal > 0) {
                        progress = (int) ((bytesDownloaded * 100L) / bytesTotal);
                    }
                    
                    JSObject progressData = new JSObject();
                    progressData.put("id", downloadIdStr);
                    progressData.put("progress", progress);
                    progressData.put("bytesDownloaded", bytesDownloaded);
                    progressData.put("totalBytes", bytesTotal);
                    
                    notifyListeners("progress", progressData);
                    
                    // No verbose periodic logging
                    
                    // Track when download gets paused
                    if (status == DownloadManager.STATUS_PAUSED) {
                        if (!pausedStartTime.containsKey(downloadIdStr)) {
                            pausedStartTime.put(downloadIdStr, currentTime);
                            Log.w(TAG, "Download " + downloadIdStr + " paused at " + progress + "% - starting timeout timer");
                        }
                        
                        // Check if paused for too long (30 seconds)
                        Long pauseStart = pausedStartTime.get(downloadIdStr);
                        if (pauseStart != null && (currentTime - pauseStart) > 30000) {
                            Log.w(TAG, "Download paused for 30+ seconds at " + progress + "% - forcing completion");
                            stopProgressMonitoring(downloadIdStr);
                            pausedStartTime.remove(downloadIdStr);
                            forceCompleteIds.add(downloadIdStr);
                            handleDownloadComplete(downloadId);
                        }
                    } else {
                        // Clear pause timer if download resumes
                        pausedStartTime.remove(downloadIdStr);
                    }
                } else if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    // Stop monitoring when completed
                    // Completed in progress check
                    stopProgressMonitoring(downloadIdStr);
                    // Manually trigger complete handler since broadcast may not fire
                    handleDownloadComplete(downloadId);
                } else if (status == DownloadManager.STATUS_FAILED) {
                    Log.e(TAG, "Download " + downloadIdStr + " FAILED in progress check");
                    stopProgressMonitoring(downloadIdStr);
                    handleDownloadComplete(downloadId);
                }
                
                cursor.close();
            } else {
                Log.w(TAG, "No cursor data for download: " + downloadIdStr);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error updating progress", e);
            e.printStackTrace();
        }
    }

    private void handleDownloadComplete(long downloadId) {
        // handle completion
        
        // Find the download ID string
        String downloadIdStr = null;
        for (Map.Entry<String, Long> entry : downloadIds.entrySet()) {
            if (entry.getValue() == downloadId) {
                downloadIdStr = entry.getKey();
                break;
            }
        }
        
        if (downloadIdStr == null) {
            Log.w(TAG, "Download ID " + downloadId + " not found in tracking map");
            Log.w(TAG, "This might be a download from a previous app session");
            return;
        }

        final String finalDownloadIdStr = downloadIdStr;
        // Found tracked download

        // Stop progress monitoring
        stopProgressMonitoring(finalDownloadIdStr);

        try {
            DownloadManager.Query query = new DownloadManager.Query();
            query.setFilterById(downloadId);
            
            Cursor cursor = downloadManager.query(query);
            
            if (cursor == null) {
                Log.e(TAG, "ERROR: Cursor is null from DownloadManager!");
                return;
            }
            
            if (!cursor.moveToFirst()) {
                Log.e(TAG, "ERROR: Cursor is empty - no data returned");
                cursor.close();
                return;
            }
            
            int statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
            int bytesDownloadedIndex = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
            int bytesTotalIndex = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
            
            int status = cursor.getInt(statusIndex);
            long bytesDownloaded = cursor.getLong(bytesDownloadedIndex);
            long bytesTotal = cursor.getLong(bytesTotalIndex);
            
            boolean isForceComplete = forceCompleteIds.contains(finalDownloadIdStr);

            if (status == DownloadManager.STATUS_SUCCESSFUL || isForceComplete) {
                String filePath = downloadPaths.get(finalDownloadIdStr);
                
                // Send final 100% progress event
                JSObject finalProgressData = new JSObject();
                finalProgressData.put("id", finalDownloadIdStr);
                finalProgressData.put("progress", 100);
                finalProgressData.put("bytesDownloaded", bytesTotal);
                finalProgressData.put("totalBytes", bytesTotal);
                
                notifyListeners("progress", finalProgressData);
                
                // Send complete event
                JSObject completeData = new JSObject();
                completeData.put("id", finalDownloadIdStr);
                completeData.put("filePath", filePath);
                
                notifyListeners("complete", completeData);

                // Cleanup
                forceCompleteIds.remove(finalDownloadIdStr);
                
            } else if (status == DownloadManager.STATUS_FAILED) {
                int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                String errorMsg = getErrorReason(reason);
                
                JSObject errorData = new JSObject();
                errorData.put("id", finalDownloadIdStr);
                errorData.put("error", errorMsg);
                
                notifyListeners("error", errorData);
                
                Log.e(TAG, "Download failed: " + finalDownloadIdStr + " - " + errorMsg);
            } else {
                Log.w(TAG, ">>> UNEXPECTED STATUS: " + status + " <<<");
                Log.w(TAG, "Status name: " + getStatusString(status));
                
                // Even if status is unexpected, if bytes match, send complete
                if (bytesTotal > 0 && bytesDownloaded == bytesTotal) {
                    Log.d(TAG, "Bytes match, forcing complete event");
                    String filePath = downloadPaths.get(finalDownloadIdStr);
                    
                    JSObject finalProgressData = new JSObject();
                    finalProgressData.put("id", finalDownloadIdStr);
                    finalProgressData.put("progress", 100);
                    finalProgressData.put("bytesDownloaded", bytesTotal);
                    finalProgressData.put("totalBytes", bytesTotal);
                    notifyListeners("progress", finalProgressData);
                    
                    JSObject completeData = new JSObject();
                    completeData.put("id", finalDownloadIdStr);
                    completeData.put("filePath", filePath);
                    notifyListeners("complete", completeData);
                }
            }
            
            cursor.close();
            Log.d(TAG, "=================================================");
        } catch (Exception e) {
            Log.e(TAG, "!!! EXCEPTION in handleDownloadComplete !!!", e);
            e.printStackTrace();
        }
    }

    private String getStatusString(int status) {
        switch (status) {
            case DownloadManager.STATUS_PENDING:
                return "pending";
            case DownloadManager.STATUS_RUNNING:
                return "downloading";
            case DownloadManager.STATUS_PAUSED:
                return "paused";
            case DownloadManager.STATUS_SUCCESSFUL:
                return "completed";
            case DownloadManager.STATUS_FAILED:
                return "failed";
            default:
                return "unknown";
        }
    }

    private String getErrorReason(int reason) {
        switch (reason) {
            case DownloadManager.ERROR_CANNOT_RESUME:
                return "Cannot resume download";
            case DownloadManager.ERROR_DEVICE_NOT_FOUND:
                return "No external storage device found";
            case DownloadManager.ERROR_FILE_ALREADY_EXISTS:
                return "File already exists";
            case DownloadManager.ERROR_FILE_ERROR:
                return "Storage error";
            case DownloadManager.ERROR_HTTP_DATA_ERROR:
                return "HTTP data error";
            case DownloadManager.ERROR_INSUFFICIENT_SPACE:
                return "Insufficient storage space";
            case DownloadManager.ERROR_TOO_MANY_REDIRECTS:
                return "Too many redirects";
            case DownloadManager.ERROR_UNHANDLED_HTTP_CODE:
                return "Unhandled HTTP response code";
            default:
                return "Unknown error";
        }
    }
}

