<?php
// Database connection and shared API functions

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

ini_set('display_errors', '0');

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

session_start([
    'cookie_httponly' => true,
    'cookie_secure' => true,
    'cookie_samesite' => 'Strict'
]);

// Send a JSON response
function reply($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

// Send an error response
function fail($message, $code = 400) {
    reply([
        'success' => false,
        'message' => $message
    ], $code);
}

// Read JSON sent from JavaScript
function inputData() {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail('POST required.', 405);
    }

    $data = json_decode(
        file_get_contents('php://input'), true
    );

    if (!is_array($data) ||
        json_last_error() !== JSON_ERROR_NONE) {
        fail('Invalid JSON.');
    }

    return $data;
}

// Check if the player is logged in
function playerId() {
    if (empty($_SESSION['playerId'])) {
        fail('Please log in.', 401);
    }

    return (int) $_SESSION['playerId'];
}

// Connect to the Codd database
function database() {
    static $conn;

    if ($conn) {
        return $conn;
    }

    $host = getenv('PUZZLE_DB_HOST') ?: 'localhost';
    $user = getenv('PUZZLE_DB_USER');
    $pass = getenv('PUZZLE_DB_PASS');
    $db = getenv('PUZZLE_DB_NAME');
    $port = (int) (getenv('PUZZLE_DB_PORT') ?: 3306);

    if (!$user || !$db || $pass === false) {
        fail('Database unavailable. Visit-only play.', 503);
    }

    $conn = new mysqli($host, $user, $pass, $db, $port);
    $conn->set_charset('utf8mb4');

    return $conn;
}

// Execute a prepared statement
function query($conn, $sql, $types = '', ...$values) {
    $stmt = $conn->prepare($sql);

    if ($types !== '') {
        $stmt->bind_param($types, ...$values);
    }

    $stmt->execute();

    return $stmt;
}

// Return database records
function rows($conn, $sql, $types = '', ...$values) {
    $stmt = query($conn, $sql, $types, ...$values);

    $result = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $stmt->close();

    return $result;
}

// Handle server errors without displaying private information
set_exception_handler(function($e) {
    error_log($e->getMessage());

    fail(
        'Server unavailable. Unsaved results are visit-only.',
        503
    );
});
