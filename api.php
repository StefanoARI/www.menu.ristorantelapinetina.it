<?php
/**
 * Ristorante La Pinetina - Robust PHP REST API Backend
 * Communicates with MySQL database via PDO
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

$allowedOrigins = [
    'https://ristorantelapinetina.it',
    'https://www.ristorantelapinetina.it',
    'https://menu.ristorantelapinetina.it',
    'http://ristorantelapinetina.it',
    'http://www.ristorantelapinetina.it',
    'http://menu.ristorantelapinetina.it',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173'
];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

function initSecureSession() {
    if (session_status() === PHP_SESSION_NONE) {
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
        session_set_cookie_params([
            'lifetime' => 86400,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
        session_start();
    }
}

function getBearerToken() {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$auth && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $auth = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+([a-f0-9]{32,128})/i', $auth, $m)) {
        return $m[1];
    }
    return '';
}

function isAdminAuthenticated() {
    initSecureSession();
    if (empty($_SESSION['is_logged_in']) || $_SESSION['is_logged_in'] !== true) {
        return false;
    }
    if (empty($_SESSION['auth_expires']) || time() >= $_SESSION['auth_expires']) {
        return false;
    }
    $sessionToken = $_SESSION['auth_token'] ?? '';
    if (empty($sessionToken)) {
        return false;
    }
    $bearer = getBearerToken();
    if (!empty($bearer) && !hash_equals($sessionToken, $bearer)) {
        return false;
    }
    return true;
}

function requireAdminAuth() {
    if (!isAdminAuthenticated()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Autenticazione richiesta o sessione scaduta.']);
        exit;
    }
    $bearer = getBearerToken();
    $sessionToken = $_SESSION['auth_token'] ?? '';
    if (empty($bearer) || !hash_equals($sessionToken, $bearer)) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Token di autorizzazione mancante o non valido.']);
        exit;
    }
}

function maskEmail($email) {
    $parts = explode('@', $email, 2);
    if (count($parts) !== 2) return '***';
    $local = $parts[0];
    $prefix = strlen($local) > 2 ? substr($local, 0, 2) : substr($local, 0, 1);
    return $prefix . '***@' . $parts[1];
}

require_once 'db.php';

$europeanAllergens = [
  [
    "id" => 1,
    "name" => "1. Cereali contenenti glutine (grano, segale, orzo, avena, farro, kamut)",
    "subAllergens" => ["Grano", "Segale", "Orzo", "Avena", "Farro", "Kamut"]
  ],
  ["id" => 2, "name" => "2. Crostacei", "subAllergens" => []],
  ["id" => 3, "name" => "3. Uova", "subAllergens" => []],
  ["id" => 4, "name" => "4. Pesce", "subAllergens" => []],
  ["id" => 5, "name" => "5. Arachidi", "subAllergens" => []],
  ["id" => 6, "name" => "6. Soia", "subAllergens" => []],
  [
    "id" => 7,
    "name" => "7. Latte e derivati (latte vaccino, latte ovino, latte caprino)",
    "subAllergens" => ["Latte vaccino", "Latte ovino", "Latte caprino"]
  ],
  [
    "id" => 8,
    "name" => "8. Frutta a guscio (mandorle, noci, nocciole, anacardi, pistacchi)",
    "subAllergens" => ["Mandorle", "Noci", "Nocciole", "Anacardi", "Pistacchi"]
  ],
  ["id" => 9, "name" => "9. Sedano", "subAllergens" => []],
  ["id" => 10, "name" => "10. Senape", "subAllergens" => []],
  ["id" => 11, "name" => "11. Sesamo", "subAllergens" => []],
  [
    "id" => 12,
    "name" => "12. Anidride solforosa e solfiti (prodotto congelato, vino Bianco)",
    "subAllergens" => ["Prodotto congelato", "Vino Bianco"]
  ],
  ["id" => 13, "name" => "13. Lupini", "subAllergens" => []],
  [
    "id" => 14,
    "name" => "14. Molluschi (gasteropodi, bivalvi, cefalopodi)",
    "subAllergens" => ["Gasteropodi", "Bivalvi", "Cefalopodi"]
  ]
];

$rawEndpoint = isset($_GET['endpoint']) ? trim($_GET['endpoint'], '/') : '';
$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input)) {
    $input = [];
}

function sendSmtpMail($to, $subject, $messageHtml) {
    $cfg = getAppConfig();
    $to = str_replace(["\r", "\n"], '', $to);
    $subject = str_replace(["\r", "\n"], '', $subject);
    $smtpServer = $cfg['SMTP_HOST'] ?? (getenv('SMTP_HOST') ?: '');
    $port = (int)($cfg['SMTP_PORT'] ?? (getenv('SMTP_PORT') ?: 465));
    $username = $cfg['SMTP_USER'] ?? (getenv('SMTP_USER') ?: '');
    $password = $cfg['SMTP_PASS'] ?? (getenv('SMTP_PASS') ?: '');
    $fromEmail = $cfg['SMTP_FROM_EMAIL'] ?? ($username ?: 'no-reply@ristorantelapinetina.it');
    $fromName = $cfg['SMTP_FROM_NAME'] ?? 'Ristorante La Pinetina';

    $timeout = 10;
    $socket = (!empty($smtpServer) && !empty($username) && !empty($password))
        ? @fsockopen("ssl://" . $smtpServer, $port, $errno, $errstr, $timeout)
        : false;
    if (!$socket) {
        $headers = "MIME-Version: 1.0\r\nContent-type:text/html;charset=UTF-8\r\nFrom: " . $fromEmail . "\r\n";
        return @mail($to, $subject, $messageHtml, $headers);
    }

    $read = function() use ($socket) {
        $data = "";
        while ($str = fgets($socket, 515)) {
            $data .= $str;
            if (substr($str, 3, 1) == " ") break;
        }
        return $data;
    };

    $write = function($cmd) use ($socket) {
        fputs($socket, $cmd . "\r\n");
    };

    $read();
    $write("EHLO " . ($_SERVER['SERVER_NAME'] ?? 'localhost'));
    $read();
    $write("AUTH LOGIN");
    $read();
    $write(base64_encode($username));
    $read();
    $write(base64_encode($password));
    $read();
    $write("MAIL FROM: <" . $username . ">");
    $read();
    $write("RCPT TO: <" . $to . ">");
    $read();
    $write("DATA");
    $read();

    $headers = "From: \"" . str_replace(["\r", "\n", '"'], '', $fromName) . "\" <" . $fromEmail . ">\r\n";
    $headers .= "To: <" . $to . ">\r\n";
    $headers .= "Subject: " . $subject . "\r\n";
    $headers .= "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";

    $write($headers . "\r\n" . $messageHtml . "\r\n.");
    $read();
    $write("QUIT");
    $read();
    fclose($socket);
    return true;
}

try {
    $pdo = getDBConnection();

    // 1. LOGIN (Support both /api/auth/login and /api/login)
    if (($rawEndpoint === 'auth/login' || $rawEndpoint === 'login') && $method === 'POST') {
        $username = isset($input['username']) ? trim($input['username']) : '';
        $password = isset($input['password']) ? trim($input['password']) : '';
        $cleanUser = strtolower($username);
        $cfg = getAppConfig();
        $fallbackPasswords = (isset($cfg['ADMIN_FALLBACK_PASSWORDS']) && is_array($cfg['ADMIN_FALLBACK_PASSWORDS']))
            ? $cfg['ADMIN_FALLBACK_PASSWORDS']
            : [];
        $allowedUsers = ['assistenza@arimediagroup.it', 'risto114_gestore', 'gestore', 'admin'];
        $isMatch = false;
        $userEmail = $cfg['DEFAULT_ADMIN_EMAIL'] ?? 'assistenza@arimediagroup.it';

        // Check admin_users table in MySQL
        try {
            $stmt = $pdo->prepare("SELECT * FROM admin_users WHERE LOWER(username) = ? OR LOWER(email) = ?");
            $stmt->execute([$cleanUser, $cleanUser]);
            $user = $stmt->fetch();
            if ($user) {
                $passValid = false;
                if (!empty($user['password_hash']) && password_verify($password, $user['password_hash'])) {
                    $passValid = true;
                } else if (!empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true)) {
                    $passValid = true;
                }
                if ($passValid) {
                    $isMatch = true;
                    if (!empty($user['email'])) {
                        $userEmail = $user['email'];
                    }
                }
            } else if (in_array($cleanUser, $allowedUsers) && !empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true)) {
                $isMatch = true;
            }
        } catch (Exception $e) {
            error_log("Login DB check failed: " . $e->getMessage());
            if (in_array($cleanUser, $allowedUsers) && !empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true)) {
                $isMatch = true;
            }
        }

        if ($isMatch) {
            $code = strval(random_int(100000, 999999));
            initSecureSession();
            $_SESSION['temp_user'] = $username;
            $_SESSION['code_2fa'] = $code;
            $_SESSION['code_expires'] = time() + 900; // 15 mins
            $_SESSION['code_2fa_attempts'] = 0;

            // Send real email via SMTP
            $emailBody = '
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff;">
              <div style="text-align: center; margin-bottom: 20px;">
                <h2 style="color: #27684a; margin: 0; font-size: 24px;">Ristorante La Pinetina</h2>
                <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Pannello di Gestione Menù Digitali</p>
              </div>
              <p style="font-size: 15px; color: #374151;">Gentile Gestore,</p>
              <p style="font-size: 15px; color: #374151;">È stato richiesto l\'accesso all\'Area Riservata. Utilizza il seguente codice di sicurezza a 6 cifre per completare il login:</p>
              <div style="font-size: 32px; font-weight: bold; color: #27684a; letter-spacing: 6px; margin: 25px 0; padding: 18px; background: #f0fdf4; border: 2px dashed #27684a; text-align: center; border-radius: 10px;">
                ' . htmlspecialchars($code) . '
              </div>
              <p style="font-size: 13px; color: #9ca3af; line-height: 1.5;">Il codice è valido per 15 minuti. Se non sei stato tu a richiedere questo accesso, ignora questo messaggio.</p>
            </div>';

            sendSmtpMail($userEmail, "Codice di Verifica 2FA: " . $code . " - Ristorante La Pinetina", $emailBody);

            // Do NOT expose code in response for maximum security
            echo json_encode([
                'success' => true,
                'requires2FA' => true,
                'email' => maskEmail($userEmail)
            ]);
            exit;
        } else {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Credenziali non valide.']);
            exit;
        }
    }

    // 2. VERIFY 2FA (Support both /api/auth/verify-2fa and /api/verify-2fa)
    if (($rawEndpoint === 'auth/verify-2fa' || $rawEndpoint === 'verify-2fa') && $method === 'POST') {
        $code = isset($input['code']) ? trim($input['code']) : '';
        initSecureSession();

        if (!isset($_SESSION['code_2fa'], $_SESSION['code_expires']) || time() > $_SESSION['code_expires']) {
            unset($_SESSION['code_2fa'], $_SESSION['code_expires'], $_SESSION['code_2fa_attempts']);
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Codice 2FA scaduto o non richiesto. Ripeti il login.']);
            exit;
        }

        $_SESSION['code_2fa_attempts'] = ($_SESSION['code_2fa_attempts'] ?? 0) + 1;
        if ($_SESSION['code_2fa_attempts'] > 5) {
            unset($_SESSION['code_2fa'], $_SESSION['code_expires'], $_SESSION['code_2fa_attempts']);
            http_response_code(429);
            echo json_encode(['success' => false, 'error' => 'Troppi tentativi errati. Ripeti il login.']);
            exit;
        }

        $storedCode = strval($_SESSION['code_2fa']);
        if (!empty($code) && hash_equals($storedCode, $code)) {
            session_regenerate_id(true);
            $token = bin2hex(random_bytes(32));
            $_SESSION['is_logged_in'] = true;
            $_SESSION['auth_user'] = $_SESSION['temp_user'] ?? '';
            $_SESSION['auth_token'] = $token;
            $_SESSION['auth_expires'] = time() + 86400;
            unset($_SESSION['code_2fa'], $_SESSION['code_expires'], $_SESSION['code_2fa_attempts'], $_SESSION['temp_user']);

            echo json_encode([
                'success' => true,
                'token' => $token,
                'username' => $_SESSION['auth_user']
            ]);
            exit;
        } else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Codice 2FA errato o scaduto']);
            exit;
        }
    }

    // 2b. CHECK SESSION (/api/auth/session)
    if ($rawEndpoint === 'auth/session' && $method === 'GET') {
        if (isAdminAuthenticated()) {
            echo json_encode([
                'success' => true,
                'authenticated' => true,
                'username' => $_SESSION['auth_user'] ?? ''
            ]);
        } else {
            http_response_code(401);
            echo json_encode(['success' => false, 'authenticated' => false]);
        }
        exit;
    }

    // 2c. LOGOUT (/api/auth/logout)
    if ($rawEndpoint === 'auth/logout' && $method === 'POST') {
        initSecureSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        echo json_encode(['success' => true]);
        exit;
    }

    // 3. GET ALL MENUS (/api/menus)
    if ($rawEndpoint === 'menus' && $method === 'GET') {
        $stmt = $pdo->query("SELECT * FROM menus");
        $rows = $stmt->fetchAll();
        $menus = [];
        foreach ($rows as $row) {
            $content = json_decode($row['content_json'], true);
            $menus[$row['menu_key']] = $content ? $content : [
                "title" => $row['title'],
                "slug" => $row['menu_key'],
                "seoTitle" => $row['seo_title'],
                "seoDescription" => $row['seo_description'],
                "categories" => []
            ];
        }

        // Restituisce gli utenti SOLO se la sessione admin è autenticata
        $users = [];
        if (isAdminAuthenticated()) {
            try {
                $uStmt = $pdo->query("SELECT id, username, email, role FROM admin_users");
                $users = $uStmt->fetchAll();
            } catch (Exception $e) {
                error_log("Error fetching admin_users: " . $e->getMessage());
                $users = [];
            }
        }

        echo json_encode([
            'success' => true,
            'menus' => $menus,
            'allergens' => $europeanAllergens,
            'users' => $users
        ]);
        exit;
    }

    // 4. GET SINGLE MENU (/api/menus/:type)
    if (preg_match('/^menus\/(.+)$/', $rawEndpoint, $matches) && $method === 'GET') {
        $menuKey = urldecode(trim($matches[1]));
        $stmt = $pdo->prepare("SELECT * FROM menus WHERE menu_key = ?");
        $stmt->execute([$menuKey]);
        $row = $stmt->fetch();
        if ($row) {
            $content = json_decode($row['content_json'], true);
            echo json_encode(['success' => true, 'menu' => $content, 'allergens' => $europeanAllergens]);
        } else {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Menù non trovato']);
        }
        exit;
    }

    // 5. UPDATE SINGLE MENU (/api/menus/:type) - PROTECTED
    if (preg_match('/^menus\/(.+)$/', $rawEndpoint, $matches) && $method === 'POST') {
        requireAdminAuth();
        $menuKey = urldecode(trim($matches[1]));
        if (!preg_match('/^[a-zA-Z0-9_-]{1,50}$/', $menuKey)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Chiave menù non valida']);
            exit;
        }
        if (!isset($input['title']) || !is_string($input['title']) || !isset($input['categories']) || !is_array($input['categories'])) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Struttura menù non valida']);
            exit;
        }
        $title = trim($input['title']);
        $seoTitle = isset($input['seoTitle']) && is_string($input['seoTitle']) ? $input['seoTitle'] : '';
        $seoDescription = isset($input['seoDescription']) && is_string($input['seoDescription']) ? $input['seoDescription'] : '';
        $contentJson = json_encode($input);

        $stmt = $pdo->prepare("INSERT INTO menus (menu_key, title, seo_title, seo_description, content_json) 
            VALUES (?, ?, ?, ?, ?) 
            ON DUPLICATE KEY UPDATE title = VALUES(title), seo_title = VALUES(seo_title), seo_description = VALUES(seo_description), content_json = VALUES(content_json)");
        $stmt->execute([$menuKey, $title, $seoTitle, $seoDescription, $contentJson]);

        echo json_encode(['success' => true]);
        exit;
    }

    // 5b. DELETE SINGLE MENU (/api/menus/:type) - PROTECTED
    if (preg_match('/^menus\/(.+)$/', $rawEndpoint, $matches) && $method === 'DELETE') {
        requireAdminAuth();
        $menuKey = urldecode(trim($matches[1]));
        if (!preg_match('/^[a-zA-Z0-9_-]{1,50}$/', $menuKey)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Chiave menù non valida']);
            exit;
        }
        
        $countStmt = $pdo->query("SELECT COUNT(*) as cnt FROM menus");
        $cnt = (int)$countStmt->fetchColumn();
        if ($cnt <= 1) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Deve rimanere almeno un menù nel database.']);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM menus WHERE menu_key = ?");
        $stmt->execute([$menuKey]);

        // Return updated menus list
        $allStmt = $pdo->query("SELECT * FROM menus");
        $allRows = $allStmt->fetchAll();
        $menus = [];
        foreach ($allRows as $r) {
            $content = json_decode($r['content_json'], true);
            $menus[$r['menu_key']] = $content ?: ["title" => $r['title'], "categories" => []];
        }

        echo json_encode(['success' => true, 'menus' => $menus]);
        exit;
    }

    // 6. CREATE MENU (/api/menus) - PROTECTED
    if ($rawEndpoint === 'menus' && $method === 'POST') {
        requireAdminAuth();
        $menuKey = isset($input['key']) ? trim($input['key']) : (isset($input['menuKey']) ? trim($input['menuKey']) : '');
        $title = isset($input['title']) ? trim($input['title']) : '';
        $slug = isset($input['slug']) ? trim($input['slug']) : $menuKey;

        if (empty($menuKey) || empty($title) || !preg_match('/^[a-zA-Z0-9_-]{1,50}$/', $menuKey)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Parametri mancanti o chiave non valida']);
            exit;
        }

        $initialData = [
            "title" => $title,
            "slug" => $slug,
            "seoTitle" => $title . " | Ristorante La Pinetina",
            "seoDescription" => "Scopri " . $title . " al Ristorante La Pinetina.",
            "categories" => [
                [
                    "id" => "default_cat",
                    "name" => "Portate Principali",
                    "description" => "Seleziona i piatti del menù",
                    "items" => [
                        [ "id" => "i1", "name" => "Piatto Esempio", "description" => "Descrizione", "price" => "15.00", "allergens" => [], "isFeatured" => false, "extras" => [] ]
                    ]
                ]
            ]
        ];

        $stmt = $pdo->prepare("INSERT IGNORE INTO menus (menu_key, title, seo_title, seo_description, content_json) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([$menuKey, $title, $initialData['seoTitle'], $initialData['seoDescription'], json_encode($initialData)]);

        // Return updated menus list
        $allStmt = $pdo->query("SELECT * FROM menus");
        $allRows = $allStmt->fetchAll();
        $menus = [];
        foreach ($allRows as $r) {
            $menus[$r['menu_key']] = json_decode($r['content_json'], true);
        }

        echo json_encode(['success' => true, 'menus' => $menus]);
        exit;
    }

    // 7. GET USERS (/api/users) - PROTECTED
    if ($rawEndpoint === 'users' && $method === 'GET') {
        requireAdminAuth();
        $stmt = $pdo->query("SELECT id, username, email, role FROM admin_users");
        $users = $stmt->fetchAll();
        echo json_encode(['success' => true, 'users' => $users]);
        exit;
    }

    // 8. ADD USER (/api/users) - PROTECTED
    if ($rawEndpoint === 'users' && $method === 'POST') {
        requireAdminAuth();
        $username = isset($input['username']) ? trim($input['username']) : '';
        $email = isset($input['email']) ? trim($input['email']) : '';
        $role = isset($input['role']) ? trim($input['role']) : 'Gestore';
        $plainPassword = isset($input['password']) ? trim($input['password']) : '';

        if (empty($username) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Username ed email valida sono obbligatori']);
            exit;
        }
        if (strlen($plainPassword) < 10) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'La password deve contenere almeno 10 caratteri']);
            exit;
        }

        $checkStmt = $pdo->prepare("SELECT id FROM admin_users WHERE LOWER(username) = LOWER(?)");
        $checkStmt->execute([$username]);
        if ($checkStmt->fetch()) {
            http_response_code(409);
            echo json_encode(['success' => false, 'error' => 'Esiste già un utente con questo username']);
            exit;
        }

        $passwordHash = password_hash($plainPassword, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare("INSERT INTO admin_users (username, password_hash, email, role) VALUES (?, ?, ?, ?)");
        $stmt->execute([$username, $passwordHash, $email, $role]);

        $uStmt = $pdo->query("SELECT id, username, email, role FROM admin_users");
        $users = $uStmt->fetchAll();
        echo json_encode(['success' => true, 'users' => $users]);
        exit;
    }

    // 9. DELETE USER (/api/users/:id) - PROTECTED
    if (preg_match('/^users\/([0-9]+)$/', $rawEndpoint, $matches) && $method === 'DELETE') {
        requireAdminAuth();
        $userId = (int)$matches[1];

        $uTargetStmt = $pdo->prepare("SELECT id, username FROM admin_users WHERE id = ?");
        $uTargetStmt->execute([$userId]);
        $targetUser = $uTargetStmt->fetch();
        if (!$targetUser) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Utente non trovato']);
            exit;
        }
        if (in_array(strtolower($targetUser['username']), ['assistenza@arimediagroup.it', 'risto114_gestore'], true)) {
            http_response_code(403);
            echo json_encode(['success' => false, 'error' => 'Impossibile eliminare un amministratore principale']);
            exit;
        }

        $stmt = $pdo->prepare("DELETE FROM admin_users WHERE id = ?");
        $stmt->execute([$userId]);

        $uStmt = $pdo->query("SELECT id, username, email, role FROM admin_users");
        $users = $uStmt->fetchAll();
        echo json_encode(['success' => true, 'users' => $users]);
        exit;
    }

    // 10. EXPORT PHP (/api/export-php) - PROTECTED
    if ($rawEndpoint === 'export-php' && $method === 'GET') {
        requireAdminAuth();
        echo json_encode([
            'success' => true,
            'message' => 'PHP backend ready for deployment'
        ]);
        exit;
    }

    http_response_code(404);
    echo json_encode(['success' => false, 'error' => 'Endpoint non trovato']);

} catch (Exception $e) {
    error_log("API Error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Errore interno del server.']);
}
?>
