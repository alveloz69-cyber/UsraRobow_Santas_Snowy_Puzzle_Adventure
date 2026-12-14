# UsraRobow_Santas_Snowy_Puzzle_Adventure

# Santa's Snowy Puzzle Adventure

## Project Overview
**Santa's Snowy Puzzle Adventure** is a holiday-themed sliding tile puzzle game inspired by the classic Fifteen Puzzle. Players slide numbered tiles into an empty space—using click/row-and-column sliding or keyboard arrow controls—across three themed modes (**Santa's Gift Shop**, **Winter Wonderland**, and **Gingerbread Village**) and five board sizes (**3×3**, **4×4**, **6×6**, **8×8**, and **10×10**). The application pairs a responsive HTML5/CSS3/JavaScript frontend with a PHP and MySQL backend, featuring dynamic Web Audio music, day/night theming, reduced-motion support, magic hints/board previews, leaderboards, analytics, and adaptive difficulty scaling based on completed gameplay.

## Selected Project Version
* **Version 01 — Santa's Workshop (Adaptive Play)**
* Supports manual selection (**Easy**, **Normal**, **Hard**) as well as **Adaptive** difficulty starting at **Normal** and evaluating moves, completion time, and shuffle step counts from the last **3 completed runs** (while excluding abandoned runs).

## Academic Track
* **CSC 4370 — Web Programming (Undergraduate Track)**

## Team Contributions
* **Usra Robow (Product Owner):** PHP backend APIs (`auth.php`, `db.php`, `leaderboard.php`, `save_run.php`), MySQL database schema and prepared statements (`schema.sql`), session/reward/leaderboard logic, and project coordination.
* **Alexa Veloz (Scrum Master):** UI design, CSS styling and theming (`styles.css`), and client-side JavaScript puzzle mechanics, audio/accessibility controls, and state flow (`index.html`, `game.js`).
* **Shared Work:** Both team members collaborated on testing, documentation, and the final presentation.

## Live Application (Codd Server)
* **Codd Deployment Link:** `https://codd.cs.gsu.edu/~aveloz1/web/PW/PW3/UsraRobow_Santas_Snowy_Puzzle_Adventure/index.html`*

## How to Run & Use the Code

### 1. Project File Layout
Place the frontend and backend files into your project directory (and place the PHP scripts under an `api/` folder if `API_BASE` points to `"api"`):
* `index.html`, `styles.css`, and `game.js` — Frontend views, themed puzzle boards, sliding/keyboard mechanics, audio, and adaptive difficulty logic
* `api/db.php`, `api/auth.php`, `api/save_run.php`, and `api/leaderboard.php` — PHP endpoints and session/database helpers
* `schema.sql` — MySQL table definitions (`puzzle_users`, `puzzle_runs`, `puzzle_gifts`)

### 2. Local Frontend Preview (No Server Required)
1. Keep `index.html`, `styles.css`, and `game.js` in the same folder.
2. Open `index.html` in a web browser (such as Google Chrome).
3. From **Choose Your Puzzle**, pick a theme (**Santa's Gift Shop**, **Winter Wonderland**, or **Gingerbread Village**), board size (**3×3** through **10×10**), and difficulty mode (**Easy**, **Normal**, **Hard**, or **Adaptive**), then click **Start Puzzle**.
4. Slide tiles by clicking movable tiles in the empty space's row or column or by using the **Arrow** keys; toggle **Music** or **Day / Night** in the game controls as needed. If the PHP API is not running locally, the frontend falls back to local visit-level adaptive difficulty tracking.

### 3. Full Stack Setup on Codd (PHP + MySQL)
1. Upload the project files to your Codd web directory and set appropriate read/execute permissions on directories and files.
2. Connect to MySQL on Codd and run `schema.sql` to create `puzzle_users`, `puzzle_runs`, and `puzzle_gifts`.
3. Configure the database environment variables (`PUZZLE_DB_HOST`, `PUZZLE_DB_USER`, `PUZZLE_DB_PASS`, `PUZZLE_DB_NAME`, and optional `PUZZLE_DB_PORT`) in your PHP/server environment so `db.php` can connect.
4. Load the app over `https://` on Codd (since `db.php` configures secure session cookies), register or log in on the **Login and Registration** screen, play puzzles to persist runs and rewards in MySQL, and view rankings and analytics on the **Leaderboard and Analytics** screen.
