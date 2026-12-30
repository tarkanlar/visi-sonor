import AppKit
import WebKit

// Synthetic input only. The test window is never focused or shown, so the
// hardware driver cannot start and the pointer remains connected.
@main
@MainActor
struct Checks {
    static let soft = PadSample(id: 11, x: 0.1, y: 0.84, contact: 0.23, pressure: 1)
    static let firm = PadSample(id: 11, x: 0.1, y: 0.84, contact: 0.23, pressure: 113)
    static let high = PadSample(id: 12, x: 0.9, y: 0.15, contact: 1, pressure: 73)

    static func checkFrames() {
        var data = [UInt8](repeating: 0, count: 192)
        data.withUnsafeMutableBytes { base in
            for i in 0...1 {
                let item = base.baseAddress!.advanced(by: 96 * i)
                item.storeBytes(of: Int32(i + 1), toByteOffset: 16, as: Int32.self)
                item.storeBytes(of: Int32(i + 3), toByteOffset: 20, as: Int32.self)
                item.storeBytes(of: Float(0.25), toByteOffset: 32, as: Float.self)
                item.storeBytes(of: Float(0.75), toByteOffset: 36, as: Float.self)
                item.storeBytes(of: Float(i) + 0.25, toByteOffset: 48, as: Float.self)
                item.storeBytes(of: Float(55), toByteOffset: 52, as: Float.self)
            }
        }
        let samples = data.withUnsafeBytes { PadSample.decode($0.baseAddress, count: 2)! }
        precondition(samples.count == 2 && samples[0].x == 0.25 && samples[0].y == 0.25)
        precondition(samples[0].force < samples[1].force)
        precondition(samples[1].size == 1)
        // Pressure on one finger can cross a held partner's reading.
        // Crossing must not dim either voice or spuriously move its partner.
        var previous = 0.0
        var ramp = ContactTracker()
        for pressure in 0...125 {
            let sample = PadSample(id: soft.id, x: soft.x, y: soft.y,
                                   contact: soft.contact, pressure: Double(pressure))
            let force = sample.force
            precondition(force > previous && force <= 1)
            previous = force
            let changes = ramp.update([sample, high])
            if pressure > 0 { precondition(changes.allSatisfy { $0["id"] as? String == "p11" }) }
        }
        for state in [0, 1, 2, 5, 6, 7] {
            data[20] = UInt8(state)
            let samples = data.withUnsafeBytes { PadSample.decode($0.baseAddress, count: 1) }
            precondition(samples?.isEmpty == true)
        }
        precondition(PadSample.decode(nil, count: 0)?.isEmpty == true)
        precondition(PadSample.decode(nil, count: 1) == nil)

        var tracker = ContactTracker()
        let first = tracker.update([soft, high])
        precondition(first.count == 2 && first.allSatisfy { $0["phase"] as? String == "began" })
        precondition(tracker.update([high, soft]).isEmpty)
        let up = tracker.update([high, firm])
        let down = tracker.update([soft, high])
        precondition(up.count == 1 && down.count == 1)
        precondition(up[0]["phase"] as? String == "moved" && up[0]["id"] as? String == "p11")
        precondition((up[0]["force"] as! Double) > (down[0]["force"] as! Double) + 0.5)
        let slide = PadSample(id: 11, x: 0.61, y: 0.22, contact: 0.23, pressure: 1)
        let moved = tracker.update([slide, high])
        precondition(moved.count == 1 && moved[0]["x"] as? Double == slide.x)
        let end = tracker.update([high])
        precondition(end.count == 1 && end[0]["phase"] as? String == "ended")
        let retrigger = tracker.update([soft, high])
        precondition(retrigger[0]["phase"] as? String == "began")
        precondition(tracker.cancel().count == 2 && tracker.update([]).isEmpty)

        var queue = ContactQueue()
        queue.append(first)
        for _ in 0..<500 {
            queue.append(up)
            queue.append(down)
        }
        queue.append(moved)
        queue.append(end)
        queue.append(retrigger)
        queue.append(up)
        let batch = queue.take()
        precondition(batch.compactMap { $0["phase"] as? String } ==
                     ["began", "began", "moved", "ended", "began", "moved"])
        precondition(batch[2]["x"] as? Double == slide.x && queue.count == 0)

        let ten = (0..<10).map { PadSample(id: Int32($0), x: Double($0) / 10,
                                            y: 0.1, contact: 0.35, pressure: 0) }
        let chords = tracker.update(ten)
        precondition(Set(chords.compactMap { $0["id"] as? String }).count == ten.count)
        precondition(tracker.update([]).count == ten.count)
        print("Sensor decoding, shared load, live aftertouch, slides, retriggers and ten simultaneous contacts passed.")
    }

