<?php
require_once 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    fail('GET required.', 405);
}

$id = playerId();
$conn = database();

// Get leaderboard filters
$size = filter_var(
    $_GET['boardSize'] ?? 4,
    FILTER_VALIDATE_INT
);

$mode = $_GET['mode'] ?? 'gift-shop';
$difficulty = $_GET['difficulty'] ?? 'Normal';
$assisted = $_GET['assisted'] ?? '0';

$validSizes = [3, 4, 6, 8, 10];

$validModes = [
    'gift-shop',
    'winter-wonderland',
    'gingerbread-village'
];

$validDifficulties = ['Easy', 'Normal', 'Hard'];

// Validate the selected filters
if (!in_array($size, $validSizes, true) ||
    !in_array($mode, $validModes, true) ||
    !in_array($difficulty, $validDifficulties, true) ||
    !in_array($assisted, ['0', '1'], true)) {

    fail('Invalid filter.');
}

// Retrieve the top 25 scores
// Rank by fewest moves, then shortest completion time
$scores = rows(
    $conn,
    "SELECT
        u.username,
        r.mode,
        r.board_size AS boardSize,
        r.moves,
        r.time_seconds AS timeSeconds,
        r.difficulty,
        r.assisted,
        r.finished_at
     FROM puzzle_runs r
     JOIN puzzle_users u ON u.id = r.user_id
     WHERE r.status = 'completed'
     AND r.board_size = ?
     AND r.mode = ?
     AND r.difficulty = ?
     AND r.assisted = ?
     ORDER BY r.moves ASC,
              r.time_seconds ASC,
              r.id ASC
     LIMIT 25",
    'issi',
    $size,
    $mode,
    $difficulty,
    (int) $assisted
);

// Calculate player performance statistics
$analytics = rows(
    $conn,
    "SELECT
        board_size AS boardSize,
        mode,
        difficulty,
        assisted,
        COUNT(*) AS completed,
        AVG(moves) AS avgMoves,
        AVG(time_seconds) AS avgTime
     FROM puzzle_runs
     WHERE user_id = ?
     AND status = 'completed'
     GROUP BY board_size, mode, difficulty, assisted",
    'i',
    $id
);

// Retrieve the last three completed puzzles
$history = rows(
    $conn,
    "SELECT
        moves,
        time_seconds AS timeSeconds,
        shuffle_steps AS shuffleSteps,
        board_size AS boardSize,
        difficulty,
        status
     FROM puzzle_runs
     WHERE user_id = ?
     AND status = 'completed'
     ORDER BY finished_at DESC, id DESC
     LIMIT 3",
    'i',
    $id
);

// Return the results to JavaScript
reply([
    'success' => true,
    'scores' => $scores,
    'analytics' => $analytics,
    'lastThreeCompleted' => $history
]);
