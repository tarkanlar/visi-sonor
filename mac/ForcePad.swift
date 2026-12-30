import Foundation

// The Force Touch driver supplies contact frames independently of click events.
// All driver-owned memory is copied before the callback returns. Only touch
// position, ID, contact size and the pressure signal travel to the main thread.
struct PadSample: Sendable {
    let id: Int32
    let x, y, contact, pressure: Double

    // MultitouchSupport's private 64-bit MTTouch ABI can change between OS versions.
    // Return nil for incompatible frames so the AppKit path can take over.
    static func decode(_ data: UnsafeRawPointer?, count: Int) -> [PadSample]? {
        if count == 0 { return [] }
        guard let data, (1...16).contains(count) else { return nil }
        var result = [PadSample]()
        for i in 0..<count {
            let item = data.advanced(by: i * 96)
            func scalar(_ offset: Int) -> Double {
                Double(item.loadUnaligned(fromByteOffset: offset, as: Float.self))
            }
            let state = item.loadUnaligned(fromByteOffset: 20, as: Int32.self)
            guard (0...7).contains(state) else { return nil }
            guard state == 3 || state == 4 else { continue } // contact, never proximity
            let x = scalar(32), y = scalar(36)
            guard (-0.12...1.12).contains(x), (-0.12...1.12).contains(y) else { return nil }
            let contact = scalar(48), pressure = scalar(52)
            let id = item.loadUnaligned(fromByteOffset: 16, as: Int32.self)
            guard !result.contains(where: { $0.id == id }) else { return nil }
            result.append(PadSample(
                id: id,
                x: min(1, max(0, x)), y: min(1, max(0, 1-y)),
                contact: contact.isFinite ? max(0, contact) : 0,
                pressure: pressure.isFinite ? max(0, pressure) : 0))
        }
        return result
    }

    var size: Double { min(1, max(0, (contact - 0.17) / 1.03)) }

    // Pressure can be common to several fingers. Give each finger its own
    // base level and headroom from contact area. A new neighbor cannot
    // change this voice solely by appearing, moving or releasing.
    var force: Double {
        let load = min(1, sqrt(max(0, pressure) / 125))
        let base = 0.68 * size
        let dynamic = base + (1 - base) * load * (0.71 + 0.29 * size)
        return 0.065 + 0.935 * dynamic
    }
}

// A held finger can change pressure in either direction without moving.
// Compare to the last delivered sample so a slow slide never stalls.
struct ContactTracker {
    private struct Finger {
        let x, y, force, size: Double

        func event(_ id: Int32, _ phase: String) -> [String: Any] {
            ["id": "p\(id)", "phase": phase, "x": x, "y": y, "force": force, "size": size]
        }

        func changed(from old: Self) -> Bool {
            abs(x - old.x) + abs(y - old.y) >= 0.0012 ||
                abs(force - old.force) >= 0.006 || abs(size - old.size) >= 0.009
        }
    }
    private var fingers: [Int32: Finger] = [:]

    mutating func update(_ samples: [PadSample]) -> [[String: Any]] {
        var changes = [[String: Any]]()
        let current = Set(samples.map(\.id))
        for id in fingers.keys where !current.contains(id) {
            if let old = fingers.removeValue(forKey: id) {
                changes.append(old.event(id, "ended"))
            }
        }
        for sample in samples {
            let old = fingers[sample.id]
            let finger = Finger(x: sample.x, y: sample.y, force: sample.force, size: sample.size)
            if let old, !finger.changed(from: old) { continue }
            fingers[sample.id] = finger
            changes.append(finger.event(sample.id, old == nil ? "began" : "moved"))
        }
        return changes
    }

    mutating func cancel() -> [[String: Any]] {
        let events = fingers.map { $0.value.event($0.key, "cancelled") }
        fingers.removeAll()
        return events
    }
}

private typealias FrameCallback = @convention(c) (UnsafeMutableRawPointer?, UnsafeRawPointer?, Int32, Double, Int32) -> Void
private typealias FrameSink = @MainActor @Sendable ([PadSample]?) -> Void

// The C callback has no user data. Keep one receiver for the one focused
// instrument, and invalidate queued frames as soon as the player leaves it.
private final class FrameRelay: @unchecked Sendable {
    static let shared = FrameRelay()
    private let lock = NSLock()
    private var receive: FrameSink?
    private var generation: UInt64 = 0

    func bind(_ action: FrameSink?) {
        lock.lock()
        generation &+= 1
        receive = action
        lock.unlock()
    }

    func forward(_ data: UnsafeRawPointer?, _ count: Int) {
        lock.lock()
        let session = generation
        let armed = receive != nil
        lock.unlock()
        guard armed else { return }
        let samples = PadSample.decode(data, count: count)
        DispatchQueue.main.async { [self] in
            lock.lock()
            let action = generation == session ? receive : nil
            lock.unlock()
            action?(samples)
        }
    }
}

private let handleFrame: FrameCallback = { _, data, count, _, _ in
    FrameRelay.shared.forward(data, Int(count))
}

// Resolve this optional macOS framework at runtime so an OS change or missing
// device does not keep Visi-Sonor from launching or receiving ordinary NSTouch taps.
@MainActor
final class ForcePad {
    private typealias Device = UnsafeMutableRawPointer
    private typealias Create = @convention(c) () -> Device?
    private typealias Register = @convention(c) (Device, FrameCallback) -> Void
    private typealias Start = @convention(c) (Device, Int32) -> Int32
    private typealias Stop = @convention(c) (Device) -> Int32
    private typealias Running = @convention(c) (Device) -> Bool
    private typealias Release = @convention(c) (Device) -> Void

    private static let library = dlopen(
        "/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport",
        RTLD_NOW | RTLD_LOCAL)
    private var shutdown: (() -> Void)?
    var active: Bool { shutdown != nil }

    func start(onFrame: @escaping @MainActor @Sendable ([PadSample]?) -> Void) {
        guard !active, let library = Self.library else { return }
        func function<T>(_ name: String, as type: T.Type) -> T? {
            guard let symbol = dlsym(library, name) else { return nil }
            return unsafeBitCast(symbol, to: T.self)
        }
        guard let create = function("MTDeviceCreateDefault", as: Create.self),
              let subscribe = function("MTRegisterContactFrameCallback", as: Register.self),
              let unsubscribe = function("MTUnregisterContactFrameCallback", as: Register.self),
              let start = function("MTDeviceStart", as: Start.self),
              let running = function("MTDeviceIsRunning", as: Running.self),
              let stop = function("MTDeviceStop", as: Stop.self),
              let release = function("MTDeviceRelease", as: Release.self),
              let device = create() else { return }
        FrameRelay.shared.bind(onFrame)
        subscribe(device, handleFrame)
        shutdown = {
            FrameRelay.shared.bind(nil)
            unsubscribe(device, handleFrame)
            _ = stop(device)
            release(device)
        }
        _ = start(device, 0)
        if !running(device) { self.stop() }
    }

    func stop() {
        shutdown?()
        shutdown = nil
    }
}
