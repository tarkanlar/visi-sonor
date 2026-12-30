import AppKit
import WebKit

private final class Header: NSView {
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) }
        else { window?.performDrag(with: event) }
    }
}

// Keep only the latest pending position for each finger while WebKit is
// drawing. Beginnings and endings must reach the instrument in order.
struct ContactQueue {
    private var events = [[String: Any]]()
    private var moving = [String: Int]()

    var count: Int { events.count }

    mutating func append(_ batch: [[String: Any]]) {
        for event in batch {
            guard let id = event["id"] as? String else { continue }
            if event["phase"] as? String == "moved" {
                if let index = moving[id] {
                    events[index] = event
                    continue
                }
                moving[id] = events.count
            } else {
                moving.removeValue(forKey: id)
            }
            events.append(event)
        }
    }

    mutating func take() -> [[String: Any]] {
        let batch = events
        self = ContactQueue()
        return batch
    }
}

final class VisiSonorWindow: NSWindow, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    private let web: WKWebView
    private let pad: TrackpadView
    private let header: Header
    private let page: URL
    private var queue = ContactQueue()
    private var sending = false
    private var generation = 0
    private var lastHaptic: TimeInterval = -1

    init(page: URL, config: WKWebViewConfiguration = WKWebViewConfiguration()) {
        self.page = page
        let available = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 900)
        let size = NSSize(width: min(1330, available.width - 24), height: min(840, available.height - 24))
        let frame = NSRect(origin: .zero, size: size)
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: frame, configuration: config)
        header = Header(frame: NSRect(x: 0, y: size.height - 32, width: size.width, height: 32))
        pad = TrackpadView(frame: frame)
        super.init(contentRect: frame,
                   styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                   backing: .buffered, defer: false)
        title = "Visi-Sonor"
        titleVisibility = .hidden
        titlebarAppearsTransparent = true
        titlebarSeparatorStyle = .none
        delegate = self
        appearance = NSAppearance(named: .darkAqua)
        backgroundColor = NSColor(srgbRed: 5/255, green: 8/255, blue: 17/255, alpha: 1)
        web.underPageBackgroundColor = backgroundColor
        isReleasedWhenClosed = false
        contentMinSize = NSSize(width: 820, height: 560)
        acceptsMouseMovedEvents = true
        center()

        web.navigationDelegate = self
        web.configuration.userContentController.add(self, name: "trackpad")
        web.configuration.userContentController.add(self, name: "fullscreen")
        web.configuration.userContentController.add(self, name: "pluck")
        web.autoresizingMask = [.width, .height]
        header.autoresizingMask = [.width, .minYMargin]
        contentView?.addSubview(web)
        contentView?.addSubview(header)
        contentView?.addSubview(pad)
        pad.onContacts = { [weak self] batch in self?.send(batch) }
        pad.onFallback = { [weak self] in self?.setMode(true) }
        makeFirstResponder(web)
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    private func send(_ batch: [[String: Any]]) {
        queue.append(batch)
        if queue.count > 256 {
            // Release a stalled page rather than replaying a stale performance.
            releasePad()
            return
        }
        guard queue.count > 0, !sending else { return }
        let session = generation
        sending = true
        web.callAsyncJavaScript("window.velaContacts?.(batch)", arguments: ["batch": queue.take()],
                                in: nil, in: .page) { [weak self] result in
            guard let self, self.generation == session else { return }
            self.sending = false
            if case .failure = result { self.releasePad() }
            else if self.queue.count > 0 { self.send([]) }
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView === web, web.url == page else { return }
        if message.name == "fullscreen" {
            toggleFullScreen(nil)
        } else if message.name == "pluck", isKeyWindow, NSApp.isActive, !pad.isHidden {
            let now = ProcessInfo.processInfo.systemUptime
            if now - lastHaptic > 0.1 {
                lastHaptic = now
                NSHapticFeedbackManager.defaultPerformer.perform(.alignment, performanceTime: .now)
            }
        } else if message.name == "trackpad", let enabled = message.body as? Bool {
            if enabled { setMode(pad.begin()) }
            else if pad.isHidden { setMode(false) }
            else { releasePad() }
        }
    }

    private func setMode(_ enabled: Bool) {
        web.evaluateJavaScript("window.velaMode?.(\(enabled), \(pad.usingSensor))")
    }

    func releasePad() {
        guard !pad.isHidden else { return }
        generation &+= 1
        sending = false
        queue = ContactQueue()
        pad.end()
        setMode(false)
    }

    // Release immediately, even if JavaScript is busy rendering.
    override func sendEvent(_ event: NSEvent) {
        if !pad.isHidden {
            if event.type == .keyDown, event.keyCode == 53 {
                releasePad()
                return
            }
            // Even an accidental force-click over a traffic light should
            // play a note, never close or minimize the instrument.
            switch event.type {
            case .leftMouseDown, .rightMouseDown, .otherMouseDown,
                 .leftMouseDragged, .rightMouseDragged, .otherMouseDragged:
                return
            default: break
            }
        }
        super.sendEvent(event)
    }

    func windowDidResignKey(_ notification: Notification) { releasePad() }
    func windowWillMiniaturize(_ notification: Notification) { releasePad() }
    func windowDidEnterFullScreen(_ notification: Notification) {
        header.isHidden = true
        web.evaluateJavaScript("window.velaFullscreen?.(true)")
    }
    func windowDidExitFullScreen(_ notification: Notification) {
        header.isHidden = false
        web.evaluateJavaScript("window.velaFullscreen?.(false)")
    }
    func windowWillClose(_ notification: Notification) {
        releasePad()
        for name in ["trackpad", "fullscreen", "pluck"] {
            web.configuration.userContentController.removeScriptMessageHandler(forName: name)
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        releasePad()
        web.reload()
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let local = action.request.url == page && action.targetFrame?.isMainFrame == true
        decisionHandler(local ? .allow : .cancel)
    }
}