    static func checkFallback() {
        var contacts = ContactMap()
        let top = CGPoint(x: 0, y: 1), bottom = CGPoint(x: 1, y: 0)
        let a = contacts.update("a" as NSString, at: top, phase: .began)!
        let b = contacts.update("b" as NSString, at: bottom, phase: .began)!
        precondition(a["x"] as? CGFloat == 0 && a["y"] as? CGFloat == 0)
        precondition(b["x"] as? CGFloat == 1 && b["y"] as? CGFloat == 1)
        precondition(a["id"] as? String != b["id"] as? String)
        let moved = contacts.update("a" as NSString, at: bottom, phase: .moved)!
        precondition(moved["id"] as? String == a["id"] as? String)
        precondition(contacts.update("a" as NSString, at: bottom, phase: .ended) != nil)
        precondition(contacts.update("b" as NSString, at: top, phase: .cancelled) != nil)
        precondition(contacts.update("b" as NSString, at: bottom, phase: .moved) == nil)
        print("AppKit fallback coordinates, identities and cancellation passed.")
    }

    static func waitFor(_ expression: String, in web: WKWebView) async throws {
        for _ in 0..<200 {
            try await Task.sleep(nanoseconds: 50_000_000)
            let ready = try? await web.evaluateJavaScript(expression)
            if ready as? Bool == true { return }
        }
        print("Timed out waiting for \(expression)")
        if let report = try? await web.evaluateJavaScript("JSON.stringify([document.body?.dataset,window.failures])") {
            print(report)
        }
        exit(1)
    }

    static func render(in web: WKWebView, label: String) async throws {
        let stats = try await web.evaluateJavaScript("window.checkFrame()") as? String
        print("Three.js \(label): \(stats ?? "frame unavailable")")
        let passed = try await web.evaluateJavaScript("window.failures.length === 0 && window.renderPassed")
        guard passed as? Bool == true else {
            let report = try await web.evaluateJavaScript("JSON.stringify(window.failures)") as? String
            print("Render check failed: \(report ?? "no diagnostics")")
            exit(1)
        }
    }

