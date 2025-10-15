import Foundation
import Capacitor

@objc(CapacitorFileDownloaderPlugin)
public class CapacitorFileDownloaderPlugin: CAPPlugin {
    private var downloadTasks: [String: URLSessionDownloadTask] = [:]
    private var downloadData: [String: DownloadData] = [:]
    private var urlSession: URLSession!
    
    struct DownloadData {
        var url: String
        var fileName: String
        var directory: String
        var filePath: String
        var resumeData: Data?
    }
    
    public override func load() {
        super.load()
        
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 60
        config.timeoutIntervalForResource = 600
        urlSession = URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }
    
    @objc func download(_ call: CAPPluginCall) {
        guard let url = call.getString("url") else {
            call.reject("URL is required")
            return
        }
        
        guard let fileName = call.getString("fileName") else {
            call.reject("fileName is required")
            return
        }
        
        let directory = call.getString("directory") ?? "downloads"
        
        guard let downloadURL = URL(string: url) else {
            call.reject("Invalid URL")
            return
        }
        
        // Generate unique download ID
        let downloadId = UUID().uuidString
        
        // Create download request
        var request = URLRequest(url: downloadURL)
        
        // Add custom headers if provided
        if let headers = call.getObject("headers") {
            for (key, value) in headers {
                if let stringValue = value as? String {
                    request.addValue(stringValue, forHTTPHeaderField: key)
                }
            }
        }
        
        // Determine save location
        let fileManager = FileManager.default
        let documentsPath = fileManager.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let downloadDirPath = documentsPath.appendingPathComponent(directory)
        
        // Create directory if needed
        if !fileManager.fileExists(atPath: downloadDirPath.path) {
            try? fileManager.createDirectory(at: downloadDirPath, withIntermediateDirectories: true, attributes: nil)
        }
        
        let filePath = downloadDirPath.appendingPathComponent(fileName).path
        
        // Create download task
        let downloadTask = urlSession.downloadTask(with: request)
        
        // Store download info
        let downloadInfo = DownloadData(
            url: url,
            fileName: fileName,
            directory: directory,
            filePath: filePath,
            resumeData: nil
        )
        
        downloadTasks[downloadId] = downloadTask
        downloadData[downloadId] = downloadInfo
        
        // Start download
        downloadTask.resume()
        
        call.resolve([
            "id": downloadId,
            "filePath": filePath
        ])
    }
    
    @objc func pause(_ call: CAPPluginCall) {
        guard let downloadId = call.getString("id") else {
            call.reject("Download id is required")
            return
        }
        
        guard let downloadTask = downloadTasks[downloadId] else {
            call.reject("Download not found")
            return
        }
        
        downloadTask.cancel { [weak self] resumeData in
            if let data = resumeData {
                self?.downloadData[downloadId]?.resumeData = data
            }
        }
        
        call.resolve()
    }
    
    @objc func resume(_ call: CAPPluginCall) {
        guard let downloadId = call.getString("id") else {
            call.reject("Download id is required")
            return
        }
        
        guard let downloadInfo = downloadData[downloadId] else {
            call.reject("Download not found")
            return
        }
        
        let downloadTask: URLSessionDownloadTask
        
        if let resumeData = downloadInfo.resumeData {
            // Resume from previous data
            downloadTask = urlSession.downloadTask(withResumeData: resumeData)
        } else {
            // Start fresh download
            guard let url = URL(string: downloadInfo.url) else {
                call.reject("Invalid URL")
                return
            }
            downloadTask = urlSession.downloadTask(with: url)
        }
        
        downloadTasks[downloadId] = downloadTask
        downloadTask.resume()
        
        call.resolve()
    }
    
    @objc func cancel(_ call: CAPPluginCall) {
        guard let downloadId = call.getString("id") else {
            call.reject("Download id is required")
            return
        }
        
        guard let downloadTask = downloadTasks[downloadId] else {
            call.reject("Download not found")
            return
        }
        
        downloadTask.cancel()
        downloadTasks.removeValue(forKey: downloadId)
        downloadData.removeValue(forKey: downloadId)
        
        call.resolve()
    }
    
    @objc func getStatus(_ call: CAPPluginCall) {
        guard let downloadId = call.getString("id") else {
            call.reject("Download id is required")
            return
        }
        
        guard let downloadTask = downloadTasks[downloadId] else {
            call.reject("Download not found")
            return
        }
        
        var status = "unknown"
        var progress = 0.0
        
        switch downloadTask.state {
        case .running:
            status = "downloading"
            progress = Double(downloadTask.countOfBytesReceived) / Double(downloadTask.countOfBytesExpectedToReceive) * 100
        case .suspended:
            status = "paused"
        case .canceling:
            status = "cancelled"
        case .completed:
            status = "completed"
            progress = 100.0
        @unknown default:
            status = "unknown"
        }
        
        var result: [String: Any] = [
            "id": downloadId,
            "status": status,
            "progress": progress
        ]
        
        if status == "completed", let filePath = downloadData[downloadId]?.filePath {
            result["filePath"] = filePath
        }
        
        call.resolve(result)
    }
    
    private func getDownloadId(for task: URLSessionDownloadTask) -> String? {
        for (id, downloadTask) in downloadTasks {
            if downloadTask == task {
                return id
            }
        }
        return nil
    }
}

extension CapacitorFileDownloaderPlugin: URLSessionDownloadDelegate {
    
    public func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard let downloadId = getDownloadId(for: downloadTask) else { return }
        guard let downloadInfo = downloadData[downloadId] else { return }
        
        let fileManager = FileManager.default
        let destinationURL = URL(fileURLWithPath: downloadInfo.filePath)
        
        do {
            // Remove existing file if present
            if fileManager.fileExists(atPath: destinationURL.path) {
                try fileManager.removeItem(at: destinationURL)
            }
            
            // Move downloaded file to destination
            try fileManager.moveItem(at: location, to: destinationURL)
            
            // Notify completion
            notifyListeners("complete", data: [
                "id": downloadId,
                "filePath": downloadInfo.filePath
            ])
            
            // Clean up
            downloadTasks.removeValue(forKey: downloadId)
            
        } catch {
            notifyListeners("error", data: [
                "id": downloadId,
                "error": "Failed to save file: \(error.localizedDescription)"
            ])
        }
    }
    
    public func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        guard let downloadId = getDownloadId(for: downloadTask) else { return }
        
        let progress = totalBytesExpectedToWrite > 0 ? Double(totalBytesWritten) / Double(totalBytesExpectedToWrite) * 100 : 0
        
        notifyListeners("progress", data: [
            "id": downloadId,
            "progress": progress,
            "bytesDownloaded": totalBytesWritten,
            "totalBytes": totalBytesExpectedToWrite
        ])
    }
    
    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let downloadTask = task as? URLSessionDownloadTask else { return }
        guard let downloadId = getDownloadId(for: downloadTask) else { return }
        
        if let error = error {
            let nsError = error as NSError
            
            // Check if download can be resumed
            if let resumeData = nsError.userInfo[NSURLSessionDownloadTaskResumeData] as? Data {
                downloadData[downloadId]?.resumeData = resumeData
            }
            
            notifyListeners("error", data: [
                "id": downloadId,
                "error": error.localizedDescription
            ])
            
            downloadTasks.removeValue(forKey: downloadId)
        }
    }
}

