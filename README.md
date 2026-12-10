<div align="center">

<img src="./public/icon/miaucook-logo.png" alt="MiauCook Logo" width="140" />

# MiauCook

**Home Kitchen · Eat Well, Waste Less**

[![UIT VNUHCM](https://img.shields.io/badge/from-UIT%20VNUHCM-1B6B3A?style=for-the-badge)](https://www.uit.edu.vn/)
[![Live App](https://img.shields.io/badge/Live%20App-miaucook.web.app-2E7D32?style=for-the-badge&logo=firebase&logoColor=white)](https://miaucook.web.app)
[![PWA Ready](https://img.shields.io/badge/PWA-Android%20%26%20iOS-43A047?style=for-the-badge)](https://miaucook.web.app)

[Live App](https://miaucook.web.app) · [Screenshots](#screenshots) · [Install on Mobile](#installing-on-mobile-android--ios) · [Features](#features) · [Run Locally](#installation--running-the-app) · [Team](#team)

</div>

---

MiauCook is a smart kitchen web application for managing fridge inventory, recommending recipes, and planning weekly meals and grocery shopping. Built with vanilla HTML, CSS, and JavaScript, it can be installed on your Android or iOS home screen as a Progressive Web App (PWA).

## Screenshots

<div align="center">

| Fridge Inventory | Recipe Suggestions | 7-Day Meal Plan | Shopping List |
| :---: | :---: | :---: | :---: |
| <img src="./public/screenshots/01-fridge.png" alt="Fridge Inventory" width="190" /> | <img src="./public/screenshots/02-recipes.png" alt="Recipe Suggestions" width="190" /> | <img src="./public/screenshots/03-meal-plan.png" alt="7-Day Meal Plan" width="190" /> | <img src="./public/screenshots/04-shopping.png" alt="Shopping List" width="190" /> |

</div>

## Features

- **Fridge Management:** Add, edit, and delete ingredients with custom units, quantities, and expiration dates, and mark leftovers. Items are grouped by expiration urgency so you can prioritize what to use first.
- **Recipe Recommendations:** Suggests dishes based on available ingredients, ingredient match ratio, time of day, and items nearing expiration. Weather-based suggestions can also be included when connected to the weather service.
- **Recipe Details & Cooking Mode:** View ingredients, scale servings, follow cooking instructions, add missing ingredients to your shopping list, and use built-in cooking timers.
- **7-Day Meal Plan:** Generate and customize a weekly meal schedule.
- **Weekly Shopping List:** Automatically compiles items to buy based on your meal plan and current fridge stock, tracks purchased items, and shows estimated costs when pricing data is available.
- **Weekly Summary:** View reports on your ingredient usage and cooking habits.
- **Nutrition Profile:** Enter basic details, activity level, and goals to view your estimated daily calorie target.
- **Expiration Reminders & PWA:** Supports browser notifications (when permitted), home-screen installation, and caching of core assets for offline use.
- **Multi-Language Support:** Full support for **Vietnamese**, **English**, and **Japanese** across the UI, recipes, cooking instructions, ingredient search, and notifications.

## Prerequisites

- A modern web browser such as Chrome, Edge, Firefox, or Safari.
- A local web server to serve the application files. Do not open `index.html` directly via `file://`, as the app needs HTTP/HTTPS to load JSON data and register the service worker.
- **Optional:** Node.js LTS (Node.js 18 or higher recommended) to run a static server with `npx`, run unit tests, or start the Push Server.

## Installation & Running the App

1. Download the source code or clone the repository:

   ```bash
   git clone https://github.com/Mie-UIT/SEAPP.git
   cd SEAPP
   ```

2. Serve the project directory using a local web server. Choose one of the following options:
   - **VS Code:** Install the **Live Server** extension, open the project folder, right-click `index.html`, and select **Open with Live Server**.
   - **Node.js:** From the project root directory, run:

     ```bash
     npx serve . -l 8000
     ```

3. Open the address displayed by the server (e.g., `http://localhost:8000`) in your browser.

No separate build step is required. Static data files are loaded directly from `src/data/`.

### Installing as a PWA

When accessing the app over `localhost` or an HTTPS site, select **Install** if the install banner appears, or use your browser's built-in app installation option. The browser may prompt for notification permissions; you can decline and still use all core features.

### Installing on Mobile (Android & iOS)

Open MiauCook directly on your phone: **https://miaucook.web.app**

#### Android (Chrome / Edge / Samsung Internet)
1. Open **https://miaucook.web.app** in **Chrome** (or Edge / Samsung Internet).
2. Tap the **Install MiauCook** prompt at the bottom, or go to **Profile → Settings → Install on Phone** and tap **Install MiauCook App**.
   - Alternatively, tap the browser menu (**⋮**) → **Add to Home screen** / **Install app**.
3. Confirm **Install** — the MiauCook icon will appear on your home screen like a native app.

#### iOS / iPadOS (iPhone & iPad)
> **Note:** On iOS, you must use **Safari** to install the app to your home screen.

1. Open **https://miaucook.web.app** in **Safari**.
2. Tap the **Share** button (`□↑`) at the bottom toolbar.
3. Scroll down and select **Add to Home Screen** (*Thêm vào Màn hình chính*).
4. Tap **Add** (*Thêm*) in the top-right corner.
5. Launch **MiauCook** from the new icon on your home screen (required on iOS to enable system notifications).

## Expiration Reminders & Push Server (Optional)

In-app reminders can use local browser notifications while the app is open and permission has been granted. To try out the reminder server, open a separate terminal in the project root directory and run:

```bash
npm run start:push
```

By default, the server runs at `http://localhost:3001`. Keep this terminal running while testing integration with the app.

> **Note:** The Push Server is currently experimental. Actual Web Push delivery is not yet integrated (the current implementation uses a no-op sender), so running the server or configuring VAPID keys will not deliver notifications when the browser is closed. See [server/README.md](./server/README.md) for available endpoints and configuration details.

## Data & Privacy

- Fridge inventory, profile, meal plans, shopping lists, and activity history are stored in your current browser's `localStorage`; data does not automatically sync across devices.
- Ingredient, recipe, instruction, and sample pricing data are located in `src/data/`.
- The app may call Open-Meteo to fetch weather information. The store finder feature may open maps and request browser location access.
- The experimental Push Server stores browser subscription details and reminder schedules locally on the machine running the server.

## Testing

This project uses the built-in Node.js test runner. Run the full test suite from the project root directory:

```bash
npm test
```

## Project Structure

```text
index.html                 Application entry page
public/                    Web App Manifest, service worker, and icons
src/main.js                App initialization and view wiring
src/data/                  Ingredients, recipes, cooking instructions, and pricing data
src/services/              Business logic (fridge, recommendations, meal plan, shopping list, etc.)
src/ui/                    Screens and UI interactions
src/style/                 Stylesheets and layout
server/                    Experimental Push Server and related tests
```

## Team

- Nguyễn Thị Phương Trang - [GitHub](https://github.com/trangnguyen0458)
- Lê Trần Thảo My - [GitHub](https://github.com/Mie-UIT)
- Trần Diễm Quỳnh - [GitHub](https://github.com/dquynh123)
- Cao Thị Thanh Trúc - [GitHub](https://github.com/ttruc1521)
- Đỗ Thụy Bảo Trâm - [GitHub](https://github.com/rraa00)

## License

This project is licensed under the MIT License — see the [LICENSE](./LICENSE) file for details.
