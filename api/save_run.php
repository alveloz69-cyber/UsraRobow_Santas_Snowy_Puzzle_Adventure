<?php
require_once 'db.php';

// Calculate difficulty using the last three completed runs
function calculateDifficulty($db, $id, $size) {

    $runs = rows(
        $db,
        "SELECT moves, time_seconds, shuffle_steps
         FROM puzzle_runs
         WHERE user_id = ?
         AND status = 'completed'
         ORDER BY finished_at DESC, id DESC
         LIMIT 3",
        'i',
        $id
    );

    // New players start at Normal difficulty
    if (count($runs) < 3) {
        return 'Normal';
    }

    $moves = array_sum(array_column($runs, 'moves')) / 3;

    $time = array_sum(
        array_column($runs, 'time_seconds')
    ) / 3;

    $steps = array_sum(
        array_column($runs, 'shuffle_steps')
    ) / 3;

    // Adjust the difficulty based on board size
    $scale = $size * $size / 16;

    $factor = $steps > 0
        ? min(1.25, max(0.85, $steps / ($size * 40)))
        : 1;

    if ($moves <= 25 * $scale * $factor &&
        $time <= 75 * $scale) {

        return 'Hard';
    }

    if ($moves > 40 * $scale ||
        $time > 120 * $scale) {

        return 'Easy';
    }

    return 'Normal';
}

// Validate integer values
function validInt($value, $min, $max) {
    return is_int($value) &&
           $value >= $min &&
           $value <= $max;
}

// Check that a puzzle board is valid and solvable
function validBoard($board, $size) {

    if (!is_array($board) ||
        count($board) !== $size * $size) {

        return false;
    }

    foreach ($board as $tile) {
        if (!validInt($tile, 0, $size * $size - 1)) {
            return false;
        }
    }

    $sorted = $board;
    sort($sorted);

    if ($sorted !== range(0, $size * $size - 1)) {
        return false;
    }

    // Count inversions
    $inversions = 0;

    foreach ($board as $i => $tile) {

        if (!$tile) {
            continue;
        }

        for ($j = $i + 1; $j < count($board); $j++) {

            if ($board[$j] && $tile > $board[$j]) {
                $inversions++;
            }
        }
    }

    $row = $size - intdiv(
        array_search(0, $board, true), $size
    );

    if ($size % 2) {
        return $inversions % 2 === 0;
    }

    return ($inversions + $row) % 2 === 1;
}

$data = inputData();
$id = playerId();
$db = database();

$session = $data['sessionId'] ?? '';

if (!is_string($session) ||
    !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $session)) {

    fail('Invalid session ID.');
}

// Start a new puzzle session
if (($data['action'] ?? '') === 'start') {

    $size = $data['boardSize'] ?? 0;
    $mode = $data['mode'] ?? '';
    $difficulty = $data['difficulty'] ?? '';
    $steps = $data['shuffleSteps'] ?? 0;
    $board = $data['board'] ?? null;

    $validSizes = [3, 4, 6, 8, 10];

    $validModes = [
        'gift-shop',
        'winter-wonderland',
        'gingerbread-village'
    ];

    $validDifficulties = ['Easy', 'Normal', 'Hard'];

    if (!in_array($size, $validSizes, true) ||
        !in_array($mode, $validModes, true) ||
        !in_array($difficulty, $validDifficulties, true) ||
        !validInt($steps, 1, 10000) ||
        !validBoard($board, $size)) {

        fail('Invalid starting puzzle.');
    }

    $solvedBoard = array_merge(
        range(1, $size * $size - 1), [0]
    );

    if ($board === $solvedBoard) {
        fail('Starting board must be shuffled.');
    }

    if (($data['difficultyMode'] ?? '') === 'Adaptive') {

        $difficulty = calculateDifficulty($db, $id, $size);
    }

    try {

        query(
            $db,
            'INSERT INTO puzzle_runs
            (session_id, user_id, mode, board_size,
             starting_board, difficulty, shuffle_steps)
             VALUES (?, ?, ?, ?, ?, ?, ?)',
            'sisissi',
            $session,
            $id,
            $mode,
            $size,
            json_encode($board),
            $difficulty,
            $steps
        )->close();

    } catch (mysqli_sql_exception $e) {

        if ($e->getCode() === 1062) {
            fail('Run already exists.', 409);
        }

        throw $e;
    }

    reply([
        'success' => true,
        'sessionId' => $session,
        'difficulty' => $difficulty
    ]);
}

// Use a transaction to protect player progress
$db->begin_transaction();

$account = rows(
    $db,
    'SELECT magic_balance
     FROM puzzle_users
     WHERE id = ?
     FOR UPDATE',
    'i',
    $id
)[0] ?? null;

$run = rows(
    $db,
    'SELECT *
     FROM puzzle_runs
     WHERE session_id = ? AND user_id = ?
     FOR UPDATE',
    'si',
    $session,
    $id
)[0] ?? null;

