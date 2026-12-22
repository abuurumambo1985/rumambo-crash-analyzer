
RUMAMBO Crash Analyzer
Professional Progressive Web App for historical statistical analysis of manually entered SPRIBE Aviator crash multipliers.
Important: This tool does not predict future multipliers. It only analyses data you enter yourself. Independent random rounds cannot be reliably predicted from previous results.
Features
Manual entry of crash multipliers
IndexedDB local storage (works fully offline)
Statistical summaries (mean, median, std-dev, ranges)
Window analysis (last 50 / 100 / 500 / 1000)
Frequency distribution & streak analysis
Interactive Chart.js charts
Statistical overview + backtesting of simple baselines
CSV import / export
Installable Android / desktop PWA
Dark navy + emerald premium theme
Mobile-first responsive design
Quick Start (Android phone – no computer needed)
Upload this entire folder to a free GitHub repository.
Enable GitHub Pages (Settings → Pages → Deploy from main branch).
Open the Pages URL in Chrome on your Android phone.
Tap the menu (⋮) → Install app / Add to Home screen.
The app appears on your home screen and works offline.
Alternative local test
Use the Acode app → open index.html → Preview.
Or use Termux: python -m http.server 8080 then open http://localhost:8080 in Chrome.
Project Structure
rumambo-crash-analyzer/
├── index.html
├── manifest.json
├── service-worker.js
├── css/styles.css
├── js/
│   ├── app.js
│   ├── db.js
│   ├── stats.js
│   ├── charts.js
│   └── forecast.js
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
└── README.md
Scientific Notes
All statistics are descriptive of the past only.
Frequency tables are historical frequencies, not next-round probabilities.
Confidence intervals (when shown) refer to the long-run mean of the recorded sample.
Backtesting compares simple constant predictors (mean/median) against actual past outcomes to illustrate prediction difficulty.
No live game data, no SPRIBE APIs, no fabricated signals.
License
Personal / educational use. Not affiliated with SPRIBE or any game operator.