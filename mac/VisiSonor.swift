import AppKit

@main
@MainActor
final class VisiSonor: NSObject, NSApplicationDelegate {
    private var window: VisiSonorWindow?

    static func main() {
        let app = NSApplication.shared
        let delegate = VisiSonor()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html") else {
            NSApp.terminate(nil)
            return
        }

        let menu = NSMenu()
        let app = NSMenu(title: "Visi-Sonor")
        menu.addItem(withTitle: "Visi-Sonor", action: nil, keyEquivalent: "").submenu = app
        app.addItem(withTitle: "About Visi-Sonor", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide Visi-Sonor", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit Visi-Sonor", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let controls = NSMenu(title: "Window")
        menu.addItem(withTitle: "Window", action: nil, keyEquivalent: "").submenu = controls
        controls.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        controls.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        controls.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)),
                         keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        NSApp.mainMenu = menu

        window = VisiSonorWindow(page: page)
        window?.makeKeyAndOrderFront(nil)
        if #available(macOS 14, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
        let center = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.willSleepNotification, NSWorkspace.screensDidSleepNotification] {
            center.addObserver(self, selector: #selector(sleeping(_:)), name: name, object: nil)
        }
    }

    @objc private func sleeping(_ notification: Notification) { window?.releasePad() }
    func applicationWillResignActive(_ notification: Notification) { window?.releasePad() }
    func applicationWillTerminate(_ notification: Notification) {
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        window?.releasePad()
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