if (!$account ||
    !$run ||
    $run['status'] !== 'in_progress') {

    $db->rollback();

    fail('Active run not found.', 409);
}

$size = (int) $run['board_size'];

// Use a holiday magic power-up
if (($data['action'] ?? '') === 'assist') {

    $hintLimits = [
        'Easy' => 5,
        'Normal' => 3,
        'Hard' => 1
    ];

    $limit = $hintLimits[$run['difficulty']];

    if ((int) $account['magic_balance'] < 1 ||
        (int) $run['hints_used'] >= $limit) {

        $db->rollback();

        fail('No magic remaining.', 409);
    }

    query(
        $db,
        'UPDATE puzzle_users
         SET magic_balance = magic_balance - 1
         WHERE id = ?',
        'i',
        $id
    )->close();

    query(
        $db,
        'UPDATE puzzle_runs
         SET assisted = 1,
             hints_used = hints_used + 1
         WHERE id = ?',
        'i',
        (int) $run['id']
    )->close();

    $db->commit();

    reply([
        'success' => true,
        'magicBalance' =>
            (int) $account['magic_balance'] - 1,
        'remainingHints' =>
            $limit - (int) $run['hints_used'] - 1
    ]);
}

// Save a completed or abandoned puzzle
$status = $data['status'] ?? '';
$moves = $data['moves'] ?? null;
$time = $data['timeSeconds'] ?? null;

if (!in_array($status, ['completed', 'abandoned'], true) ||
    !validInt($moves, 0, 1000000) ||
    !validInt($time, 0, 604800)) {

    $db->rollback();

    fail('Invalid run results.');
}

// Validate the solution by replaying each move
$path = $data['solutionPath'] ?? [];

$board = json_decode($run['starting_board'], true);

if ($status === 'completed') {

    if (!is_array($path) ||
        count($path) !== $moves ||
        $moves < 1 ||
        $moves > 100000) {

        $db->rollback();

        fail('Invalid solution path.');
    }

    foreach ($path as $index) {

        $empty = array_search(0, $board, true);

        // Check that the tile is in the same row or column
        if (!validInt($index, 0, $size * $size - 1) ||
            $index === $empty ||
            (
                intdiv($index, $size) !== intdiv($empty, $size)
                &&
                $index % $size !== $empty % $size
            )) {

            $db->rollback();

            fail('Illegal move in solution.');
        }

        // Determine the direction of the slide
        $step = intdiv($index, $size) ===
                intdiv($empty, $size) ? 1 : $size;

        if ($index < $empty) {
            $step = -$step;
        }

        // Slide tiles toward the empty space
        while ($empty !== $index) {

            $next = $empty + $step;

            $board[$empty] = $board[$next];
            $board[$next] = 0;

            $empty = $next;
        }
    }

    $solvedBoard = array_merge(
        range(1, $size * $size - 1), [0]
    );

    if ($board !== $solvedBoard) {

        $db->rollback();

        fail('Puzzle is not solved.');
    }
}

$assisted = (int) $run['assisted'] ||
            ($data['assisted'] ?? false) === true;

// Update the game session
query(
    $db,
    'UPDATE puzzle_runs
     SET moves = ?,
         time_seconds = ?,
         status = ?,
         solution_path = ?,
         assisted = ?,
         finished_at = NOW()
     WHERE id = ?',
    'iissii',
    $moves,
    $time,
    $status,
    json_encode($status === 'completed' ? $path : []),
    (int) $assisted,
    (int) $run['id']
)->close();

// Only completed puzzles earn rewards and story progress
if ($status === 'completed') {

    // Earn two magic credits and unlock the next story
    query(
        $db,
        'UPDATE puzzle_users
         SET magic_balance = magic_balance + 2,
             story_progress = LEAST(story_progress + 1, 3)
         WHERE id = ?',
        'i',
        $id
    )->close();

    // Award a gift for completing a puzzle
    query(
        $db,
        "INSERT IGNORE INTO puzzle_gifts
         (user_id, gift)
         VALUES (?, 'First Snowflake')",
        'i',
        $id
    )->close();

    // Award another gift for completing without assistance
    if (!$assisted) {

        query(
            $db,
            "INSERT IGNORE INTO puzzle_gifts
             (user_id, gift)
             VALUES (?, 'Golden Sleigh')",
            'i',
            $id
        )->close();
    }
}

// Calculate the next difficulty
$next = calculateDifficulty($db, $id, $size);

// Retrieve updated player progress
$progress = rows(
    $db,
    'SELECT magic_balance, story_progress
     FROM puzzle_users
     WHERE id = ?',
    'i',
    $id
)[0];

$db->commit();

reply([
    'success' => true,
    'nextDifficulty' => $next,
    'magicBalance' => (int) $progress['magic_balance'],
    'storyProgress' => (int) $progress['story_progress']
]);