    static func checkPage(_ page: URL) async throws {
        // Keep the real graph running while silencing output in this test.
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(source: """
            window.failures = []
            addEventListener('error', e => failures.push(String(e.message)))
            addEventListener('unhandledrejection', e => failures.push(String(e.reason)))
            addEventListener('webglcontextlost', () => failures.push('WebGL context lost'), true)
            const report = console.error.bind(console)
            console.error = (...args) => { failures.push(args.map(String).join(' ')); report(...args) }

            // The window stays offscreen. WebKit suspends animation callbacks
            // for hidden views, so step the real render loop synchronously
            // and read the final framebuffer before WebKit discards it.
            Object.defineProperty(document, 'hidden', { get: () => false })
            let serial = 0, last = null
            const frames = new Map()
            window.requestAnimationFrame = callback => { frames.set(++serial, callback); return serial }
            window.cancelAnimationFrame = id => frames.delete(id)
            window.checkFrame = () => {
                window.renderPassed = false
                const canvas = document.querySelector('#surface')
                const gl = canvas.getContext('webgl2')
                if (document.body.dataset.renderer !== 'three' || !gl || gl.isContextLost()) {
                    failures.push('No Three.js WebGL2 renderer')
                    return false
                }
                const callbacks = Array.from(frames.values())
                frames.clear()
                const now = performance.now()
                for (const callback of callbacks) callback(now)
                const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
                const pixels = new Uint8Array(w*h*4)
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
                const error = gl.getError()
                if (error !== gl.NO_ERROR) failures.push('WebGL error ' + error)
                let bright = 0, dark = 0, changed = 0
                for (let i = 0; i < pixels.length; i += 64) {
                    const l = Math.max(pixels[i], pixels[i+1], pixels[i+2])
                    if (l > 95) ++bright
                    if (l < 40) ++dark
                    if (last && Math.abs(pixels[i+2] - last[i+2]) > 9) ++changed
                }
                window.renderPassed = w > 256 && h > 256 && callbacks.length > 0 &&
                    bright > 100 && dark > 100 && (!last || changed > 40)
                last = pixels
                return JSON.stringify({w, h, bright, dark, changed, error})
            }
            const originalConnect = AudioNode.prototype.connect
            AudioNode.prototype.connect = function(output, ...args) {
                if (output instanceof AudioDestinationNode) return output
                return originalConnect.call(this, output, ...args)
            }
            // The recorded demo uses a video element outside the Web Audio graph.
            const playMedia = HTMLMediaElement.prototype.play
            HTMLMediaElement.prototype.play = function() {
                if (this.id === 'recital') {
                    this.muted = true
                    this.volume = 0
                }
                return playMedia.call(this)
            }
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let window = VisiSonorWindow(page: page, config: config)
        defer { window.close() }
        let views = window.contentView!.subviews
        let web = views.compactMap { $0 as? WKWebView }.first!
        let pad = views.compactMap { $0 as? TrackpadView }.first!
        try await waitFor("""
            document.body?.dataset.ready === 'true' && !!document.querySelector('#surface') &&
            typeof window.velaMode === 'function' && typeof window.velaContacts === 'function' &&
            typeof window.velaFullscreen === 'function' && location.protocol === 'file:'
            """, in: web)
        try await render(in: web, label: "idle")
        try await waitFor("""
            document.querySelector('.material[aria-pressed="true"]')?.dataset.tone ===
                (document.getElementById('sample-bank') ? '3' : '0')
            """, in: web)
        _ = try await web.evaluateJavaScript("""
            window.velaMode(true, true)
            window.received = []
            const incoming = window.velaContacts
            window.velaContacts = batch => { received.push(...batch); incoming(batch) }
            true
            """)
        try await waitFor("document.body.dataset.armed === 'true'", in: web)
        var tracker = ContactTracker()
        pad.onContacts?(tracker.update([soft, high]))
        try await waitFor("document.body.dataset.voices === '2' && window.received.length === 2", in: web)
        try await render(in: web, label: "two fingers")
        pad.onContacts?(tracker.update([firm, high]))
        try await waitFor("window.received.at(-1).force > 0.7 && document.body.dataset.voices === '2'", in: web)
        pad.onContacts?(tracker.update([soft, high]))
        try await waitFor("window.received.at(-1).force < 0.3", in: web)
        try await render(in: web, label: "aftertouch")
        pad.onContacts?(tracker.update([soft]))
        try await waitFor("document.body.dataset.voices === '1'", in: web)
        pad.onContacts?(tracker.update([]))
        try await waitFor("document.body.dataset.voices === '0'", in: web)
        _ = try await web.evaluateJavaScript("window.webkit.messageHandlers.trackpad.postMessage(false); true")
        try await waitFor("document.body.dataset.armed === 'false' && !window.failures.length", in: web)
        if FileManager.default.fileExists(atPath: page.deletingLastPathComponent().appendingPathComponent("performance.mp4").path) {
            _ = try await web.evaluateJavaScript("""
                window.movie = document.getElementById('cinema')
                movie.addEventListener('error', () => failures.push('Film ' + movie.error?.message))
                document.getElementById('scene').click()
                true
                """)
            try await waitFor("movie.readyState >= 2 && movie.videoWidth === 1536 && movie.muted && !movie.hidden && !window.failures.length", in: web)
            _ = try await web.evaluateJavaScript("movie.currentTime=7; true")
            try await waitFor("movie.currentTime >= 6.98 && !movie.seeking && !movie.error", in: web)
            _ = try await web.evaluateJavaScript("document.getElementById('scene').click(); true")
            try await waitFor("movie.paused && movie.hidden && !window.failures.length", in: web)
            print("Magnifico loop loaded and sought to its performance shot. Instrument view restored.")
        }
        func hasTake(_ name: String) -> Bool {
            let file = page.deletingLastPathComponent().appendingPathComponent(name + ".mp4")
            return FileManager.default.fileExists(atPath: file.path)
        }
        if hasTake("solo") {
            for take in ["solo", "scene"] where hasTake(take) {
                _ = try await web.evaluateJavaScript("""
                    document.querySelector('#demo').dispatchEvent(new MouseEvent('click', { shiftKey: '\(take)' === 'scene' }))
                    window.takeVideo = document.querySelector('#recital')
                    true
                    """)
                try await waitFor("""
                    document.body.dataset.recital === '\(take)' && takeVideo.muted && takeVideo.volume === 0 &&
                    takeVideo.currentSrc.endsWith('/\(take).mp4') &&
                    takeVideo.readyState >= 2 && takeVideo.videoWidth > 0 && !takeVideo.paused &&
                    takeVideo.currentTime > 0 && !document.querySelector('#score').hidden
                    """, in: web)
                _ = try await web.evaluateJavaScript("""
                    window.scrub = document.querySelector('#score input')
                    scrub.value = '7'
                    scrub.dispatchEvent(new Event('input'))
                    document.querySelector('#scene').click()
                    true
                    """)
                try await waitFor("""
                    takeVideo === document.querySelector('#recital') && takeVideo.style.opacity === '1' &&
                    takeVideo.currentTime >= 6.98 && !takeVideo.seeking && !takeVideo.paused &&
                    document.querySelector('#cinema').hidden && !takeVideo.error
                    """, in: web)
                try await render(in: web, label: "\(take) after seek")
                try await waitFor("parseFloat(document.querySelector('#score').style.getPropertyValue('--played')) > 0", in: web)
                _ = try await web.evaluateJavaScript("""
                    document.querySelector('#scene').click()
                    document.querySelector('#demo').click()
                    true
                    """)
                try await waitFor("""
                    takeVideo.paused && !document.querySelector('#recital') && !document.body.dataset.recital &&
                    document.querySelector('#score').hidden && !document.body.classList.contains('cinema') &&
                    !window.failures.length
                    """, in: web)
                print("Muted \(take) playback, seeking, view switching and stop passed.")
            }
        }
        try await waitFor("document.body.dataset.lesson === 'ready'", in: web)
        _ = try await web.evaluateJavaScript("""
            window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyB', key: 'b'}))
            true
            """)
        try await render(in: web, label: "trackpad lesson")
        try await waitFor("""
            !document.getElementById('demonstration').hidden && document.body.classList.contains('practicing') &&
            document.getElementById('fingering').width > 320 && document.getElementById('instruction').textContent.length > 0 &&
            document.getElementById('scale-label').textContent === 'D Dorian' && !window.failures.length
            """, in: web)
        _ = try await web.evaluateJavaScript("document.getElementById('demo').click(); true")
        try await waitFor("document.getElementById('demonstration').hidden && !document.body.classList.contains('practicing') && document.getElementById('scale-label').textContent === 'D Minor pentatonic'", in: web)
        _ = try await web.evaluateJavaScript("""
            window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyB', key: 'B', shiftKey: true}))
            const chordTime = performance.now() + 14000
            performance.now = () => chordTime
            true
            """)
        try await render(in: web, label: "two-hand chord")
        try await waitFor("""
            document.body.dataset.voices === '3' && document.body.classList.contains('practicing') &&
            document.getElementById('instruction').textContent === 'Hold three notes together' &&
            document.getElementById('scale-label').textContent === 'D Dorian' && !window.failures.length
            """, in: web)
        _ = try await web.evaluateJavaScript("""
            delete performance.now
            document.getElementById('demo').click()
            true
            """)
        try await waitFor("document.body.dataset.voices === '0' && document.getElementById('demonstration').hidden && document.getElementById('scale-label').textContent === 'D Minor pentatonic'", in: web)
        print("WebKit trackpad guide, both hands, three voices and tuning restoration passed.")
        if try await web.evaluateJavaScript("!document.querySelector('#play-score-tip').hidden") as? Bool == true {
            _ = try await web.evaluateJavaScript("""
                // Keep the test clock ahead of the previous 14-second seek.
                window.scoreStart = performance.now() + 15000
                performance.now = () => window.scoreStart
                window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyP', key: 'p'}))
                performance.now = () => window.scoreStart + 3500
                true
                """)
            try await render(in: web, label: "transcribed trackpad part")
            try await waitFor("""
                document.body.dataset.voices === '3' && !document.querySelector('#demonstration').hidden &&
                !document.querySelector('#recital') && document.querySelector('#scale-label').textContent === 'C Free pitch'
                """, in: web)
            _ = try await web.evaluateJavaScript("performance.now = () => window.scoreStart + 71801; true")
            try await render(in: web, label: "end of transcription")
            try await waitFor("""
                document.body.dataset.voices === '0' && document.querySelector('#demonstration').hidden &&
                document.querySelector('#scale-label').textContent === 'D Minor pentatonic' && !window.failures.length
                """, in: web)
            _ = try await web.evaluateJavaScript("delete performance.now")
            print("Mac transcription, independent trackpad sound and automatic stop passed.")
        }
        precondition(pad.isHidden && !window.isVisible)
        print("WebKit: local page, multi-touch, sustained pressure changes and release passed.")
    }

    static func main() async throws {
        _ = NSApplication.shared.setActivationPolicy(.prohibited)
        checkFrames()
        checkFallback()
        if let path = CommandLine.arguments.dropFirst().first {
            try await checkPage(URL(fileURLWithPath: path))
        }
    }
}
