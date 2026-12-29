# Custom Radio

A fast, lightweight, open-source internet radio app for **KaiOS** devices (tested on **Nokia 8110 4G**), built by **su60pi**.

## Features
- **Automatic server fallback** across `de2`, `de1`, and `fi1.api.radio-browser.info` with a 15-second timeout.
- **Hardware AAC playback** (`codec=AAC`) for smooth compatibility with KaiOS 2.5 devices.
- **Background audio** using `audio-channel-content` and a CPU wake lock while playing.
- **4 tabs:** **Top**, **India**, **Favs**, and **Search**.
- **Favorites** saved locally in `localStorage`.
- **Full keypad controls:**
  - **Up / Down:** Move between stations
  - **Center / Enter:** Play / Stop
  - **Left / Right (or Right Softkey):** Switch tabs
  - **Left Softkey:** Save / Remove Favorite

## Installation
1. Download `custom-radio.zip` or clone this repository.
2. Install on your KaiOS device using **WebIDE**, **OmniSD**, or **Wallace Toolbox**.
3. Open **Custom Radio** and start listening (no headphones required).

## License
Released under the [MIT License](LICENSE).

## Credits
Radio station directory powered by the free, public [radio-browser.info](https://www.radio-browser.info) API.
