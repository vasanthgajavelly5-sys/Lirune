# Cross-Platform Tablet Support

Lirune uses measured window dimensions rather than device-model detection. The shared width classes are:

| Class | Available width |
|---|---:|
| Compact | below 600dp |
| Medium | 600-839dp |
| Expanded | 840-1199dp |
| Large | 1200dp and above |

## Android tablets

- The existing persistent side rail replaces bottom navigation at medium and wider widths.
- Library grids expand from two to five columns across compact, medium, expanded, and large windows.
- Reader geometry uses measured container size and safe-area insets, including split-screen and foldable windows.
- Back navigation remains active for the drawer and reader.

## iPadOS

- The Expo app declares iPad support and uses split-screen-safe window measurements.
- iPad stages should remain responsive to Dynamic Window resizing; the interface does not require full-screen presentation.
- Library, reader, settings, and sheet layouts use safe areas and bounded widths.
- VoiceOver, pointer, trackpad, and external keyboard behavior is preserved by React Native controls.

## Windows tablets

- The existing Electron desktop application adapts by window size, DPI, pointer capability, and touch input.
- It does not use a separate tablet application or mode switch.
- Reader margins and controls remain measured and bounded rather than stretched to full window width.

## Known limitations

- Native iOS Simulator and iPhone/iPad device builds require macOS, Xcode, and CocoaPods.
- Final visual acceptance, physical-device interaction, Stage Manager, split-screen, Surface, foldable, and accessibility behavior require manual testing.
