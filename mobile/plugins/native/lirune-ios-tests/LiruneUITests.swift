import XCTest

final class LiruneUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        app = XCUIApplication()
        app.launchArguments.append("--uitest")
        app.launch()
    }

    private func capture(_ name: String) {
        let shot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: shot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @discardableResult
    private func findAny(_ labelOrId: String, timeout: TimeInterval = 10) -> XCUIElement? {
        let candidates: [XCUIElementQuery] = [
            app.buttons,
            app.tabs,
            app.otherElements,
            app.staticTexts,
            app.textFields,
            app.searchFields,
        ]
        let predicate = NSPredicate(format: "identifier == %@ OR label == %@ OR label BEGINSWITH[c] %@", labelOrId, labelOrId, labelOrId)
        for q in candidates {
            let exact = q[labelOrId]
            if exact.waitForExistence(timeout: min(1.5, timeout)) {
                return exact
            }
            let match = q.matching(predicate).firstMatch
            if match.waitForExistence(timeout: min(1.0, timeout)) {
                return match
            }
        }
        return nil
    }

    private func tapWhenVisible(_ labelOrId: String, timeout: TimeInterval = 12) -> Bool {
        if let el = findAny(labelOrId, timeout: timeout), el.isHittable || el.exists {
            el.tap()
            return true
        }
        return false
    }

    private func scrollAndTap(_ labelOrId: String, maxSwipes: Int = 5) -> Bool {
        for _ in 0...maxSwipes {
            if let el = findAny(labelOrId, timeout: 2), el.exists, el.isHittable {
                el.tap()
                return true
            }
            app.swipeUp()
        }
        return tapWhenVisible(labelOrId, timeout: 3)
    }

    func testInteractiveLibrarySettingsNoticesAndLifecycle() throws {
        let isPad = UIDevice.current.userInterfaceIdiom == .pad
        let prefix = isPad ? "ipad" : "iphone"

        // 1. First-Launch Onboarding Guide Carousel
        let guideTitle = app.staticTexts["A Calm, Private Home"]
        XCTAssertTrue(guideTitle.waitForExistence(timeout: 20), "Expected first-launch welcome modal")
        capture("\(prefix)-01-welcome-guide")

        XCTAssertTrue(tapWhenVisible("welcome-guide-continue", timeout: 8) || tapWhenVisible("Continue", timeout: 5), "Continue step 1 failed")
        XCTAssertTrue(app.staticTexts["All Your Formats"].waitForExistence(timeout: 8))
        XCTAssertTrue(tapWhenVisible("welcome-guide-continue", timeout: 5) || tapWhenVisible("Continue", timeout: 5))
        XCTAssertTrue(app.staticTexts["Page Mode & Scroll Mode"].waitForExistence(timeout: 8))
        XCTAssertTrue(tapWhenVisible("welcome-guide-continue", timeout: 5) || tapWhenVisible("Continue", timeout: 5))
        XCTAssertTrue(app.staticTexts["Collections & Annotations"].waitForExistence(timeout: 8))
        XCTAssertTrue(tapWhenVisible("welcome-guide-continue", timeout: 5) || tapWhenVisible("Get Started", timeout: 5))

        // 2. Empty Library, Search, Filter Chips & View Mode Toggle
        let welcomeHeader = app.staticTexts["Welcome to Lirune!"]
        XCTAssertTrue(welcomeHeader.waitForExistence(timeout: 12), "Expected Library greeting after dismissing guide")
        sleep(1)
        capture("\(prefix)-02-library")

        let searchBox = app.textFields["Search library"]
        if searchBox.waitForExistence(timeout: 6) {
            searchBox.tap()
            sleep(1)
            if (searchBox.value(forKey: "hasKeyboardFocus") as? Bool) != true {
                searchBox.tap()
                sleep(1)
            }
            if (searchBox.value(forKey: "hasKeyboardFocus") as? Bool) == true {
                searchBox.typeText("SampleQuery\n")
                if let clearBtn = findAny("Clear search", timeout: 4) {
                    clearBtn.tap()
                }
            }
        }

        _ = tapWhenVisible("Reading", timeout: 4)
        _ = tapWhenVisible("Favorites", timeout: 4)
        _ = tapWhenVisible("All", timeout: 4)

        let viewPred = NSPredicate(format: "label BEGINSWITH[c] 'Current view:'")
        let viewBtn = app.buttons.matching(viewPred).firstMatch
        if viewBtn.waitForExistence(timeout: 5) {
            viewBtn.tap()
            viewBtn.tap()
            viewBtn.tap()
        }

        // 3. Folders, Collections, and Side Rail / Drawer Navigation
        if tapWhenVisible("Folders tab", timeout: 4) || tapWhenVisible("Folders", timeout: 6) {
            sleep(1)
            capture("\(prefix)-03-folders")
        }
        if tapWhenVisible("Collections tab", timeout: 4) || tapWhenVisible("Collections", timeout: 6) {
            sleep(1)
            capture("\(prefix)-04-collections")
        }

        if isPad {
            for railItem in ["Annotations", "Vocabulary", "Statistics"] {
                _ = tapWhenVisible(railItem, timeout: 6)
            }
            capture("\(prefix)-05-ipad-rail-views")
        } else {
            if tapWhenVisible("Open navigation menu", timeout: 6) {
                sleep(1)
                capture("\(prefix)-05-iphone-drawer")
                _ = tapWhenVisible("Annotations", timeout: 5)
            }
        }

        // 4. Settings Theme Switch & Orientation Toggle
        if tapWhenVisible("Settings tab", timeout: 5) || tapWhenVisible("Settings", timeout: 6) {
            sleep(1)
            _ = tapWhenVisible("Dark", timeout: 5)
            sleep(1)
            capture("\(prefix)-06-settings-dark")
            XCUIDevice.shared.orientation = .landscapeLeft
            sleep(2)
            capture("\(prefix)-07-settings-landscape")
            XCUIDevice.shared.orientation = .portrait
            sleep(1)
            _ = tapWhenVisible("System", timeout: 5) || tapWhenVisible("Light", timeout: 5)
        }

        // 5. About & Offline Third-Party Legal Notices UI
        let navigatedToAbout =
            scrollAndTap("settings-about-btn") ||
            scrollAndTap("About & Acknowledgements") ||
            tapWhenVisible("About", timeout: 4)
        if !navigatedToAbout, !isPad, tapWhenVisible("Open navigation menu", timeout: 4) {
            _ = tapWhenVisible("About", timeout: 5)
        }
        let licenseText = app.staticTexts["GNU General Public License v3.0 (GPL-3.0). Free and open-source software."]
        for _ in 0..<4 where !(licenseText.exists && licenseText.isHittable) {
            app.swipeUp()
        }
        XCTAssertTrue(licenseText.waitForExistence(timeout: 8), "Expected About license card")
        capture("\(prefix)-08-about")

        XCTAssertTrue(scrollAndTap("about-legal-notices-btn") || scrollAndTap("Third-Party Legal Notices"), "Expected Legal Notices button on About")
        XCTAssertTrue(app.staticTexts["Open-Source & Asset Attribution"].waitForExistence(timeout: 10), "Expected Legal Notices screen content")
        _ = scrollAndTap("license-toggle-jszip", maxSwipes: 3)
        capture("\(prefix)-09-legal-notices")
        XCTAssertTrue(tapWhenVisible("legal-notices-back-btn", timeout: 6) || tapWhenVisible("Back to About", timeout: 6))

        // 6. Import Picker Integration Check (verify UIDocumentPicker opens & dismisses cleanly)
        if tapWhenVisible("Library tab", timeout: 4) || tapWhenVisible("Library", timeout: 4) {
            if tapWhenVisible("Import book", timeout: 6) {
                sleep(2)
                capture("\(prefix)-10-import-picker")
                if app.buttons["Cancel"].firstMatch.waitForExistence(timeout: 5) {
                    app.buttons["Cancel"].firstMatch.tap()
                } else if app.buttons["Close"].firstMatch.waitForExistence(timeout: 3) {
                    app.buttons["Close"].firstMatch.tap()
                }
            }
        }

        // 7. Background -> Foreground & App Termination / Relaunch Persistence
        XCUIDevice.shared.press(.home)
        sleep(1)
        app.activate()
        XCTAssertTrue(app.exists)

        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["Welcome to Lirune!"].waitForExistence(timeout: 15), "Library must launch cleanly on relaunch with onboarding dismissed")
        XCTAssertFalse(app.staticTexts["A Calm, Private Home"].waitForExistence(timeout: 3), "Onboarding guide must stay dismissed after relaunch")
        capture("\(prefix)-11-relaunch-persisted")
    }
}
